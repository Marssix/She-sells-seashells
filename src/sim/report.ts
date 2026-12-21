/**
 * Tasapainosimulaation tarkastettava raportti. Puhdas funktio: palauttaa tiedostot polku → sisältö,
 * ja CLI kirjoittaa ne kansioon reports/balance-<aika>/.
 *
 *   README.md             yhteenveto ostajittain ja pelien hakemisto linkkeineen
 *   pelit/<peli>.md       yksi peli vuoro vuorolta: myyjän siirto, ostajan vastaus, Clauden ehdotus ja mitä moottori teki
 *   myyjan-repliikit.tsv  jokainen myyjän repliikki ja sen vaikutus omalla rivillään (grep, Excel)
 *   kasikirjoitus.md      myyjän järjestelmäprompti, pyynnön asetukset, siirtojen korjaus ja ostajien järjestelmäpromptit
 *   tulokset.json         kaikki data koneluettavana; tästä raportin voi rakentaa uudelleen (--raportti)
 *   kiinnostus.svg        kiinnostuskäyrät ostajittain; pelit/<peli>.svg yhden pelin kehitys (src/sim/chart.ts)
 */
import type { BuyerAction, Emotion, GameEvent } from "../game/types.js";
import { SELLER_MAX_CHARS } from "../ai/seller.js";
import { gameChart, summaryChart } from "./chart.js";
import { renderMarkdown, type GameResult, type ResultOutcome, type SimStep, type Snapshot, type Summary, type Usage } from "./balance.js";

export interface ReportPrompts {
  seller: string;
  sellerRequest: { model: string; maxTokens: number; effort: string };
  /** Ostajan järjestelmäprompti ostajittain (esimerkkituotteella). Sisältää salaisen heikkouden. */
  buyers: { personaId: string; productId: string; prompt: string }[];
}

export interface ReportData {
  date: string;
  buyerModel: string;
  sellerModel: string;
  gamesPerPersona?: number;
  /** Tuotekierron siemen ja tuotteet järjestyksessä. Puuttuvat raporteista ennen valintaa --siemen. */
  seed?: number;
  products?: string[];
  /** "myyntipuu", jos myyjä seurasi tuotteiden myyntipuita (--myyntipuu). */
  sellerMode?: "myyntipuu";
  summary: { perPersona: Summary[]; total: Summary };
  usage: Usage;
  results: GameResult[];
  /** Ajon aikaiset ohjeet. Puuttuvat raporteista, jotka on tehty ennen tätä versiota. */
  prompts?: ReportPrompts;
}

export interface NameLookup {
  persona: (id: string) => string;
  product: (id: string) => string;
}

const OUTCOME: Record<ResultOutcome, string> = {
  sold: "myyty",
  hung_up: "puhelu suljettu",
  walked_away: "ostaja lähti",
  timeout: "kärsivällisyys loppui",
  gave_up: "luovutettu",
  error: "virhe",
};

const EMOTION: Record<Emotion, string> = {
  neutral: "neutraali",
  interested: "kiinnostunut",
  excited: "innostunut",
  suspicious: "epäluuloinen",
  annoyed: "ärsyyntynyt",
  amused: "huvittunut",
  touched: "liikuttunut",
  confused: "hämmentynyt",
};

const ACTION: Record<BuyerAction, string> = {
  continue: "jatkaa",
  offer: "tarjoaa",
  accept: "hyväksyy hinnan",
  leave: "haluaa lähteä",
};

const eur = (v: number) => `${v.toLocaleString("fi-FI", { maximumFractionDigits: 2 })} €`;
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "±0");

/** Pelin tunniste: ostaja, järjestysnumero ostajan peleissä ja tuote, esim. "pirkko-03-ikea-ohje". */
export function gameIds(results: GameResult[]): string[] {
  const counts = new Map<string, number>();
  return results.map((r) => {
    const n = (counts.get(r.personaId) ?? 0) + 1;
    counts.set(r.personaId, n);
    return `${r.personaId}-${String(n).padStart(2, "0")}-${r.productId}`;
  });
}

function describeEvent(e: GameEvent): string {
  switch (e.type) {
    case "weakness_found":
      return "⭐ heikkous löytyi";
    case "offer":
      return `💶 tarjous ${eur(e.priceEur)}`;
    case "offer_capped":
      return `✂️ moottori rajasi tarjouksen ${eur(e.requestedEur)} → ${eur(e.priceEur)}`;
    case "action_blocked":
      return `🚫 moottori esti toiminnon "${ACTION[e.action]}": ${e.reason}`;
    case "final_offer":
      return `⏳ viimeinen tarjous ${eur(e.priceEur)}`;
    case "ended":
      return `🏁 peli päättyi: ${OUTCOME[e.outcome.type]}${e.outcome.type === "sold" ? ` ${eur(e.outcome.priceEur)}` : ""}`;
  }
}

/** Mittarin muutos ja Clauden ehdotus, jos moottori toteutti eri luvun. */
function meter(label: string, before: number, after: number, proposed?: number): string {
  const actual = after - before;
  const note = proposed !== undefined && proposed !== actual ? ` (Claude ehdotti ${signed(proposed)})` : "";
  return `${label} ${before} → ${after} (${signed(actual)})${note}`;
}

function stepLines(step: SimStep, n: number, before: Snapshot, buyerName: string): string[] {
  const out: string[] = [`### Siirto ${n}`, ""];
  const corrected =
    (step.seller.correctedFrom ? ` *(korjattu: myyjä halusi siirron "${step.seller.correctedFrom}")*` : "") +
    (step.seller.shortenedFrom ? ` *(lyhennetty ${step.seller.shortenedFrom} → ${step.seller.text.length} merkkiin)*` : "") +
    (step.seller.rule ? ` *(myyntipuu: ${step.seller.rule})*` : "");
  if (step.seller.action === "hyväksy") out.push(`**Myyjä hyväksyy tarjouksen ${before.currentOffer === null ? "" : eur(before.currentOffer)}.**${corrected}`);
  else if (step.seller.action === "hylkää") out.push(`**Myyjä hylkää viimeisen tarjouksen.**${corrected}`);
  else out.push(`**Myyjä:** ${step.seller.text}${corrected}`);
  out.push("");

  const b = step.buyer;
  if (b) {
    out.push(`**${buyerName}** *(${EMOTION[b.emotion] ?? b.emotion})*: ${b.reply}`, "");
    const ask = [
      `toiminto: ${ACTION[b.action] ?? b.action}${b.price_eur !== null ? ` ${eur(b.price_eur)}` : ""}`,
      b.seller_asked_price_eur !== null ? `myyjän pyytämä hinta ${eur(b.seller_asked_price_eur)}` : null,
      b.weakness_triggered ? "heikkoon kohtaan osui" : null,
    ].filter(Boolean);
    out.push(`> Claude: ${ask.join(" · ")}`);
  }
  const a = step.after;
  out.push(
    `> ${meter("kiinnostus", before.interest, a.interest, b?.interest_delta)} · ${meter("epäluulo", before.suspicion, a.suspicion, b?.suspicion_delta)}`,
    `> enimmäishinta ${eur(a.maxPriceEur)} · voimassa oleva tarjous ${a.currentOffer === null ? "–" : eur(a.currentOffer)} · ostajan vuoro ${step.turn}, jäljellä ${a.turnsLeft}`,
  );
  for (const e of step.events) out.push(`> ${describeEvent(e)}`);
  if (step.error) out.push(`> ❌ virhe: ${step.error}`);
  out.push("");
  return out;
}

export function renderGame(id: string, r: GameResult, names: NameLookup): string {
  const buyer = names.persona(r.personaId);
  const weaknessTurn = r.steps?.find((s) => s.events.some((e) => e.type === "weakness_found"))?.turn;
  const result =
    r.outcome === "sold" ? `${OUTCOME.sold} ${eur(r.priceEur)} (${r.ratio.toLocaleString("fi-FI", { maximumFractionDigits: 1 })}× arvo)` : OUTCOME[r.outcome];
  const out = [
    `# ${id}`,
    "",
    `[← Yhteenveto](../README.md) · [Käsikirjoitus](../kasikirjoitus.md)`,
    "",
    "| | |",
    "|---|---|",
    `| Ostaja | ${buyer} (\`${r.personaId}\`) |`,
    `| Tuote | ${names.product(r.productId)} (\`${r.productId}\`), arvo ${eur(r.trueValueEur)} |`,
    `| Lopputulos | ${result} |`,
    `| Pisteet | ${r.score} |`,
    `| Vuoroja käytetty | ${r.turnsUsed} |`,
    `| Heikkous | ${r.weaknessFound ? `löytyi${weaknessTurn ? ` vuorolla ${weaknessTurn}` : ""}` : "ei löytynyt"} |`,
    `| Suurin kiinnostus | ${r.maxInterest} |`,
    ...(r.start ? [`| Alkutila | kiinnostus ${r.start.interest} · epäluulo ${r.start.suspicion} · enimmäishinta ${eur(r.start.maxPriceEur)} · kärsivällisyys ${r.start.turnsLeft} vuoroa |`] : []),
    ...(r.error ? [`| Virhe | ${r.error} |`] : []),
    "",
  ];
  if (r.start && r.steps?.length)
    out.push(
      "## Kehitys",
      "",
      `![Kiinnostus, epäluulo, tapahtumat ja hinnat siirroittain](${id}.svg)`,
      "",
      "*Ylempi kaavio: mittarit ja moottorin rajat. Keskellä: tapahtumat. Alempi: ostajan enimmäishinta, voimassa oleva tarjous ja myyjän pyytämät hinnat.*",
      "",
    );
  out.push("## Keskustelu", "");

  if (!r.steps) {
    out.push("*Tämä raportti on tehty ennen vuorokohtaista kirjausta, joten mukana on vain keskustelu.*", "");
    for (const l of r.transcript) out.push(`**${l.speaker === "seller" ? "Myyjä" : buyer}:** ${l.text}`, "");
    return out.join("\n");
  }

  // Ostajan avausrepliikki ennen ensimmäistä myyjän siirtoa.
  const opening = r.transcript.find((l) => l.speaker === "buyer");
  if (opening) out.push(`**${buyer}:** ${opening.text}`, "");
  let before = r.start!;
  for (const [i, step] of r.steps.entries()) {
    out.push(...stepLines(step, i + 1, before, buyer));
    before = step.after;
  }
  return out.join("\n");
}

const tsvCell = (v: string | number | boolean | null | undefined) => (v === null || v === undefined ? "" : String(v).replace(/[\t\r\n]+/g, " "));

/** Jokainen myyjän repliikki ja sen vaikutus omalla rivillään. */
export function renderSellerLines(results: GameResult[], ids: string[], names: NameLookup): string {
  const header = [
    "peli",
    "ostaja",
    "tuote",
    "siirto",
    "ostajan vuoro",
    "myyjän toiminto",
    "korjattu",
    "myyjän repliikki",
    "ostajan vastaus",
    "tunne",
    "kiinnostus ehdotus",
    "kiinnostus muutos",
    "kiinnostus jälkeen",
    "epäluulo ehdotus",
    "epäluulo muutos",
    "epäluulo jälkeen",
    "heikkous",
    "ostajan toiminto",
    "ostajan hinta",
    "myyjän pyytämä hinta",
    "tapahtumat",
    "lopputulos",
  ];
  const rows: string[][] = [];
  results.forEach((r, i) => {
    const common = [ids[i]!, names.persona(r.personaId), names.product(r.productId)];
    if (!r.steps) {
      let turn = 0;
      for (const l of r.transcript) if (l.speaker === "seller") rows.push([...common, String(++turn), String(turn), "puhu", "", tsvCell(l.text), ...Array(13).fill(""), OUTCOME[r.outcome]]);
      return;
    }
    let before = r.start!;
    for (const [i, s] of r.steps.entries()) {
      const b = s.buyer;
      rows.push(
        [
          ...common,
          i + 1,
          s.turn,
          s.seller.action,
          s.seller.correctedFrom ?? "",
          s.seller.text,
          b?.reply,
          b ? EMOTION[b.emotion] : "",
          b?.interest_delta,
          s.after.interest - before.interest,
          s.after.interest,
          b?.suspicion_delta,
          s.after.suspicion - before.suspicion,
          s.after.suspicion,
          s.events.some((e) => e.type === "weakness_found") ? "löytyi" : b?.weakness_triggered ? "osui" : "",
          b ? ACTION[b.action] : "",
          b?.price_eur,
          b?.seller_asked_price_eur,
          s.events.map(describeEvent).join(" | "),
          OUTCOME[r.outcome],
        ].map(tsvCell),
      );
      before = s.after;
    }
  });
  // BOM, jotta Excel tunnistaa UTF-8:n.
  return `\uFEFF${[header, ...rows].map((r) => r.join("\t")).join("\n")}\n`;
}

const CORRECTIONS = [
  "Peli korjaa myyjän siirron ennen kuin se toteutetaan (`correctSellerTurn`, `src/ai/seller.ts`). Korjatut siirrot on merkitty pelikertomuksiin ja sarakkeeseen `korjattu`.",
  "",
  "| Tilanne | Myyjän siirto | Toteutuu |",
  "|---|---|---|",
  "| Viimeinen tarjous voimassa | puhu tai hyväksy | hyväksy |",
  "| Viimeinen tarjous voimassa | hylkää | hylkää |",
  "| Peli käynnissä | hylkää | puhu (tyhjä puhe → \"Mietitään vielä.\") |",
  "| Ei tarjousta | hyväksy | puhu (tyhjä puhe → \"Mitä tarjoat?\") |",
  "| Peli käynnissä | puhu tyhjällä tekstillä | puhu \"No mitäs tykkäät?\" |",
  `| Peli käynnissä | puhe yli ${SELLER_MAX_CHARS} merkkiä | puhe lyhennetään viimeiseen kokonaiseen lauseeseen (merkitty "lyhennetty") |`,
];

export function renderScript(data: ReportData, names: NameLookup, currentPrompts: ReportPrompts): string {
  const prompts = data.prompts ?? currentPrompts;
  const out = [
    `# Käsikirjoitus ${data.date}`,
    "",
    "[← Yhteenveto](README.md)",
    "",
  ];
  if (!data.prompts)
    out.push(
      "> ⚠️ Tämä raportti on tehty ennen kuin ohjeet tallennettiin ajon mukana. Alla ovat ohjeet sellaisina kuin ne ovat koodissa **nyt**, eivätkä ne välttämättä ole samat kuin ajossa.",
      "",
    );
  out.push(
    "## Myyjä",
    "",
    `Malli \`${prompts.sellerRequest.model}\` · effort \`${prompts.sellerRequest.effort}\` · max_tokens ${prompts.sellerRequest.maxTokens} · rakenteinen vastaus \`{ toiminto, puhe }\``,
    "",
    "### Järjestelmäprompti",
    "",
    "```text",
    prompts.seller,
    "```",
    "",
    "### Mitä myyjä näkee joka vuorolla",
    "",
    "Vuoroviesti rakennetaan funktiolla `sellerView` (`src/ai/seller.ts`): tuote, kuvaus ja todellinen arvo, ostajan nimi, ikä ja julkinen esittely, heikkousvihje, jäljellä oleva kärsivällisyys, koko keskustelu ja voimassa oleva tarjous. Myyjä ei näe ostajan salaista heikkoutta, taustaa eikä mittareita.",
    "",
    "### Siirtojen korjaus",
    "",
    ...CORRECTIONS,
    "",
    "## Ostajat",
    "",
    `Malli \`${data.buyerModel}\`. Ostaja on sama \`ClaudeBuyer\` kuin oikeassa pelissä. Järjestelmäprompti rakennetaan ostajan ja tuotteen mukaan (\`buildSystemPrompt\`, \`src/ai/prompts.ts\`), ja alla on kunkin ostajan prompti yhdellä esimerkkituotteella.`,
    "",
    "> 🔒 Promptit sisältävät ostajien salaiset heikkoudet. Kansio `reports/` ei ole gitissä.",
    "",
  );
  for (const b of prompts.buyers) out.push(`### ${names.persona(b.personaId)} · ${names.product(b.productId)}`, "", "```text", b.prompt, "```", "");
  return out.join("\n");
}

export function renderIndex(data: ReportData, ids: string[], names: NameLookup): string {
  const gamesPerPersona = data.gamesPerPersona ?? Math.max(1, Math.round(data.results.length / Math.max(1, data.summary.perPersona.length)));
  const summary = renderMarkdown(data.summary, { date: data.date, buyerModel: data.buyerModel, sellerModel: data.sellerModel, gamesPerPersona, usage: data.usage });
  const corrections = data.results.reduce((n, r) => n + (r.steps?.filter((s) => s.seller.correctedFrom).length ?? 0), 0);
  const shortened = data.results.reduce((n, r) => n + (r.steps?.filter((s) => s.seller.shortenedFrom).length ?? 0), 0);
  const blocked = data.results.reduce((n, r) => n + (r.steps?.reduce((m, s) => m + s.events.filter((e) => e.type === "action_blocked" || e.type === "offer_capped").length, 0) ?? 0), 0);
  const out = [
    summary.trimEnd(),
    "",
    ...(data.sellerMode === "myyntipuu" ? ["Myyjä käytti tuotteiden myyntipuita (`content/myyntipuut/`): puu päätti hyväksynnän ja hinnan katon ja antoi vinkit, vapaa myyjä puhui. Pelikertomuksissa näkyy kunkin siirron sääntö.", ""] : []),
    ...(data.products ? [`Tuotteet (siemen ${data.seed ?? 1}): ${data.products.map((id) => names.product(id)).join(", ")}`, ""] : []),
    "## Tiedostot",
    "",
    "- [kasikirjoitus.md](kasikirjoitus.md): myyjän ja ostajien ohjeet ja siirtojen korjaussäännöt",
    "- [myyjan-repliikit.tsv](myyjan-repliikit.tsv): jokainen myyjän repliikki ja sen vaikutus, yksi rivi per siirto",
    "- [tulokset.json](tulokset.json): kaikki data",
    "- `pelit/`: jokainen peli vuoro vuorolta",
    "",
  ];
  if (data.results.some((r) => r.steps))
    out.push(
      `Myyjän siirtoja korjattiin ${corrections} kertaa ja repliikkejä lyhennettiin ${shortened} kertaa. Moottori esti tai rajasi ostajan ehdotuksen ${blocked} kertaa.`,
      "",
      "## Keskustelujen kehitys",
      "",
      "![Kiinnostus siirroittain ostajittain](kiinnostus.svg)",
      "",
      "Pelikohtaiset kaaviot ovat pelikertomusten alussa.",
      "",
    );
  out.push("## Pelit", "");
  for (const s of data.summary.perPersona) {
    out.push(`### ${names.persona(s.personaId)}`, "", "| Peli | Tuote | Lopputulos | Hinta | Pisteet | Vuorot | Heikkous |", "|---|---|---|---|---|---|---|");
    data.results.forEach((r, i) => {
      if (r.personaId !== s.personaId) return;
      out.push(
        `| [${ids[i]}](pelit/${ids[i]}.md) | ${names.product(r.productId)} | ${OUTCOME[r.outcome]} | ${r.outcome === "sold" ? eur(r.priceEur) : "–"} | ${r.score} | ${r.turnsUsed} | ${r.weaknessFound ? "⭐" : ""} |`,
      );
    });
    out.push("");
  }
  return out.join("\n");
}

/** Kaikki raportin tiedostot: polku raporttikansion sisällä → sisältö. */
export function buildReportFiles(data: ReportData, names: NameLookup, currentPrompts: ReportPrompts): Record<string, string> {
  const ids = gameIds(data.results);
  const files: Record<string, string> = {
    "README.md": renderIndex(data, ids, names),
    "kasikirjoitus.md": renderScript(data, names, currentPrompts),
    "myyjan-repliikit.tsv": renderSellerLines(data.results, ids, names),
    "tulokset.json": `${JSON.stringify(data, null, 2)}\n`,
  };
  data.results.forEach((r, i) => {
    files[`pelit/${ids[i]}.md`] = renderGame(ids[i]!, r, names);
    const chart = gameChart(r);
    if (chart) files[`pelit/${ids[i]}.svg`] = chart;
  });
  const summary = summaryChart(data.results, names.persona);
  if (summary) files["kiinnostus.svg"] = summary;
  return files;
}
