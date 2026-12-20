/** Speksin balance-simulator skenaariot (openspec/changes/add-balance-simulator). */
import { describe, expect, it } from "vitest";
import { BuyerUnavailableError } from "../src/ai/buyer.js";
import { correctSellerTurn, SELLER_MAX_CHARS, SELLER_SYSTEM_PROMPT, sellerView, shortenSpeech, type Seller, type SellerTurn } from "../src/ai/seller.js";
import { personas, type Persona } from "../src/content/personas.js";
import { products, type Product } from "../src/content/products.js";
import { createGame } from "../src/game/engine.js";
import type { Buyer } from "../src/game/session.js";
import type { BuyerDecision } from "../src/game/types.js";
import { median, productRotation, renderMarkdown, runPool, simulateGame, summarize, type GameResult } from "../src/sim/balance.js";

const persona: Persona = { ...personas[0]!, budgetEur: 200, patienceTurns: 4, startInterest: 50, startSuspicion: 10 };
const product: Product = { ...products[0]!, trueValueEur: 2, absurdity: 1 };

const decision = (d: Partial<BuyerDecision> = {}): BuyerDecision => ({
  reply: "Hmm.",
  emotion: "neutral",
  interest_delta: 0,
  suspicion_delta: 0,
  weakness_triggered: false,
  action: "continue",
  price_eur: null,
  seller_asked_price_eur: null,
  ...d,
});

const scriptedBuyer = (script: (BuyerDecision | Error)[]): Buyer => ({
  respond: async () => {
    const next = script.shift() ?? decision();
    if (next instanceof Error) throw next;
    return next;
  },
});

/** Myyjä, joka puhuu ja hyväksyy ensimmäisen tarjouksen (tai noudattaa annettua käsikirjoitusta). */
const scriptedSeller = (script: SellerTurn[] = []): Seller => ({
  nextTurn: async (state) => script.shift() ?? (state.currentOffer !== null ? { toiminto: "hyväksy", puhe: "" } : { toiminto: "puhu", puhe: "Osta tämä!" }),
});

describe("simuloitu peli", () => {
  it("kauppa syntyy, kun myyjä hyväksyy ostajan tarjouksen", async () => {
    const r = await simulateGame(persona, product, scriptedBuyer([decision({ interest_delta: 10, action: "offer", price_eur: 20 })]), scriptedSeller());
    expect(r).toMatchObject({ outcome: "sold", priceEur: 20, ratio: 10, turnsUsed: 1, personaId: persona.id, productId: product.id });
    expect(r.score).toBeGreaterThan(0);
    expect(r.maxInterest).toBe(65);
  });

  it("viimeiseen tarjoukseen vastataan, ja puhe tulkitaan hyväksynnäksi", async () => {
    const buyer = scriptedBuyer([decision({ action: "offer", price_eur: 15 }), decision(), decision(), decision()]);
    const seller = scriptedSeller(Array.from({ length: 5 }, () => ({ toiminto: "puhu" as const, puhe: "Lisää hintaa!" })));
    const r = await simulateGame(persona, product, buyer, seller);
    expect(r).toMatchObject({ outcome: "sold", priceEur: 15, turnsUsed: 4 });
  });

  it("ilman tarjousta peli päättyy kärsivällisyyden loppuessa", async () => {
    const r = await simulateGame({ ...persona, startInterest: 20 }, product, scriptedBuyer([]), scriptedSeller());
    expect(r).toMatchObject({ outcome: "timeout", priceEur: 0, score: 0, turnsUsed: 4 });
  });

  it("API-virhe merkitään virheeksi eikä heitä", async () => {
    const r = await simulateGame(persona, product, scriptedBuyer([new BuyerUnavailableError("Ostaja ei vastannut.", true, "API 529: overloaded")]), scriptedSeller());
    expect(r).toMatchObject({ outcome: "error", error: "API 529: overloaded" });
  });
});

describe("myyjän siirron korjaus", () => {
  const active = { status: "active" as const, currentOffer: 20 };
  it("hylkäys ilman viimeistä tarjousta muuttuu puheeksi", () => {
    expect(correctSellerTurn({ toiminto: "hylkää", puhe: "" }, active)).toEqual({ toiminto: "puhu", puhe: "Mietitään vielä." });
  });
  it("hyväksyntä ilman tarjousta muuttuu puheeksi", () => {
    expect(correctSellerTurn({ toiminto: "hyväksy", puhe: "" }, { status: "active", currentOffer: null }).toiminto).toBe("puhu");
  });
  it("tyhjä puhe saa oletuslauseen", () => {
    expect(correctSellerTurn({ toiminto: "puhu", puhe: " " }, active).puhe).toBe("No mitäs tykkäät?");
  });
  it("viimeisen tarjouksen aikana puhe on hyväksyntä ja hylkäys säilyy", () => {
    const final = { status: "final_offer" as const, currentOffer: 20 };
    expect(correctSellerTurn({ toiminto: "puhu", puhe: "Vielä yksi juttu" }, final).toiminto).toBe("hyväksy");
    expect(correctSellerTurn({ toiminto: "hylkää", puhe: "" }, final).toiminto).toBe("hylkää");
  });
});

describe("myyjän näkymä", () => {
  it("sisältää vihjeen mutta ei salaista heikkoutta, taustaa eikä mittareita", () => {
    const view = sellerView(createGame(personas[0]!, products[0]!, "sim"));
    expect(view).toContain(personas[0]!.weaknessHint);
    expect(view).toContain(products[0]!.name);
    expect(view).toContain(`Tuotteen todellinen arvo: ${products[0]!.trueValueEur.toLocaleString("fi-FI")} €`);
    expect(view).not.toContain(personas[0]!.weakness);
    expect(view).not.toContain(personas[0]!.background);
    expect(view).not.toMatch(/Kiinnostus|Epäluulo/);
  });
});

describe("tuotekierto", () => {
  it("on sama joka kerta ja kiertää, kun pelejä on enemmän kuin tuotteita", () => {
    const a = productRotation(products, 3);
    expect(productRotation(products, 3)).toEqual(a);
    const long = productRotation(products.slice(0, 2), 5);
    expect(long[0]).toBe(long[2]);
    expect(long[1]).toBe(long[3]);
  });
  it("eri siemen antaa eri tuotteet, sama siemen samat", () => {
    const ids = (seed: number) => productRotation(products, 6, seed).map((p) => p.id).join();
    expect(ids(7)).toBe(ids(7));
    expect(ids(7)).not.toBe(ids(1));
  });
});

describe("yhteenveto", () => {
  const result = (r: Partial<GameResult>): GameResult => ({
    personaId: "pirkko",
    productId: "x",
    outcome: "timeout",
    priceEur: 0,
    trueValueEur: 1,
    ratio: 0,
    score: 0,
    turnsUsed: 6,
    weaknessFound: false,
    maxInterest: 40,
    transcript: [],
    ...r,
  });

  it("laskee myyntiprosentin, keskihinnan ja jättää virhepelit pois", () => {
    const { perPersona, total } = summarize([
      result({ outcome: "sold", priceEur: 10, ratio: 10, score: 100, weaknessFound: true }),
      result({ outcome: "sold", priceEur: 30, ratio: 30, score: 200 }),
      result({}),
      result({ outcome: "hung_up" }),
      result({ outcome: "error" }),
      result({ personaId: "raimo" }),
    ]);
    expect(perPersona.map((s) => s.personaId)).toEqual(["pirkko", "raimo"]);
    expect(perPersona[0]).toMatchObject({ games: 4, errors: 1, soldPct: 50, avgSoldPrice: 20, medianRatio: 20, avgScore: 75, weaknessPct: 25 });
    expect(perPersona[0]!.outcomes).toEqual({ sold: 2, timeout: 1, hung_up: 1, error: 1 });
    expect(total.games).toBe(5);
  });

  it("mediaani parittomalle ja parilliselle määrälle", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("raportissa on rivi jokaiselle ostajalle ja yhteensä", () => {
    const md = renderMarkdown(summarize([result({ outcome: "sold", priceEur: 5, ratio: 5 })]), {
      date: "2026-12-05 10:00",
      buyerModel: "a",
      sellerModel: "b",
      gamesPerPersona: 1,
      usage: { calls: 2, inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 },
    });
    expect(md).toContain("| pirkko | 1 | 100 % |");
    expect(md).toContain("| **yhteensä**");
    expect(md).toContain("API-kutsuja 2");
  });
});

describe("runPool", () => {
  it("rajoittaa rinnakkaisuuden ja säilyttää järjestyksen", async () => {
    let running = 0;
    let peak = 0;
    const tasks = [30, 10, 20, 5].map((ms, i) => async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, ms));
      running--;
      return i;
    });
    expect(await runPool(tasks, 2)).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
  });
});

describe("myyjän hinnoittelu", () => {
  it("ohje kieltää todellisen arvon ja pantin hinnan perusteena", () => {
    expect(SELLER_SYSTEM_PROMPT).toMatch(/Älä koskaan pyydä tuotteen todellista arvoa, panttia/);
    expect(SELLER_SYSTEM_PROMPT).toMatch(/Hylkää vain, jos tarjous on tuotteen todellista arvoa pienempi/);
  });
  it("ohje hinnoittelee ostajan mukaan eikä laske, jos ostaja suostuu helposti", () => {
    expect(SELLER_SYSTEM_PROMPT).toMatch(/Ne ratkaisevat hinnan, eivät tuotteen arvo/);
    expect(SELLER_SYSTEM_PROMPT).toMatch(/hintasi on liian matala: älä laske/);
    expect(SELLER_SYSTEM_PROMPT).toMatch(/enintään noin kolmanneksen/);
  });
});

describe("myyjän repliikin pituus", () => {
  const long = "Tämä on ensimmäinen lause, joka kertoo tuotteesta paljon. Toinen lause jatkaa samaa ajatusta vielä pidemmälle ja pidemmälle. Kolmas lause on jo liikaa, koska raja tulee vastaan tässä kohdassa.";
  it("lyhentää viimeiseen kokonaiseen lauseeseen rajan sisällä", () => {
    const short = shortenSpeech(long);
    expect(short.length).toBeLessThanOrEqual(SELLER_MAX_CHARS);
    expect(short).toBe("Tämä on ensimmäinen lause, joka kertoo tuotteesta paljon. Toinen lause jatkaa samaa ajatusta vielä pidemmälle ja pidemmälle.");
  });
  it("katkaisee sanan rajalta, jos lausetta ei mahdu, ja jättää lyhyen puheen ennalleen", () => {
    const words = "sana ".repeat(60).trim();
    const short = shortenSpeech(words);
    expect(short.length).toBeLessThanOrEqual(SELLER_MAX_CHARS);
    expect(short).toMatch(/sana\.$/);
    expect(shortenSpeech("  Moi!  ")).toBe("Moi!");
  });
  it("siirron korjaus lyhentää puheen ja simulaattori kirjaa alkuperäisen pituuden", async () => {
    expect(correctSellerTurn({ toiminto: "puhu", puhe: long }, { status: "active", currentOffer: null }).puhe.length).toBeLessThanOrEqual(SELLER_MAX_CHARS);
    const r = await simulateGame(persona, product, scriptedBuyer([decision()]), scriptedSeller([{ toiminto: "puhu", puhe: long }]));
    expect(r.steps![0]!.seller.shortenedFrom).toBe(long.length);
    expect(r.steps![0]!.seller.text.length).toBeLessThanOrEqual(SELLER_MAX_CHARS);
  });
});

describe("säädöt (tune-buyer-balance)", () => {
  it("myyjä näkee kärsivällisyyden kuten pelaaja tilakortista", () => {
    expect(sellerView(createGame(personas[0]!, products[0]!, "sim"))).toContain(`kärsivällisyyttä jäljellä: ${personas[0]!.patienceTurns}/${personas[0]!.patienceTurns} vuoroa`);
  });
});
