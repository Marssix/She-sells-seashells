/**
 * Tasapainosimulaatio: tekoälymyyjä pelaa pelejä oikeaa ostajaa ja pelimoottoria vastaan ilman Discordia.
 * Tämän tiedoston logiikka on testattavissa skriptatuilla ostajalla ja myyjällä (tests/balance.test.ts).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { BuyerUnavailableError } from "../ai/buyer.js";
import { correctSellerTurn, type Seller } from "../ai/seller.js";
import type { Persona } from "../content/personas.js";
import type { Product } from "../content/products.js";
import { computeScore, maxPrice, sanitizeSellerText, scoringValue } from "../game/engine.js";
import { GameSession, type Buyer } from "../game/session.js";
import type { BuyerDecision, GameEvent, GameState, Outcome, TranscriptLine } from "../game/types.js";

export type ResultOutcome = Outcome["type"] | "error";

/** Pelin mittarit yhdellä hetkellä. */
export interface Snapshot {
  interest: number;
  suspicion: number;
  turnsLeft: number;
  currentOffer: number | null;
  status: GameState["status"];
  /** Suurin hinta, jonka ostaja olisi tässä tilassa valmis maksamaan (moottorin laskema). */
  maxPriceEur: number;
}

/** Yksi myyjän siirto ja sen seuraukset. Tästä rakennetaan tarkastettava pelikertomus. */
export interface SimStep {
  /** Ostajan vuoron numero siirron jälkeen. */
  turn: number;
  seller: {
    action: "puhu" | "hyväksy" | "hylkää";
    text: string;
    /** Myyjän alkuperäinen siirto, jos peli korjasi sen (correctSellerTurn). */
    correctedFrom?: "puhu" | "hyväksy" | "hylkää";
    /** Alkuperäisen puheen pituus merkkeinä, jos peli lyhensi sen (SELLER_MAX_CHARS). */
    shortenedFrom?: number;
    /** Myyntipuun sääntö, joka valitsi siirron (--myyntipuu). */
    rule?: string;
  };
  /** Ostajan (Clauden) ehdotus sellaisenaan. Puuttuu, kun myyjä hyväksyi tai hylkäsi tarjouksen. */
  buyer?: BuyerDecision;
  /** Moottorin tapahtumat: mitä ehdotuksesta oikeasti toteutui. */
  events: GameEvent[];
  after: Snapshot;
  error?: string;
}

export function snapshot(state: GameState): Snapshot {
  return {
    interest: state.interest,
    suspicion: state.suspicion,
    turnsLeft: state.turnsLeft,
    currentOffer: state.currentOffer,
    status: state.status,
    maxPriceEur: maxPrice(state),
  };
}

export interface GameResult {
  personaId: string;
  productId: string;
  outcome: ResultOutcome;
  priceEur: number;
  trueValueEur: number;
  /** Myyntihinta / tuotteen arvo (0 €:n tuotteilla 0,10 €:a vasten). */
  ratio: number;
  score: number;
  turnsUsed: number;
  weaknessFound: boolean;
  maxInterest: number;
  error?: string;
  /** Tila ennen ensimmäistä siirtoa. */
  start?: Snapshot;
  /** Siirrot järjestyksessä. Puuttuu vanhoista raporteista. */
  steps?: SimStep[];
  transcript: TranscriptLine[];
}

/** Pelaa yhden pelin loppuun. Ei heitä virhettä: epäonnistunut peli palautetaan tuloksella "error". */
export async function simulateGame(persona: Persona, product: Product, buyer: Buyer, seller: Seller): Promise<GameResult> {
  const session = new GameSession(persona, product, "simulaatio", buyer);
  let maxInterest = session.state.interest;
  // Jokainen myyjän repliikki kuluttaa ostajan vuoron, joten peli päättyy viimeistään tämän jälkeen.
  const maxSteps = persona.patienceTurns + 2;
  const start = snapshot(session.state);
  const steps: SimStep[] = [];
  let error: string | undefined;
  try {
    for (let step = 0; step < maxSteps && session.state.status !== "ended"; step++) {
      const proposed = await seller.nextTurn(session.state);
      const turn = correctSellerTurn(proposed, session.state);
      const record: SimStep = {
        turn: session.state.turn,
        seller: {
          action: turn.toiminto,
          text: turn.toiminto === "puhu" ? sanitizeSellerText(turn.puhe) : "",
          ...(proposed.toiminto !== turn.toiminto ? { correctedFrom: proposed.toiminto } : {}),
          ...(turn.toiminto === "puhu" && proposed.puhe.trim().length > turn.puhe.length ? { shortenedFrom: proposed.puhe.trim().length } : {}),
          ...(proposed.rule ? { rule: proposed.rule } : {}),
        },
        events: [],
        after: start,
      };
      steps.push(record);
      try {
        if (turn.toiminto === "hyväksy") record.events = session.accept();
        else if (turn.toiminto === "hylkää") record.events = session.declineFinal();
        else {
          const result = await session.handleSellerMessage(turn.puhe);
          record.buyer = result.decision;
          record.events = result.events;
          maxInterest = Math.max(maxInterest, result.state.interest);
        }
      } finally {
        record.turn = session.state.turn;
        record.after = snapshot(session.state);
      }
    }
    if (session.state.status !== "ended") session.giveUp();
  } catch (err) {
    error = err instanceof BuyerUnavailableError ? err.detail : err instanceof Error ? err.message : String(err);
    const last = steps.at(-1);
    if (last) last.error = error;
  }

  const { state } = session;
  const score = computeScore(state);
  return {
    personaId: persona.id,
    productId: product.id,
    outcome: error ? "error" : (state.outcome?.type ?? "gave_up"),
    priceEur: score.priceEur,
    trueValueEur: product.trueValueEur,
    ratio: score.priceEur / scoringValue(product.trueValueEur),
    score: score.total,
    turnsUsed: state.turn,
    weaknessFound: state.weaknessFound,
    maxInterest,
    ...(error ? { error } : {}),
    start,
    steps,
    transcript: state.transcript,
  };
}

/** Sama tuotejärjestys jokaiselle ostajalle: kiinteällä siemenellä sekoitettu lista, tarvittaessa kierretty. */
export function productRotation(items: readonly Product[], count: number, seed = 1): Product[] {
  let s = seed >>> 0;
  const random = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return Array.from({ length: count }, (_, i) => shuffled[i % shuffled.length]!);
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const average = (values: number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export interface Summary {
  personaId: string;
  /** Onnistuneet pelit (virhepelit eivät ole mukana). */
  games: number;
  errors: number;
  soldPct: number;
  avgSoldPrice: number | null;
  medianRatio: number | null;
  avgScore: number;
  avgTurns: number;
  weaknessPct: number;
  outcomes: Partial<Record<ResultOutcome, number>>;
}

function summarizeGroup(personaId: string, results: GameResult[]): Summary {
  const ok = results.filter((r) => r.outcome !== "error");
  const sold = ok.filter((r) => r.outcome === "sold");
  const outcomes: Partial<Record<ResultOutcome, number>> = {};
  for (const r of results) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
  const pct = (n: number) => (ok.length ? Math.round((n / ok.length) * 100) : 0);
  return {
    personaId,
    games: ok.length,
    errors: results.length - ok.length,
    soldPct: pct(sold.length),
    avgSoldPrice: average(sold.map((r) => r.priceEur)),
    medianRatio: median(sold.map((r) => r.ratio)),
    avgScore: average(ok.map((r) => r.score)) ?? 0,
    avgTurns: average(ok.map((r) => r.turnsUsed)) ?? 0,
    weaknessPct: pct(ok.filter((r) => r.weaknessFound).length),
    outcomes,
  };
}

/** Yhteenveto ostajittain (syötteen järjestyksessä) ja kaikista peleistä yhteensä. */
export function summarize(results: GameResult[]): { perPersona: Summary[]; total: Summary } {
  const ids = [...new Set(results.map((r) => r.personaId))];
  return {
    perPersona: ids.map((id) => summarizeGroup(id, results.filter((r) => r.personaId === id))),
    total: summarizeGroup("yhteensä", results),
  };
}

export interface Usage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** Laskee tokenit käärimällä asiakkaan beta.messages.parse-kutsun (ostaja ja myyjä käyttävät vain sitä). */
export function meteredClient(client: Anthropic, usage: Usage): Anthropic {
  return {
    beta: {
      messages: {
        parse: async (...args: Parameters<Anthropic["beta"]["messages"]["parse"]>) => {
          const response = await client.beta.messages.parse(...args);
          usage.calls++;
          usage.inputTokens += response.usage.input_tokens;
          usage.outputTokens += response.usage.output_tokens;
          usage.cacheReadTokens += response.usage.cache_read_input_tokens ?? 0;
          usage.cacheWriteTokens += response.usage.cache_creation_input_tokens ?? 0;
          return response;
        },
      },
    },
  } as unknown as Anthropic;
}

/** Ajaa tehtävät enintään `concurrency` kerrallaan ja palauttaa tulokset alkuperäisessä järjestyksessä. */
export async function runPool<T>(tasks: (() => Promise<T>)[], concurrency: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]!();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, tasks.length)) }, worker));
  return results;
}

const OUTCOME_LABEL: Record<ResultOutcome, string> = {
  sold: "myyty",
  hung_up: "puhelu suljettu",
  walked_away: "lähti",
  timeout: "aika loppui",
  gave_up: "luovutettu",
  error: "virhe",
};

const fmt = (v: number | null, digits = 0) => (v === null ? "–" : v.toLocaleString("fi-FI", { maximumFractionDigits: digits }));

export function renderMarkdown(summary: { perPersona: Summary[]; total: Summary }, meta: { date: string; buyerModel: string; sellerModel: string; gamesPerPersona: number; usage: Usage }): string {
  const row = (s: Summary) =>
    `| ${s.personaId} | ${s.games}${s.errors ? ` (+${s.errors} virhettä)` : ""} | ${s.soldPct} % | ${fmt(s.avgSoldPrice, 2)} € | ${fmt(s.medianRatio, 1)}× | ${fmt(s.avgScore)} | ${fmt(s.avgTurns, 1)} | ${s.weaknessPct} % | ${Object.entries(s.outcomes)
      .map(([o, n]) => `${OUTCOME_LABEL[o as ResultOutcome]} ${n}`)
      .join(", ")} |`;
  const { usage } = meta;
  return [
    `# Tasapainoraportti ${meta.date}`,
    "",
    `Ostajan malli: ${meta.buyerModel} · myyjän malli: ${meta.sellerModel} · ${meta.gamesPerPersona} peliä per ostaja`,
    "",
    "| Ostaja | Pelit | Myyty | Keskihinta | Ylihinta (mediaani) | Pisteet (ka.) | Vuorot (ka.) | Heikkous | Lopputulokset |",
    "|---|---|---|---|---|---|---|---|---|",
    ...summary.perPersona.map(row),
    row(summary.total).replace(/^\| yhteensä/, "| **yhteensä**"),
    "",
    `API-kutsuja ${usage.calls} · syöte ${usage.inputTokens} tokenia (+ välimuistista ${usage.cacheReadTokens}, välimuistiin ${usage.cacheWriteTokens}) · tuloste ${usage.outputTokens} tokenia`,
    "",
  ].join("\n");
}
