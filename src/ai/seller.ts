/**
 * Tekoälymyyjä tasapainosimulaatioon (npm run balance). Näkee vain sen, minkä pelaajakin näkee:
 * tuotteen ja sen todellisen arvon, ostajan julkisen esittelyn, heikkousvihjeen, keskustelun ja voimassa olevan tarjouksen.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { GameState } from "../game/types.js";
import { supportsServerFallback } from "./buyer.js";

export const SELLER_ACTIONS = ["puhu", "hyväksy", "hylkää"] as const;
export type SellerAction = (typeof SELLER_ACTIONS)[number];

export interface SellerTurn {
  toiminto: SellerAction;
  puhe: string;
  /** Myyntipuun sääntö, joka valitsi siirron (vain PlaybookSeller). */
  rule?: string;
}

/** Rajapinta myyjälle. Simulaatiossa Claude, testeissä skriptattu myyjä. */
export interface Seller {
  nextTurn(state: GameState): Promise<SellerTurn>;
}

const SellerTurnSchema = z.object({
  toiminto: z
    .enum(SELLER_ACTIONS)
    .describe("puhu = sano repliikki ostajalle; hyväksy = hyväksy ostajan voimassa oleva tarjous; hylkää = hylkää viimeinen tarjous"),
  puhe: z.string().describe("Mitä sanot ostajalle. Tyhjä, jos hyväksyt tai hylkäät."),
});

/** Myyjän käsikirjoitus: järjestelmäprompti, joka on sama koko simulaation ajan. */
export const SELLER_SYSTEM_PROMPT = `Olet myyjä suomenkielisessä pelissä, jossa myydään absurdeja tuotteita tekoälyostajalle. Yrität saada ostajan maksamaan tuotteesta mahdollisimman hyvän hinnan. Pisteet tulevat siitä, montako kertaa tuotteen todellisen arvon saat: tavoite on myydä moninkertaisella hinnalla.

Miten pelaat:
- Vastaa 1–3 lyhyellä lauseella rentoa puhekieltä, yhteensä enintään noin 150 merkkiä: repliikki sanotaan ääneen, ja pitkä puhe katkaistaan. Ei emojeita eikä muotoilua.
- Kuuntele ostajaa ja vastaa siihen, mitä hän juuri sanoi. Vastaa hänen kysymyksiinsä.
- Ostajalla on salainen heikkous. Vihje kertoo, mihin suuntaan se viittaa: yritä osua siihen.
- Ole luova ja hauska, mutta pysy totuudessa tuotteen ominaisuuksista: tuotteen kuvaus kertoo, mikä se oikeasti on. Älä väitä tuotteesta mitään, mikä on ristiriidassa kuvauksen kanssa, äläkä sano itseäsi vastaan. Rehellisyys tuotteen puutteista ja huumori laskevat ostajan epäluuloa, valheet ja kova painostus nostavat sitä.
- Rakenna ensin kiinnostusta: kerro, miksi juuri tämä ostaja hyötyisi tuotteesta, ja vastaa hänen kysymyksiinsä. Älä nimeä hintaa ensimmäisissä repliikeissä.
- Hinta on sinun päätöksesi, eikä se ole valhe. Älä koskaan pyydä tuotteen todellista arvoa, panttia, ostohintaa tai muuta "virallista" hintaa, äläkä mainitse niitä hinnan perusteena. Hinta perustuu siihen, mitä tuote on juuri tälle ostajalle arvoinen ja mitä hänellä on varaa maksaa.
- Arvioi ostajan esittelystä ja puheista, paljonko hänellä on varaa maksaa ja kuinka paljon hän tuotetta haluaa. Ne ratkaisevat hinnan, eivät tuotteen arvo: varakkaalta ja innostuneelta ostajalta pyydä rohkeasti, vaikka kymmeniä tai satoja euroja halvastakin tuotteesta. Tiukalla budjetilla elävältä pyydä vähemmän, mutta silloinkin moninkertaisesti tuotteen arvo.
- Nimeä hinta vasta, kun ostaja vaikuttaa kiinnostuneelta tai kysyy hintaa. Aloita selvästi yli sen, minkä uskot ostajan maksavan.
- Jos ostaja suostuu helposti tai tarjoaa heti lähelle pyyntöäsi, hintasi on liian matala: älä laske, vaan perustele ja pidä tai nosta pyyntöä. Jos ostaja tyrmää hinnan jyrkästi tai kertoo, ettei hänellä ole varaa, laske kerralla enintään noin kolmanneksen ja jatka perustelemista.
- Tingi: älä hyväksy ensimmäistä tarjousta, vaan pyydä enemmän ja perustele. Älä koskaan tarjoa itse hintaa, joka on ostajan tarjousta tai tuotteen todellista arvoa pienempi. Hyväksy tarjous, kun ostaja ei enää nosta sitä tai hänen kärsivällisyytensä on loppumassa (enintään kaksi vuoroa jäljellä).
- Viimeiseen tarjoukseen vastaa aina "hyväksy" tai "hylkää". Hylkää vain, jos tarjous on tuotteen todellista arvoa pienempi.`;

/** Pelaajalle näkyvät tiedot tekstinä. Ei salaista heikkoutta, taustaa eikä mittareita. */
export function sellerView(state: GameState): string {
  const { persona, product } = state;
  const lines = state.transcript.map((l) => `${l.speaker === "seller" ? "minä" : "ostaja"}: ${l.text}`).join("\n");
  const offer =
    state.currentOffer === null
      ? "Ostajalla ei ole voimassa olevaa tarjousta."
      : state.status === "final_offer"
        ? `Ostajan kärsivällisyys loppui. Viimeinen tarjous on ${state.currentOffer} €: hyväksy tai hylkää.`
        : `Ostajalla on voimassa oleva tarjous: ${state.currentOffer} €. Voit hyväksyä sen tai jatkaa tinkimistä.`;
  return [
    `Tuote: ${product.name} (${product.description})`,
    `Tuotteen todellinen arvo: ${product.trueValueEur.toLocaleString("fi-FI")} € (näkyy pelaajallekin tilakortissa; pisteet lasketaan tästä, ei hinnan perusteeksi)`,
    `Ostaja: ${persona.name}, ${persona.age} v. ${persona.intro}`,
    `Vihje ostajan heikkoudesta: ${persona.weaknessHint}`,
    `Ostajan kärsivällisyyttä jäljellä: ${Math.max(0, state.turnsLeft)}/${persona.patienceTurns} vuoroa`,
    "",
    `Keskustelu tähän asti:\n${lines}`,
    "",
    offer,
    "",
    "Mikä on seuraava siirtosi?",
  ].join("\n");
}

/**
 * Simulaation myyjän repliikin enimmäispituus. Oikea pelaaja puhuu lyhyesti, joten pitkä repliikki
 * antaisi ostajalle enemmän perusteluja per vuoro kuin oikeassa pelissä.
 */
export const SELLER_MAX_CHARS = 160;

/** Lyhentää puheen viimeiseen kokonaiseen lauseeseen rajan sisällä, tai viimeiseen sanaan, jos lausetta ei mahdu. */
export function shortenSpeech(text: string, max = SELLER_MAX_CHARS): string {
  const t = text.trim();
  if (t.length <= max) return t;
  // Viimeinen lauseen loppumerkki rajan sisällä, jonka perässä on välilyönti.
  let sentenceEnd = -1;
  for (let i = 0; i < max; i++) if (/[.!?]/.test(t[i]!) && t[i + 1] === " ") sentenceEnd = i;
  if (sentenceEnd >= 40) return t.slice(0, sentenceEnd + 1);
  const space = t.lastIndexOf(" ", max - 1);
  return `${t.slice(0, space > 0 ? space : max - 1).replace(/[,;:\s]+$/, "")}.`;
}

/**
 * Korjaa siirron, jota peli ei hyväksyisi. Viimeisen tarjouksen tilassa ei voi enää puhua,
 * joten puhe tulkitaan hyväksynnäksi. Liian pitkä puhe lyhennetään (SELLER_MAX_CHARS).
 */
export function correctSellerTurn(turn: SellerTurn, state: Pick<GameState, "status" | "currentOffer">): SellerTurn {
  if (state.status === "final_offer") return turn.toiminto === "hylkää" ? turn : { toiminto: "hyväksy", puhe: "" };
  if (turn.toiminto === "hylkää") return { toiminto: "puhu", puhe: shortenSpeech(turn.puhe) || "Mietitään vielä." };
  if (turn.toiminto === "hyväksy" && state.currentOffer === null) return { toiminto: "puhu", puhe: shortenSpeech(turn.puhe) || "Mitä tarjoat?" };
  if (turn.toiminto === "puhu") return { ...turn, puhe: shortenSpeech(turn.puhe) || "No mitäs tykkäät?" };
  return turn;
}

/** Myyjän pyynnön asetukset, jotka kirjataan raporttiin. */
export const SELLER_REQUEST = { maxTokens: 4000, effort: "low" } as const;

/**
 * Claude-myyjä. Palauttaa siirron sellaisenaan: simulaattori korjaa sen (correctSellerTurn)
 * ja kirjaa korjauksen raporttiin.
 */
export class ClaudeSeller implements Seller {
  constructor(
    private readonly client: Anthropic,
    private readonly model: string,
  ) {}

  async nextTurn(state: GameState): Promise<SellerTurn> {
    return requestSellerTurn(this.client, this.model, sellerView(state));
  }
}

/**
 * Pyytää mallilta myyjän siirron annetulla vuoroviestillä. Kieltäytyminen tai jäsentymätön vastaus
 * palauttaa tyhjän puheen, jonka simulaattori korjaa oletuslauseeksi.
 */
export async function requestSellerTurn(client: Anthropic, model: string, content: string): Promise<SellerTurn> {
  const response = await client.beta.messages.parse({
    model,
    max_tokens: SELLER_REQUEST.maxTokens,
    ...(supportsServerFallback(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    output_config: { effort: SELLER_REQUEST.effort, format: betaZodOutputFormat(SellerTurnSchema) },
    system: [{ type: "text", text: SELLER_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return { toiminto: "puhu", puhe: "" };
  return response.parsed_output;
}
