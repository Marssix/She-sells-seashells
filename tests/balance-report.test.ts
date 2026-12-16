/** Tarkastettava raportti: vuorokohtainen kirjaus ja raportin tiedostot (openspec/changes/add-balance-simulator). */
import { describe, expect, it } from "vitest";
import type { Seller, SellerTurn } from "../src/ai/seller.js";
import { personas, type Persona } from "../src/content/personas.js";
import { products, type Product } from "../src/content/products.js";
import type { Buyer } from "../src/game/session.js";
import type { BuyerDecision } from "../src/game/types.js";
import { simulateGame, summarize, type GameResult } from "../src/sim/balance.js";
import { gameChart, summaryChart } from "../src/sim/chart.js";
import { buildReportFiles, gameIds, renderGame, renderSellerLines, type NameLookup, type ReportData, type ReportPrompts } from "../src/sim/report.js";

const persona: Persona = { ...personas[0]!, id: "testi", name: "Testi", budgetEur: 200, patienceTurns: 3, startInterest: 50, startSuspicion: 10 };
const product: Product = { ...products[0]!, id: "tuote", name: "Tuote", trueValueEur: 2, absurdity: 1 };
const names: NameLookup = { persona: (id) => (id === "testi" ? "Testi" : id), product: (id) => (id === "tuote" ? "Tuote" : id) };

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

const buyer = (script: BuyerDecision[]): Buyer => ({ respond: async () => script.shift() ?? decision() });
const seller = (script: SellerTurn[]): Seller => ({ nextTurn: async () => script.shift() ?? { toiminto: "hyväksy", puhe: "" } });

/** Peli: tavallinen vuoro, liian suuri ehdotus ja tarjous, myyjä yrittää hylätä liian aikaisin, sitten hyväksyy. */
async function playedGame(): Promise<GameResult> {
  return simulateGame(
    persona,
    product,
    buyer([
      decision({ reply: "Kerro lisää.", emotion: "interested", interest_delta: 4 }),
      decision({ reply: "Ostan.", interest_delta: 50, weakness_triggered: true, action: "offer", price_eur: 30 }),
    ]),
    seller([
      { toiminto: "puhu", puhe: "Hei\tsinä, katso tätä!" },
      { toiminto: "puhu", puhe: "Se on ainutlaatuinen." },
      { toiminto: "hylkää", puhe: "" },
      { toiminto: "hyväksy", puhe: "" },
    ]),
  );
}

describe("vuorokohtainen kirjaus", () => {
  it("jokainen myyjän siirto kirjataan Clauden ehdotuksen, tapahtumien ja tilan kanssa", async () => {
    const r = await playedGame();
    expect(r.start).toMatchObject({ interest: 50, suspicion: 10, turnsLeft: 3, currentOffer: null });
    expect(r.steps!.map((s) => s.seller.action)).toEqual(["puhu", "puhu", "puhu", "hyväksy"]);
    const [first, second, corrected, accept] = r.steps!;
    expect(first!.buyer?.reply).toBe("Kerro lisää.");
    expect(first!.after.interest).toBe(56); // +4 × 1,5
    // Claude ehdotti +50, moottori rajasi.
    expect(second!.buyer?.interest_delta).toBe(50);
    expect(second!.after.interest - first!.after.interest).toBeLessThan(50);
    expect(second!.events.map((e) => e.type)).toContain("weakness_found");
    expect(corrected!.seller).toMatchObject({ action: "puhu", correctedFrom: "hylkää", text: "Mietitään vielä." });
    expect(accept!.buyer).toBeUndefined();
    expect(accept!.after.status).toBe("ended");
    expect(r.outcome).toBe("sold");
  });

  it("virhe kirjataan siihen siirtoon, jossa se tapahtui", async () => {
    const failing: Buyer = { respond: async () => Promise.reject(new Error("verkko")) };
    const r = await simulateGame(persona, product, failing, seller([{ toiminto: "puhu", puhe: "Moi" }]));
    expect(r.steps).toHaveLength(1);
    expect(r.steps![0]).toMatchObject({ error: "verkko", after: { turnsLeft: 3 } });
  });
});

describe("raportti", () => {
  const prompts: ReportPrompts = {
    seller: "MYYJÄN OHJE",
    sellerRequest: { model: "m", maxTokens: 1, effort: "low" },
    buyers: [{ personaId: "testi", productId: "tuote", prompt: "OSTAJAN OHJE" }],
  };
  const data = (results: GameResult[], withPrompts = true): ReportData => ({
    date: "2026-12-13 10:00",
    buyerModel: "b",
    sellerModel: "s",
    gamesPerPersona: 1,
    summary: summarize(results),
    usage: { calls: 1, inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 },
    results,
    ...(withPrompts ? { prompts } : {}),
  });

  it("pelin kaavio piirtää mittarit, moottorin rajat, tapahtumat ja myyntihinnan", async () => {
    const svg = gameChart(await playedGame())!;
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 720 \d+"/);
    expect(svg).toContain("40: ostaa voi");
    expect(svg).toContain("70: lähteä voi");
    expect(svg).toContain("todellinen arvo 2 €");
    expect(svg).toContain("30 €"); // myyntihinta
    expect(svg.match(/<polyline /g)!.length).toBeGreaterThanOrEqual(3); // kiinnostus, epäluulo, enimmäishinta
    expect(svg).toContain(`fill="#EF9F27"`); // heikkouden tähti
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("yhteenvetokaavio piirtää yhden paneelin per ostaja ja ohittaa pelit ilman kirjausta", async () => {
    const g = await playedGame();
    const svg = summaryChart([g, { ...g, personaId: "toinen" }, { ...g, personaId: "vanha", steps: undefined }], names.persona)!;
    expect(svg).toContain(">Testi<");
    expect(svg).toContain(">toinen<");
    expect(svg).not.toContain(">vanha<");
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(summaryChart([{ ...g, steps: undefined }], names.persona)).toBeNull();
  });

  it("pelien tunnisteet numeroidaan ostajittain", () => {
    const r = (personaId: string) => ({ personaId, productId: "tuote" }) as GameResult;
    expect(gameIds([r("a"), r("b"), r("a")])).toEqual(["a-01-tuote", "b-01-tuote", "a-02-tuote"]);
  });

  it("pelikertomus näyttää vuorot, moottorin rajauksen ja korjatun siirron", async () => {
    const md = renderGame("testi-01-tuote", await playedGame(), names);
    expect(md).toContain("### Siirto 4");
    expect(md).toContain("**Myyjä:** Se on ainutlaatuinen.");
    expect(md).toContain("**Testi** *(kiinnostunut)*: Kerro lisää.");
    expect(md).toContain("kiinnostus 50 → 56 (+6) (Claude ehdotti +4)");
    expect(md).toContain("(Claude ehdotti +50)");
    expect(md).toContain("⭐ heikkous löytyi");
    expect(md).toContain('korjattu: myyjä halusi siirron "hylkää"');
    expect(md).toContain("**Myyjä hyväksyy tarjouksen 30 €.**");
    expect(md).toContain("| Lopputulos | myyty 30 €");
  });

  it("myyjän repliikit ovat TSV:nä, rivi per siirto, ilman sarkaimia tekstissä", async () => {
    const tsv = renderSellerLines([await playedGame()], ["testi-01-tuote"], names);
    const rows = tsv.replace(/^\uFEFF/, "").trimEnd().split("\n").map((l) => l.split("\t"));
    const header = rows[0]!;
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.length === header.length)).toBe(true);
    expect(rows[1]![header.indexOf("myyjän repliikki")]).toBe("Hei sinä, katso tätä!");
    expect(rows[1]![header.indexOf("kiinnostus muutos")]).toBe("6");
    expect(rows[3]![header.indexOf("korjattu")]).toBe("hylkää");
  });

  it("raporttikansiossa on hakemisto, käsikirjoitus, repliikit, data ja pelit", async () => {
    const files = buildReportFiles(data([await playedGame()]), names, prompts);
    expect(Object.keys(files).sort()).toEqual([
      "README.md",
      "kasikirjoitus.md",
      "kiinnostus.svg",
      "myyjan-repliikit.tsv",
      "pelit/testi-01-tuote.md",
      "pelit/testi-01-tuote.svg",
      "tulokset.json",
    ]);
    expect(files["README.md"]).toContain("[testi-01-tuote](pelit/testi-01-tuote.md)");
    expect(files["README.md"]).toContain("![Kiinnostus siirroittain ostajittain](kiinnostus.svg)");
    expect(files["pelit/testi-01-tuote.md"]).toContain("](testi-01-tuote.svg)");
    expect(files["kasikirjoitus.md"]).toContain("MYYJÄN OHJE");
    expect(files["kasikirjoitus.md"]).toContain("OSTAJAN OHJE");
    expect(JSON.parse(files["tulokset.json"]!).results[0].steps).toHaveLength(4);
  });

  it("vanhasta raportista ilman vuorokirjausta ja ohjeita tulee keskustelu ja varoitus", () => {
    const old: GameResult = {
      personaId: "testi",
      productId: "tuote",
      outcome: "timeout",
      priceEur: 0,
      trueValueEur: 2,
      ratio: 0,
      score: 0,
      turnsUsed: 1,
      weaknessFound: false,
      maxInterest: 50,
      transcript: [
        { speaker: "buyer", text: "Päivää." },
        { speaker: "seller", text: "Osta." },
      ],
    };
    const files = buildReportFiles(data([old], false), names, prompts);
    expect(files["pelit/testi-01-tuote.md"]).toContain("**Myyjä:** Osta.");
    // Ilman siirtokirjausta ei kaavioita eikä linkkejä niihin.
    expect(Object.keys(files).filter((f) => f.endsWith(".svg"))).toEqual([]);
    expect(files["pelit/testi-01-tuote.md"]).not.toContain(".svg");
    expect(files["README.md"]).not.toContain("kiinnostus.svg");
    expect(files["kasikirjoitus.md"]).toContain("ohjeet sellaisina kuin ne ovat koodissa **nyt**");
    expect(files["myyjan-repliikit.tsv"]).toContain("Osta.");
  });
});
