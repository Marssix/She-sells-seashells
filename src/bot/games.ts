import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Message,
  type TextBasedChannel,
  type ThreadChannel,
} from "discord.js";
import { BuyerUnavailableError } from "../ai/buyer.js";
import { getPersona, personas } from "../content/personas.js";
import { products } from "../content/products.js";
import { helsinkiDay, toRoundRecord, type StatsRepository } from "../db/stats.js";
import { dailyChallenge, type DailyChallenge } from "../game/challenge.js";
import { GameSession, SessionBusyError, type BuyerFactory } from "../game/session.js";
import type { GameEvent, GameState, TurnContext } from "../game/types.js";
import type { Speaker } from "../voice/speaker.js";
import { cleanTranscript, sttPrompt, type Transcriber } from "../voice/transcriber.js";
import { VoiceLine } from "../voice/voice-line.js";
import { BUTTON, buyerLine, eventNotes, resultEmbed, statusButtons, statusEmbed } from "./ui.js";

/** Kauan ostaja odottaa myyjän seuraavaa viestiä. */
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
/** Kauanko ketju pysyy auki pelin päätyttyä, jotta tuloksen ehtii nähdä. */
const ARCHIVE_DELAY_MS = 60 * 1000;

interface ActiveGame {
  session: GameSession;
  thread: ThreadChannel;
  guildId: string;
  statusMessage: Message;
  sellerName: string;
  idleTimer: NodeJS.Timeout;
  /** Äänitilassa: ostajan ääniyhteys. */
  voice: VoiceLine | null;
  /** Päivän haasteen päivä, tai null jos peli ei ole haaste. */
  challengeDay: string | null;
}

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Pelien ketjujen nimen alku. Tästä tunnistetaan botin peliketjut myös uudelleenkäynnistyksen jälkeen. */
export const GAME_THREAD_PREFIX = "🛒 ";

export const NO_ACTIVE_GAME_MESSAGE =
  "Tässä ketjussa ei ole enää käynnissä olevaa kauppaa: se on päättynyt tai katkesi botin uudelleenkäynnistyksen takia. Aloita uusi komennolla `/kauppa aloita`.";

export interface DailyLimits {
  /** Pelejä per käyttäjä per vuorokausi, 0 = ei rajaa. */
  dailyGames: number;
  /** Käyttäjät, joita raja ei koske (esim. botin ylläpitäjä testatessaan). */
  exemptUserIds: Set<string>;
}

export function dailyLimitReachedMessage(limit: number): string {
  return `Olet pelannut tänään jo ${limit} kauppaa, joka on päivän enimmäismäärä. Raja nollautuu keskiyöllä (Suomen aikaa). Tilastot näet komennolla \`/kauppa stats\`.`;
}

/** Onko kanava botin luoma peliketju, jolle ei ole muistissa käynnissä olevaa peliä. */
export function isGameThread(channel: { isThread(): boolean; ownerId?: string | null; name?: string | null }, botUserId: string): boolean {
  return channel.isThread() && channel.ownerId === botUserId && (channel.name ?? "").startsWith(GAME_THREAD_PREFIX);
}

/**
 * Pelin aloituspyyntö: pelaajan slash-komento tai sallitun testibotin viesti.
 * Discord ei anna bottien käyttää toisten bottien slash-komentoja, joten testibotti aloittaa pelin tekstiviestillä.
 */
interface StartRequest {
  userId: string;
  sellerName: string;
  channel: TextBasedChannel | null;
  /** Virheilmoitus vain pyytäjälle. */
  fail(content: string): Promise<void>;
  /** Julkinen aloitusviesti, josta peliketju aloitetaan. */
  announce(content: string): Promise<Message | null | undefined>;
}

/** Testibotin aloitusviesti: "!kauppa soita [ostaja]" tai "!kauppa aloita [ostaja]". */
export const TESTER_COMMAND = /^!kauppa\s+(soita|aloita)(?:\s+([a-zåäö]+))?\s*$/i;
/** Testibotin lopetusviesti: lopettaa testibotin käynnissä olevan pelin (luovutus). */
export const TESTER_STOP = /^!kauppa\s+lopeta\s*$/i;
/** Testibotin päätös tarjoukseen pelin ketjussa (botit eivät voi painaa nappeja). */
export const TESTER_DECISION = /^!kauppa\s+(hyväksy|hylkää)\s*$/i;

/**
 * Saako käyttäjä ohjata peliä: myyjä itse, tai testibotin pelissä kuka tahansa ihminen
 * (voi kirjoittaa myyntipuhetta ketjuun ja käyttää nappeja, esim. Luovuta lopettaa testin).
 */
export function canControlGame(sellerId: string, userId: string, isBot: boolean, testerBotIds: Set<string>): boolean {
  return userId === sellerId || (!isBot && testerBotIds.has(sellerId));
}

/** Miksi testibotin päätöstä ei voi toteuttaa, tai null jos voi (hyväksyntä vaatii tarjouksen, hylkäys viimeisen tarjouksen). */
export function testerDecisionProblem(accept: boolean, state: Pick<GameState, "status" | "currentOffer">): string | null {
  if (accept) return state.currentOffer === null ? "Ei tarjousta hyväksyttäväksi." : null;
  return state.status !== "final_offer" ? "Hylätä voi vain viimeisen tarjouksen." : null;
}

export function challengeAlreadyPlayedMessage(score: number): string {
  return `Olet jo pelannut tämän päivän haasteen tällä palvelimella (${score} pistettä). Uusi haaste keskiyöllä (Suomen aikaa). Tulokset: \`/kauppa top\``;
}

export function challengeRankMessage(rank: number, total: number): string {
  return `🏆 Päivän haaste: sija ${rank}/${total} tällä palvelimella. Tulostaulu: \`/kauppa top\``;
}

/** Pitää kirjaa käynnissä olevista peleistä (ketju = yksi peli). */
export class GameManager {
  private readonly games = new Map<string, ActiveGame>();
  private readonly threadByUser = new Map<string, string>();
  /** Ketjut, joihin on jo kerrottu, ettei peliä ole käynnissä (ei toisteta joka viestiin). */
  private readonly notifiedThreads = new Set<string>();

  /** Palvelimet, joilla on käynnissä äänipeli. Botti voi olla vain yhdellä äänikanavalla per palvelin. */
  private readonly voiceGuilds = new Set<string>();

  constructor(
    private readonly buyerFactory: BuyerFactory,
    private readonly stats: StatsRepository | null = null,
    private readonly speaker: Speaker | null = null,
    /** Vaihe 2b: jos asetettu, botti kuuntelee äänipelissä myyjän puhetta. */
    private readonly transcriber: Transcriber | null = null,
    /** Päiväraja: pelejä per käyttäjä per vuorokausi (Suomen aikaa), 0 = ei rajaa. */
    private readonly limits: DailyLimits = { dailyGames: 0, exemptUserIds: new Set() },
    /** Testibotit, jotka saavat aloittaa pelin viestillä (TESTER_BOT_IDS). Testibotti on itse pelin myyjä. */
    private readonly testerBotIds: Set<string> = new Set(),
    /** Vaihe 2c: myyjä voi keskeyttää ostajan puhumalla päälle (VOICE_INTERRUPT). */
    private readonly voiceInterrupt = false,
  ) {}

  /** Lasketaanko tämän käyttäjän pelit päivärajaan. */
  private countsTowardLimit(userId: string): boolean {
    return !!this.stats && this.limits.dailyGames > 0 && !this.limits.exemptUserIds.has(userId) && !this.testerBotIds.has(userId);
  }

  async start(interaction: ChatInputCommandInteraction, personaId: string | null, withVoice = false, challenge: DailyChallenge | null = null): Promise<void> {
    await this.begin(
      {
        userId: interaction.user.id,
        sellerName: interaction.member && "displayName" in interaction.member ? interaction.member.displayName : interaction.user.username,
        channel: interaction.channel,
        fail: async (content) => {
          await interaction.reply({ content, flags: MessageFlags.Ephemeral });
        },
        announce: async (content) => (await interaction.reply({ content, withResponse: true })).resource?.message,
      },
      personaId,
      withVoice,
      challenge,
    );
  }

  /** Päivän haaste: sama tuote ja ostaja kaikille, yksi yritys päivässä per palvelin. */
  async startChallenge(interaction: ChatInputCommandInteraction, withVoice: boolean): Promise<void> {
    if (!this.stats || !interaction.guildId) {
      await interaction.reply({ content: "Päivän haaste ei ole käytettävissä täällä.", flags: MessageFlags.Ephemeral });
      return;
    }
    const challenge = dailyChallenge(helsinkiDay(), personas, products);
    const previous = this.stats.challengeResult(interaction.user.id, interaction.guildId, challenge.day);
    if (previous) {
      await interaction.reply({ content: challengeAlreadyPlayedMessage(previous.score), flags: MessageFlags.Ephemeral });
      return;
    }
    await this.start(interaction, null, withVoice, challenge);
  }

  /** Saako käyttäjä ohjata tätä peliä (ks. canControlGame). */
  private canControl(game: ActiveGame, userId: string, isBot: boolean): boolean {
    return canControlGame(game.session.state.sellerId, userId, isBot, this.testerBotIds);
  }

  /** Testibotti hyväksyy tai hylkää tarjouksen omassa pelissään (ks. TESTER_DECISION). */
  private async onTesterDecision(game: ActiveGame, message: Message, text: string): Promise<void> {
    const match = TESTER_DECISION.exec(text);
    if (!match || message.author.id !== game.session.state.sellerId || game.session.isBusy) return;
    const accept = match[1]!.toLowerCase() === "hyväksy";
    const problem = testerDecisionProblem(accept, game.session.state);
    if (problem) {
      await message.reply(problem);
      return;
    }
    await this.afterChange(game, accept ? game.session.accept() : game.session.declineFinal());
  }

  /** Testibotti lopettaa oman pelinsä (ks. TESTER_STOP). */
  private async stopTesterGame(message: Message): Promise<void> {
    const threadId = this.threadByUser.get(message.author.id);
    const game = threadId ? this.games.get(threadId) : undefined;
    if (!game) {
      await message.reply("Ei käynnissä olevaa testipeliä.");
      return;
    }
    console.log(`🧪 Testibotti ${message.author.username} lopettaa pelin`);
    await this.afterChange(game, game.session.giveUp());
    await message.reply(`🛑 Testipeli lopetettu: <#${game.thread.id}>`);
  }

  /** Sallitun testibotin aloitusviesti (ks. TESTER_COMMAND). */
  private async onTesterMessage(message: Message): Promise<void> {
    const match = TESTER_COMMAND.exec(message.content.trim());
    if (!match) return;
    const mode = match[1]!.toLowerCase();
    const personaId = match[2]?.toLowerCase() ?? null;
    if (personaId && !getPersona(personaId)) {
      await message.reply(`Tuntematon ostaja: ${personaId}. Vaihtoehdot: ${personas.map((p) => p.id).join(", ")}`);
      return;
    }
    console.log(`🧪 Testibotti ${message.author.username} aloittaa pelin (${mode}, ostaja: ${personaId ?? "satunnainen"})`);
    await this.begin(
      {
        userId: message.author.id,
        sellerName: message.member?.displayName ?? message.author.username,
        channel: message.channel,
        fail: async (content) => {
          await message.reply(content);
        },
        announce: (content) => message.reply(content),
      },
      personaId,
      mode === "soita",
    );
  }

  private async begin(req: StartRequest, personaId: string | null, withVoice: boolean, challenge: DailyChallenge | null = null): Promise<void> {
    const existing = this.threadByUser.get(req.userId);
    if (existing) {
      await req.fail(`Sinulla on jo kauppa käynnissä: <#${existing}>`);
      return;
    }
    const channel = req.channel;
    if (!channel || channel.type !== ChannelType.GuildText) {
      await req.fail("Aloita kauppa tavallisella tekstikanavalla (ei ketjussa tai yksityisviestissä).");
      return;
    }

    // Päiväraja: suojaa botin ylläpitäjää tekoälyn käyttökuluilta.
    const day = helsinkiDay();
    const counted = this.countsTowardLimit(req.userId);
    if (counted && this.stats!.gamesStarted(req.userId, day) >= this.limits.dailyGames) {
      await req.fail(dailyLimitReachedMessage(this.limits.dailyGames));
      return;
    }

    // Äänitila: tarkistetaan ennen kuin mitään luodaan, jotta virheestä kerrotaan vain pelaajalle.
    const voiceChannel = withVoice ? channel.guild.voiceStates.cache.get(req.userId)?.channel ?? null : null;
    if (withVoice) {
      const problem = !this.speaker
        ? "Äänitila ei ole käytössä tällä botilla (puhesynteesiä ei ole määritetty). Pelaa tekstinä: `/kauppa aloita`."
        : !voiceChannel
          ? "Liity ensin äänikanavalle, niin ostaja puhuu sinulle siellä."
          : this.voiceGuilds.has(channel.guildId)
            ? "Tällä palvelimella on jo äänipeli käynnissä (botti voi olla vain yhdellä äänikanavalla kerrallaan). Odota tai pelaa tekstinä: `/kauppa aloita`."
            : !voiceChannel.joinable ||
                !voiceChannel.permissionsFor(channel.guild.members.me!)?.has([PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])
              ? `Botilla ei ole oikeutta liittyä tai puhua kanavalla ${voiceChannel.name}.`
              : null;
      if (problem) {
        await req.fail(problem);
        return;
      }
      this.voiceGuilds.add(channel.guildId);
    }

    const persona = challenge?.persona ?? ((personaId && getPersona(personaId)) || pick(personas));
    const product = challenge?.product ?? pick(products);
    const { sellerName } = req;

    let voice: VoiceLine | null = null;
    const gamesToday = counted ? this.stats!.addGameStart(req.userId, day) : null;
    try {
      const announce = await req.announce(
        `🛒 ${challenge ? "🏆 **Päivän haaste:** " : ""}**${sellerName}** yrittää myydä tuotteen *${product.name}* ostajalle ${persona.emoji} **${persona.name}**. Seuraa ketjussa!`,
      );
      if (!announce) throw new Error("Aloitusviestiä ei saatu.");

      const thread = await announce.startThread({
        name: `${GAME_THREAD_PREFIX}${sellerName} → ${persona.name}`.slice(0, 100),
        autoArchiveDuration: 60,
      });

      const session = new GameSession(persona, product, req.userId, this.buyerFactory(persona, product));
      const statusMessage = await thread.send({ embeds: [statusEmbed(session.state, sellerName)], components: statusButtons(session.state) });

      const listening = !!this.transcriber;
      if (voiceChannel && this.speaker) {
        try {
          voice = await VoiceLine.open(voiceChannel, this.speaker, persona.voice, listening, listening && this.voiceInterrupt);
          await thread.send(
            listening
              ? `🔊 ${persona.emoji} ${persona.name} puhuu kanavalla <#${voiceChannel.id}>.\n🎙️ Botti kuuntelee kanavalla **vain myyjää** <@${req.userId}>. Puhe muutetaan tekstiksi tähän ketjuun, eikä ääntä tallenneta.`
              : `🔊 ${persona.emoji} ${persona.name} puhuu kanavalla <#${voiceChannel.id}>. Botti ei kuuntele: myyntipuhe kirjoitetaan tähän ketjuun.`,
          );
        } catch (err) {
          console.error("Äänikanavalle liittyminen epäonnistui:", err);
          this.voiceGuilds.delete(channel.guildId);
          await thread.send("⚠️ Äänikanavalle liittyminen epäonnistui, joten peli jatkuu pelkkänä tekstinä.");
        }
      }

      await thread.send(buyerLine(persona, persona.greeting));
      void voice?.say(persona.greeting);
      const testerGame = this.testerBotIds.has(req.userId);
      await thread.send(
        testerGame
          ? `-# 🧪 Testipeli: <@${req.userId}> myy äänitiedostoilla. Kuka tahansa voi myös kirjoittaa myyntipuhetta tähän ketjuun, ja **Luovuta**-nappi lopettaa testin.`
          : voice && listening
          ? `-# <@${req.userId}>, puhu ostajalle äänikanavalla (tai kirjoita tähän ketjuun). ${this.voiceInterrupt ? "Voit keskeyttää ostajan puhumalla selvästi päälle." : "Odota, että ostaja on puhunut loppuun, ennen kuin vastaat."}`
          : `-# <@${req.userId}>, kirjoita myyntipuheesi tähän ketjuun. Vain sinun viestisi lasketaan.`,
      );
      if (challenge) {
        await thread.send("-# 🏆 Päivän haaste: kaikilla on tänään sama tuote ja ostaja, ja yrityksiä on yksi. Tulokset: `/kauppa top`");
      }
      if (gamesToday !== null) {
        await thread.send(`-# Tämän päivän kaupat: ${gamesToday}/${this.limits.dailyGames}. Raja nollautuu keskiyöllä (Suomen aikaa).`);
      }

      if (voice && listening) {
        const threadId = thread.id;
        voice.listen(req.userId, (pcm16k, seconds, info) => {
          this.onSpeech(threadId, pcm16k, seconds, info.interrupted).catch((err) => console.error("Puheen käsittely epäonnistui:", err));
        });
      }

      this.games.set(thread.id, {
        session,
        thread,
        guildId: channel.guildId,
        statusMessage,
        sellerName,
        idleTimer: this.armIdleTimer(thread.id),
        voice,
        challengeDay: challenge?.day ?? null,
      });
      this.threadByUser.set(req.userId, thread.id);
    } catch (err) {
      // Aloitus epäonnistui kesken: vapautetaan äänikanava, ettei palvelin jää lukkoon,
      // eikä botin virhe kuluta pelaajan päivärajaa.
      if (withVoice) this.voiceGuilds.delete(channel.guildId);
      if (gamesToday !== null) this.stats!.removeGameStart(req.userId, day);
      await (voice as VoiceLine | null)?.close();
      throw err;
    }
  }

  async onMessage(message: Message): Promise<void> {
    if (message.author.bot) {
      if (!this.testerBotIds.has(message.author.id)) return;
      const text = message.content.trim();
      const game = this.games.get(message.channelId);
      if (TESTER_STOP.test(text)) await this.stopTesterGame(message);
      else if (game) await this.onTesterDecision(game, message, text);
      else await this.onTesterMessage(message);
      return;
    }
    const game = this.games.get(message.channelId);
    if (!game) {
      await this.notifyNoActiveGame(message);
      return;
    }
    if (!this.canControl(game, message.author.id, false)) return;

    if (game.session.state.status === "final_offer") {
      await message.reply("Ostajan kärsivällisyys on loppu. Hyväksy tai hylkää viimeinen tarjous napeilla.");
      return;
    }
    if (game.session.isBusy) {
      await message.react("⏳").catch(() => {});
      return;
    }
    await this.playSellerTurn(game, message.content, (text) => message.reply(text).then(() => {}));
  }

  /**
   * Vaihe 2b: myyjän puheenvuoro äänikanavalta. Puhe tunnistetaan, näytetään ketjussa
   * ja käsitellään täsmälleen kuten kirjoitettu myyntipuhe.
   */
  private async onSpeech(threadId: string, pcm16k: Buffer, seconds: number, interrupted = false): Promise<void> {
    const game = this.games.get(threadId);
    if (!game || !this.transcriber) return;
    const { session, thread } = game;
    // Puhe ostajan miettiessä tai viimeisen tarjouksen aikana ohitetaan (napit ratkaisevat viimeisen tarjouksen).
    if (session.state.status !== "active" || session.isBusy) return;

    const started = Date.now();
    let text: string;
    try {
      text = cleanTranscript(await this.transcriber.transcribe(pcm16k, sttPrompt(session.state.persona, session.state.product)));
    } catch (err) {
      console.error("Puheentunnistus epäonnistui:", err instanceof Error ? err.message : err);
      await thread.send("⚠️ Puhetta ei saatu tunnistettua. Sano uudelleen tai kirjoita tähän ketjuun.");
      return;
    }
    console.log(`🎙️ Myyjä puhui ${seconds.toFixed(1)} s, tunnistettu ${Date.now() - started} ms`);
    if (!text) return; // kohinaa tai hiljaisuutta
    if (!this.games.has(threadId) || session.state.status !== "active" || session.isBusy) return;

    await thread.send(`${interrupted ? "🎙️✋" : "🎙️"} **${game.sellerName}:** ${text}`);
    await this.playSellerTurn(game, text, (msg) => thread.send(msg).then(() => {}), { interrupted });
  }

  /** Yksi myyjän vuoro (kirjoitettu tai puhuttu): ostaja vastaa tekstinä ja äänitilassa ääneen. */
  private async playSellerTurn(game: ActiveGame, text: string, notify: (msg: string) => Promise<void>, context: TurnContext = {}): Promise<void> {
    const { session, thread } = game;
    clearTimeout(game.idleTimer);
    game.idleTimer = this.armIdleTimer(thread.id);

    await thread.sendTyping().catch(() => {});
    const typing = setInterval(() => void thread.sendTyping().catch(() => {}), 8000);
    try {
      const { decision, events, state } = await session.handleSellerMessage(text, context);
      clearInterval(typing);
      await thread.send(buyerLine(state.persona, decision.reply, decision.emotion));
      void game.voice?.say(decision.reply);
      const notes = eventNotes(state, events);
      if (notes.length) await thread.send(notes.join("\n"));
      await this.afterChange(game, events);
    } catch (err) {
      clearInterval(typing);
      if (err instanceof BuyerUnavailableError) {
        console.error("Ostaja ei vastannut:", err.detail);
        await notify(`⚠️ ${err.message}\n-# Viestisi ei kuluttanut vuoroa.`);
        return;
      }
      if (err instanceof SessionBusyError) return; // kirjoitettu ja puhuttu vuoro yhtä aikaa: myöhempi ohitetaan
      throw err;
    }
  }

  async onButton(interaction: ButtonInteraction): Promise<void> {
    const game = this.games.get(interaction.channelId);
    if (!game) {
      await interaction.reply({ content: NO_ACTIVE_GAME_MESSAGE, flags: MessageFlags.Ephemeral });
      return;
    }
    if (!this.canControl(game, interaction.user.id, interaction.user.bot)) {
      await interaction.reply({ content: "Vain myyjä voi käyttää näitä nappeja. Aloita oma kauppa komennolla /kauppa aloita.", flags: MessageFlags.Ephemeral });
      return;
    }
    if (game.session.isBusy) {
      await interaction.reply({ content: "Ostaja miettii vielä, odota hetki.", flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferUpdate();
    let events: GameEvent[] = [];
    if (interaction.customId === BUTTON.accept) events = game.session.accept();
    else if (interaction.customId === BUTTON.decline) events = game.session.declineFinal();
    else if (interaction.customId === BUTTON.quit) events = game.session.giveUp();
    await this.afterChange(game, events);
  }

  private async afterChange(game: ActiveGame, events: GameEvent[]): Promise<void> {
    const { session, statusMessage, sellerName, thread } = game;
    await statusMessage.edit({ embeds: [statusEmbed(session.state, sellerName)], components: statusButtons(session.state) });

    if (events.some((e) => e.type === "ended")) {
      clearTimeout(game.idleTimer);
      this.games.delete(thread.id);
      this.threadByUser.delete(session.state.sellerId);
      const saved = this.saveStats(game);
      if (game.voice) {
        // Annetaan viimeisen repliikin soida loppuun, sitten poistutaan kanavalta ja vapautetaan palvelin.
        const voice = game.voice;
        void voice.close().finally(() => this.voiceGuilds.delete(game.guildId));
      }
      await thread.send({
        content: "-# Ketju arkistoidaan minuutin kuluttua. Katso omat tilastosi: `/kauppa stats`",
        embeds: [resultEmbed(session.state, sellerName)],
      });
      if (saved && game.challengeDay) await this.announceChallengeRank(game, game.challengeDay);
      console.log(`Kauppa päättyi: ${sellerName} / ${session.state.persona.id} / ${session.state.outcome?.type}`);
      setTimeout(() => void this.archive(thread), ARCHIVE_DELAY_MS);
    }
  }

  /**
   * Botin muistissa ei ole peliä tälle ketjulle (peli päättyi tai botti käynnistyi uudelleen).
   * Kerrotaan siitä kerran ketjua kohden, ettei botti vain ohita viestejä hiljaa.
   */
  private async notifyNoActiveGame(message: Message): Promise<void> {
    const botId = message.client.user.id;
    if (!isGameThread(message.channel, botId) || this.notifiedThreads.has(message.channelId)) return;
    this.notifiedThreads.add(message.channelId);
    await message.reply(NO_ACTIVE_GAME_MESSAGE).catch((err) => console.warn("Ilmoitus katkenneeseen ketjuun epäonnistui:", err));
  }

  /** Tallentaa päättyneen pelin. Palauttaa false, jos tallennus epäonnistui (ei kaada peliä). */
  private saveStats(game: ActiveGame): boolean {
    if (!this.stats) return false;
    try {
      this.stats.recordRound(toRoundRecord(game.session.state, game.guildId, new Date(), game.challengeDay));
      return true;
    } catch (err) {
      // Tilastojen tallennusvirhe ei saa kaataa peliä.
      console.error("Tilastojen tallennus epäonnistui:", err);
      return false;
    }
  }

  private async announceChallengeRank(game: ActiveGame, day: string): Promise<void> {
    const rank = this.stats?.challengeRank(game.session.state.sellerId, game.guildId, day);
    if (rank) await game.thread.send(challengeRankMessage(rank.rank, rank.total));
  }

  private async archive(thread: ThreadChannel): Promise<void> {
    try {
      await thread.setArchived(true, "Kauppa päättyi");
    } catch (err) {
      console.warn(`Ketjun ${thread.id} arkistointi epäonnistui (puuttuuko Manage Threads -oikeus?):`, err instanceof Error ? err.message : err);
    }
  }

  private armIdleTimer(threadId: string): NodeJS.Timeout {
    return setTimeout(() => {
      const game = this.games.get(threadId);
      if (!game || game.session.isBusy) return;
      const events = game.session.timeOut();
      void this.afterChange(game, events).catch((err) => console.error("Aikakatkaisun käsittely epäonnistui:", err));
    }, IDLE_TIMEOUT_MS);
  }
}
