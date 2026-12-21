/**
 * Myyntipuuta seuraava myyjä. Päättelypuu (content/myyntipuut/_myyntilogiikka.yaml + <tuote>.yaml) päättää joka vuorolla
 * siirron, myyntikulman ja hinnan. Kielimalli vain muotoilee repliikin. Hyväksyntä ja hylkäys
 * tehdään ilman API-kutsua.
 *
 * Puu käyttää vain tietoja, jotka pelaajakin näkee: tilakortin mittarit, kärsivällisyyden, tarjouksen,
 * heikkousvihjeen, budjettiluokan ja keskustelun.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { type BudgetClass, type BuyerTuning, type Condition, type Playbook, type Pricing, type Rule } from "../content/playbook.js";
import { roundPrice } from "../game/engine.js";
import type { GameState } from "../game/types.js";
import { requestSellerTurn, sellerView, type Seller, type SellerTurn } from "./seller.js";

/** Budjettiluokka, kuten pelaaja näkee sen ostajalistassa (src/bot/ui.ts). */
export function budgetClass(budgetEur: number): BudgetClass {
  return budgetEur < 100 ? "pieni" : budgetEur < 400 ? "keskikokoinen" : "iso";
}

/** Ostajan tuotekohtaiset säädöt yhdistettynä yleisiin (_ostajat.yaml). Tuotekohtainen voittaa. */
export function mergeTuning(general: BuyerTuning | undefined, specific: BuyerTuning | undefined): BuyerTuning {
  const g = general ?? {};
  const s = specific ?? {};
  return {
    budjetti: s.budjetti ?? g.budjetti,
    hinnoittelu: { ...g.hinnoittelu, ...s.hinnoittelu },
    ohje: [g.ohje, s.ohje].filter(Boolean).join(" ") || undefined,
    ohita: [...(g.ohita ?? []), ...(s.ohita ?? [])],
    säännöt: [...(s.säännöt ?? []), ...(g.säännöt ?? [])],
  };
}

/**
 * Arvio siitä, paljonko ostaja maksaisi nyt. Sama muoto kuin pelin säännössä: maksukyky kasvaa
 * kiinnostuksen ja laskee epäluulon myötä. Budjetti on arvio, koska pelaaja näkee vain luokan.
 */
export function estimateCap(state: Pick<GameState, "interest" | "suspicion">, budgetEstimate: number): number {
  const interestFactor = Math.min(1, Math.max(0, (state.interest - 20) / 80));
  const trustFactor = 1 - Math.min(100, Math.max(0, state.suspicion)) / 200;
  return budgetEstimate * interestFactor * trustFactor;
}

/** Myyjän viimeksi pyytämä hinta keskustelusta (viimeinen "N €" tai "N euroa" myyjän repliikeissä). */
export function lastAskedPrice(state: Pick<GameState, "transcript">): number | null {
  for (let i = state.transcript.length - 1; i >= 0; i--) {
    const line = state.transcript[i]!;
    if (line.speaker !== "seller") continue;
    const matches = [...line.text.matchAll(/(\d+(?:[ \u00a0]\d{3})*(?:[,.]\d+)?)\s*(?:€|euro)/gi)];
    const last = matches.at(-1);
    if (last) return Number(last[1]!.replace(/[ \u00a0]/g, "").replace(",", "."));
  }
  return null;
}

export interface Context {
  state: GameState;
  pricing: Pricing;
  budgetEstimate: number;
  estimate: number;
  lastAsk: number | null;
}

export function matches(c: Condition, ctx: Context): boolean {
  const { state, estimate, pricing, lastAsk } = ctx;
  const offer = state.currentOffer;
  const checks: [unknown, () => boolean][] = [
    [c.tila, () => (c.tila === "viimeinen_tarjous") === (state.status === "final_offer")],
    [c.tarjous, () => (offer !== null) === c.tarjous],
    [c.tarjous_vähintään_arviosta, () => offer !== null && offer >= estimate * c.tarjous_vähintään_arviosta!],
    [c.tarjous_yli_alimman, () => (offer !== null && offer >= pricing.alin_eur) === c.tarjous_yli_alimman],
    [c.kiinnostus_vähintään, () => state.interest >= c.kiinnostus_vähintään!],
    [c.kiinnostus_alle, () => state.interest < c.kiinnostus_alle!],
    [c.epäluulo_vähintään, () => state.suspicion >= c.epäluulo_vähintään!],
    [c.epäluulo_alle, () => state.suspicion < c.epäluulo_alle!],
    [c.heikkous_löydetty, () => state.weaknessFound === c.heikkous_löydetty],
    [c.hinta_pyydetty, () => (lastAsk !== null) === c.hinta_pyydetty],
    [c.vuoro_enintään, () => state.turn <= c.vuoro_enintään!],
    [c.vuoro_vähintään, () => state.turn >= c.vuoro_vähintään!],
    [c.vuoroja_enintään, () => state.turnsLeft <= c.vuoroja_enintään!],
  ];
  return checks.every(([value, test]) => value === undefined || test());
}

export interface PlaybookDecision {
  rule: string;
  toiminto: SellerTurn["toiminto"];
  taktiikka?: string;
  kulma?: { nimi: string; teksti: string };
  /** Hinta, joka repliikissä pitää pyytää. null = älä mainitse hintaa. */
  hinta: number | null;
  ohje?: string;
  estimate: number;
  /** Hinnan yläraja euroina. */
  katto: number;
}

/** Käy puun läpi ja palauttaa ensimmäisen osuvan säännön siirron. */
export function decide(state: GameState, playbook: Playbook, generalTuning: Record<string, BuyerTuning> = {}): PlaybookDecision {
  const tuning = mergeTuning(generalTuning[state.persona.id], playbook.ostajat[state.persona.id]);
  const pricing: Pricing = { ...playbook.hinnoittelu, ...tuning.hinnoittelu };
  const budgetEstimate = tuning.budjetti ?? pricing.budjetti[budgetClass(state.persona.budgetEur)];
  const ctx: Context = { state, pricing, budgetEstimate, estimate: estimateCap(state, budgetEstimate), lastAsk: lastAskedPrice(state) };

  const skip = new Set(tuning.ohita);
  const rules: Rule[] = [...(tuning.säännöt ?? []), ...playbook.puu.filter((r) => !skip.has(r.nimi))];
  const rule = rules.find((r) => matches(r.kun, ctx)) ?? playbook.puu.at(-1)!;
  const tee = rule.tee;

  // Hyväksyä voi vain voimassa olevan tarjouksen, ja hylätä vain viimeisen tarjouksen.
  let toiminto = tee.toiminto;
  if (toiminto === "hyväksy" && state.currentOffer === null) toiminto = "puhu";
  if (toiminto === "hylkää" && state.status !== "final_offer") toiminto = "puhu";
  if (state.status === "final_offer" && toiminto === "puhu") toiminto = "hyväksy";

  return {
    rule: rule.nimi,
    toiminto,
    taktiikka: tee.taktiikka,
    kulma: tee.kulma ? { nimi: tee.kulma, teksti: tee.kulma === "vihje" ? `Ostajan heikkousvihje: ${state.persona.weaknessHint}` : playbook.kulmat[tee.kulma]! } : undefined,
    hinta: toiminto === "puhu" ? price(tee.hinta, tee.kerroin, ctx) : null,
    ohje: tuning.ohje,
    estimate: ctx.estimate,
    // Matalalla kiinnostuksella arvio on lähellä nollaa, joten katto lasketaan vähintään puolesta budjetista.
    katto: roundPrice(Math.max(pricing.alin_eur, pricing.katto * Math.max(ctx.estimate, budgetEstimate * 0.5))),
  };
}

function price(mode: Rule["tee"]["hinta"], factor: number | undefined, ctx: Context): number | null {
  const { pricing, estimate, lastAsk, state } = ctx;
  let p: number;
  switch (mode) {
    case "ei":
      return null;
    case "pyydä":
      p = estimate * (factor ?? pricing.pyyntö);
      break;
    case "pidä":
      p = lastAsk ?? estimate * (factor ?? pricing.pyyntö);
      break;
    case "laske":
      p = (lastAsk ?? estimate * (factor ?? pricing.pyyntö)) * (1 - pricing.laske);
      break;
    case "vastatarjous": {
      // Ostaja nostaa tarjoustaan hitaasti, joten vastatarjous puolittaa eron eikä hyppää tavoitteeseen.
      const target = estimate * (factor ?? pricing.pyyntö);
      p = state.currentOffer !== null ? state.currentOffer + Math.max(0, target - state.currentOffer) / 2 : target;
      break;
    }
  }
  // Ei koskaan alle alimman hinnan eikä alle ostajan omaa tarjousta.
  const floor = Math.max(pricing.alin_eur, state.currentOffer !== null ? state.currentOffer * 1.05 : 0);
  return roundPrice(Math.max(p, floor)) || roundPrice(floor) || 0.01;
}

/**
 * Hybridimyyjä: myyntipuu päättää hyväksynnän ja hylkäyksen sekä hinnan ylärajan. Puheesta päättää
 * vapaa myyjä (SELLER_SYSTEM_PROMPT), jolle puun sääntö, kulma, hintavinkki ja ostajaohje annetaan
 * vinkkeinä. Mittaukset 2026-12-21: puu, joka ohjasi jokaista repliikkiä, myi selvästi huonommin kuin
 * vapaa myyjä, koska se pilkkoi heikkouden, tuotteen ja hinnan eri vuoroille.
 */
export function playbookView(state: GameState, d: PlaybookDecision): string {
  const hints = [
    `Tilakortti: kiinnostus ${state.interest}/100, epäluulo ${state.suspicion}/100, heikkous ${state.weaknessFound ? "löydetty" : "ei vielä löydetty"}.`,
    `Myyntipuun vinkit (saat poiketa niistä, jos keskustelu vaatii):`,
    d.taktiikka ? `- ${d.taktiikka}` : null,
    d.kulma ? `- Myyntikulma: ${d.kulma.teksti}` : null,
    d.hinta !== null ? `- Jos nimeät hinnan nyt, sopiva on noin ${d.hinta.toLocaleString("fi-FI")} €.` : null,
    `- Älä pyydä yli ${d.katto.toLocaleString("fi-FI")} €: se on enemmän kuin ostajalla on nyt varaa maksaa.`,
    d.ohje ? `- ${d.ohje}` : null,
  ].filter(Boolean);
  return sellerView(state).replace(/\n\nMikä on seuraava siirtosi\?$/, `\n\n${hints.join("\n")}\n\nMikä on seuraava siirtosi?`);
}

/**
 * Hinnan yläraja: jos repliikissä pyydetään enemmän kuin katto, hinta korvataan katolla.
 * Ostaja ei voi maksaa yli maksukykynsä, joten liian kova pyyntö vain hukkaa vuoron.
 */
export function capPrices(speech: string, cap: number): string {
  return speech.replace(/(\d+(?:[ \u00a0]\d{3})*(?:[,.]\d+)?)(\s*)(€|euro)/gi, (match, num: string, space: string, unit: string) => {
    const value = Number(num.replace(/[ \u00a0]/g, "").replace(",", "."));
    return value > cap ? `${cap.toLocaleString("fi-FI")}${space}${unit}` : match;
  });
}

/**
 * Myyjä, joka seuraa tuotteen myyntipuuta hybridinä. Tuotteet, joilla ei ole myyntipuuta, hoitaa
 * varamyyjä (tavallinen ClaudeSeller).
 */
export class PlaybookSeller implements Seller {
  constructor(
    private readonly client: Anthropic,
    private readonly model: string,
    private readonly playbooks: Map<string, Playbook>,
    private readonly tunings: Record<string, BuyerTuning>,
    private readonly fallback: Seller,
  ) {}

  async nextTurn(state: GameState): Promise<SellerTurn> {
    const playbook = this.playbooks.get(state.product.id);
    if (!playbook) return this.fallback.nextTurn(state);
    const d = decide(state, playbook, this.tunings);
    if (d.toiminto !== "puhu") return { toiminto: d.toiminto, puhe: "", rule: d.rule };
    const turn = await requestSellerTurn(this.client, this.model, playbookView(state, d));
    return { ...turn, puhe: capPrices(turn.puhe, d.katto), rule: d.rule };
  }
}
