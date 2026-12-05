import { loadAiConfig, loadConfig } from "./config.js";
import { createClient } from "./bot/client.js";
import { GameManager } from "./bot/games.js";
import { createClaudeBuyerFactory } from "./ai/buyer.js";
import { StatsRepository } from "./db/stats.js";
import { AzureSpeaker, LocalSpeaker, type Speaker } from "./voice/speaker.js";
import { LocalTranscriber, type Transcriber } from "./voice/transcriber.js";

const config = loadConfig();
const aiConfig = loadAiConfig();

if (!config.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
  console.warn("⚠️  ANTHROPIC_API_KEY puuttuu .env-tiedostosta: ostaja ei pysty vastaamaan.");
}
console.log(`🤖 Ostajan malli: ${aiConfig.ANTHROPIC_MODEL} (effort: ${aiConfig.ANTHROPIC_EFFORT})`);

const stats = new StatsRepository(config.DATABASE_PATH);
console.log(`💾 Tilastot: ${config.DATABASE_PATH}`);

// Äänitila (vaihe 2a): ostaja puhuu valitulla puhesynteesillä (TTS_PROVIDER).
async function createSpeaker(): Promise<Speaker | null> {
  if (config.TTS_PROVIDER === "azure") {
    if (!config.AZURE_SPEECH_KEY) {
      console.warn("🔇 Äänitila pois päältä: TTS_PROVIDER=azure mutta AZURE_SPEECH_KEY puuttuu");
      return null;
    }
    console.log(`🔊 Äänitila käytössä (Azure, ${config.AZURE_SPEECH_REGION})`);
    return new AzureSpeaker(config.AZURE_SPEECH_KEY, config.AZURE_SPEECH_REGION);
  }
  if (config.TTS_PROVIDER === "elevenlabs") {
    console.warn("ElevenLabs-puhesynteesiä ei ole vielä toteutettu: käytetään paikallista Piperiä.");
  }
  const engine = config.TTS_PROVIDER === "f5" ? "f5" : "piper";
  const local = new LocalSpeaker(config.SPEECH_URL, engine);
  const health = await local.health();
  if (!health) {
    console.log(`⚠️  Äänitila: puhepalvelu ${config.SPEECH_URL} ei vastaa vielä. Ostajan puhe toimii, kun palvelu käynnistyy (npm run bot:start).`);
  } else if (engine === "f5") {
    console.log(`🔊 Äänitila käytössä (paikallinen F5, tila: ${health.f5}; Piper varalla)`);
  } else {
    console.log(`🔊 Äänitila käytössä (paikallinen Piper, ääni ${health.voice})`);
  }
  return local;
}
const speaker = await createSpeaker();

// Puheentunnistus (vaihe 2b): botti kuuntelee äänipelissä myyjää paikallisella Whisperillä.
async function createTranscriber(): Promise<Transcriber | null> {
  if (!speaker) return null;
  if (config.STT_PROVIDER === "off") {
    console.log("🎙️ Puheentunnistus pois päältä (STT_PROVIDER=off): myyntipuhe kirjoitetaan ketjuun.");
    return null;
  }
  if (config.STT_PROVIDER !== "whisper") {
    console.warn(`Puheentunnistusta ${config.STT_PROVIDER} ei ole toteutettu: botti ei kuuntele (käytä STT_PROVIDER=whisper).`);
    return null;
  }
  const whisper = new LocalTranscriber(config.SPEECH_URL);
  const status = await whisper.status();
  console.log(
    status === "ready" || status === "loading"
      ? `🎙️ Puheentunnistus käytössä (paikallinen Whisper, tila: ${status})`
      : `⚠️  Puheentunnistus: Whisper ei ole käytettävissä (${status ?? "puhepalvelu ei vastaa"}). Botti kuuntelee, kun palvelu on valmis.`,
  );
  return whisper;
}
const transcriber = await createTranscriber();

const limits = { dailyGames: config.DAILY_GAME_LIMIT, exemptUserIds: config.LIMIT_EXEMPT_USER_IDS };
console.log(
  limits.dailyGames > 0
    ? `🎟️  Päiväraja: ${limits.dailyGames} peliä per käyttäjä (${limits.exemptUserIds.size} vapautettua käyttäjää)`
    : "🎟️  Päiväraja pois päältä (DAILY_GAME_LIMIT=0)",
);

if (config.TESTER_BOT_IDS.size > 0) console.log(`🧪 Testibotteja sallittu: ${config.TESTER_BOT_IDS.size}`);
if (transcriber) console.log(`✋ Keskeytys ${config.VOICE_INTERRUPT === "on" ? "käytössä: myyjä voi puhua ostajan päälle" : "pois päältä (VOICE_INTERRUPT=off)"}`);
const games = new GameManager(
  createClaudeBuyerFactory(aiConfig),
  stats,
  speaker,
  transcriber,
  limits,
  config.TESTER_BOT_IDS,
  config.VOICE_INTERRUPT === "on",
);
const client = createClient(games, stats);

const shutdown = async (signal: string) => {
  console.log(`\n${signal} vastaanotettu, suljetaan...`);
  await client.destroy();
  stats.close();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

// Käsittelemätön lupausvirhe kaataisi Noden oletuksena koko botin ja kaikki käynnissä olevat pelit.
// Kirjataan se lokiin ja jatketaan: yksittäinen epäonnistunut Discord- tai API-kutsu ei saa pysäyttää muita pelejä.
process.on("unhandledRejection", (reason) => {
  console.error("Käsittelemätön virhe (botti jatkaa):", reason);
});

// Synkroninen poikkeus voi jättää prosessin epävakaaseen tilaan: kirjataan ja lopetetaan hallitusti,
// jolloin pm2 käynnistää botin puhtaasti uudelleen.
process.on("uncaughtException", (err) => {
  console.error("Kaatava virhe, botti käynnistetään uudelleen:", err);
  stats.close();
  process.exit(1);
});

await client.login(config.DISCORD_TOKEN);
