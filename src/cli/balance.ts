/**
 * Tasapainosimulaatio: tekoälymyyjä pelaa pelejä oikeaa Claude-ostajaa vastaan ilman Discordia.
 *   npm run balance -- --pelit 5                    näyttää suunnitelman (ei API-kutsuja)
 *   npm run balance -- --pelit 5 --aja              pelaa 5 peliä jokaiselle ostajalle
 *   npm run balance -- --ostajat pirkko,raimo --myyja-malli claude-haiku-5-5 --rinnakkain 4 --aja
 *   npm run balance -- --pelit 10 --siemen 7 --aja  eri tuotteet (oletussiemen 1 = sama tuotejärjestys joka ajossa)
 *   npm run balance -- --tuotteet kivi,salasana --pelit 4 --aja   vain nämä tuotteet, kierrätettynä
 *   npm run balance -- --pelit 4 --myyntipuu --aja   myyntipuu päättää hyväksynnän ja hinnan katon, vapaa myyjä puhuu (content/myyntipuut/)
 *   npm run balance -- --raportti reports/balance-2026-12-05-05-39.json   rakentaa tarkastettavan raportin vanhasta ajosta (ei API-kutsuja)
 * Raportti tallennetaan kansioon reports/balance-<aika>/ (ks. src/sim/report.ts ja docs/SIMULATION.md).
 * Ajo maksaa API-krediittejä.
 */
import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { createClaudeBuyerFactory, CLIENT_OPTIONS } from "../ai/buyer.js";
import { buildSystemPrompt } from "../ai/prompts.js";
import { PlaybookSeller } from "../ai/playbook-seller.js";
import { ClaudeSeller, SELLER_REQUEST, SELLER_SYSTEM_PROMPT, type Seller } from "../ai/seller.js";
import { loadBuyerTunings, loadPlaybook, type Playbook } from "../content/playbook.js";
import { loadAiConfig } from "../config.js";
import { getPersona, personas } from "../content/personas.js";
import { getProduct, products } from "../content/products.js";
import type { Persona } from "../content/personas.js";
import { meteredClient, productRotation, renderMarkdown, runPool, simulateGame, summarize, type Usage } from "../sim/balance.js";
import { buildReportFiles, type NameLookup, type ReportData, type ReportPrompts } from "../sim/report.js";

const names: NameLookup = {
  persona: (id) => getPersona(id)?.name ?? id,
  product: (id) => getProduct(id)?.name ?? id,
};

/** Ohjeet sellaisina kuin ne ovat koodissa nyt: kunkin ostajan prompti kierron ensimmäisellä tuotteella. */
function currentPrompts(sellerModel: string, buyers: Persona[]): ReportPrompts {
  const example = productRotation(products, 1)[0]!;
  return {
    seller: SELLER_SYSTEM_PROMPT,
    sellerRequest: { model: sellerModel, ...SELLER_REQUEST },
    buyers: buyers.map((p) => ({ personaId: p.id, productId: example.id, prompt: buildSystemPrompt(p, example) })),
  };
}

function writeReport(dir: string, data: ReportData): void {
  const files = buildReportFiles(data, names, currentPrompts(data.sellerModel, personas.filter((p) => data.results.some((r) => r.personaId === p.id))));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  console.log(`📁 Raportti: ${dir}/README.md (${Object.keys(files).length} tiedostoa)`);
}

// Vanhan ajon raportti uudelleen: ei API-kutsuja.
const rerender = option("raportti");
if (rerender) {
  const data = JSON.parse(readFileSync(rerender, "utf8")) as ReportData;
  const dir = basename(rerender) === "tulokset.json" ? dirname(rerender) : rerender.replace(/\.json$/, "");
  writeReport(dir, data);
  process.exit(0);
}

function option(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const aiConfig = loadAiConfig();
const games = Number(option("pelit") ?? 5);
const concurrency = Number(option("rinnakkain") ?? 3);
const sellerModel = option("myyja-malli") ?? aiConfig.ANTHROPIC_MODEL;
const run = process.argv.includes("--aja");
const usePlaybook = process.argv.includes("--myyntipuu");
const seed = Number(option("siemen") ?? 1);
const productIds = option("tuotteet")?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const unknownProducts = productIds?.filter((id) => !getProduct(id)) ?? [];
if (!Number.isInteger(seed) || seed < 0 || unknownProducts.length) {
  console.error(
    unknownProducts.length
      ? `Tuntematon tuote: ${unknownProducts.join(", ")}. Vaihtoehdot: ${products.map((p) => p.id).join(", ")}`
      : "--siemen pitää olla ei-negatiivinen kokonaisluku.",
  );
  process.exit(1);
}

const ids = option("ostajat")?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const unknown = ids?.filter((id) => !getPersona(id)) ?? [];
if (!Number.isInteger(games) || games < 1 || !Number.isInteger(concurrency) || concurrency < 1 || unknown.length) {
  console.error(
    unknown.length
      ? `Tuntematon ostaja: ${unknown.join(", ")}. Vaihtoehdot: ${personas.map((p) => p.id).join(", ")}`
      : "--pelit ja --rinnakkain pitää olla positiivisia kokonaislukuja.",
  );
  process.exit(1);
}
const selected = ids ? ids.map((id) => getPersona(id)!) : personas;
const rotation = productRotation(productIds ? productIds.map((id) => getProduct(id)!) : products, games, seed);

// Jokainen myyjän repliikki = myyjän ja ostajan kutsu. Lisäksi viimeinen päätös.
const maxCalls = selected.reduce((sum, p) => sum + games * (p.patienceTurns * 2 + 2), 0);
console.log(`🧮 Tasapainosimulaatio: ${selected.length} ostajaa × ${games} peliä = ${selected.length * games} peliä`);
console.log(`   Ostajat: ${selected.map((p) => p.id).join(", ")}`);
console.log(`   Ostajan malli: ${aiConfig.ANTHROPIC_MODEL} (effort ${aiConfig.ANTHROPIC_EFFORT}) · myyjän malli: ${sellerModel}`);
console.log(`   Tuotteet (siemen ${seed}${productIds ? `, rajattu ${productIds.length} tuotteeseen` : ""}): ${rotation.map((p) => p.id).join(", ")}`);
// Myyntipuut luetaan ja tarkistetaan ennen API-kutsuja, jotta virheellinen tiedosto ei maksa mitään.
const playbooks = new Map<string, Playbook>();
if (usePlaybook) {
  for (const p of rotation) {
    const pb = loadPlaybook(p.id);
    if (pb) playbooks.set(p.id, pb);
  }
  const missing = [...new Set(rotation.map((p) => p.id))].filter((id) => !playbooks.has(id));
  console.log(`   Myyjä: myyntipuu (content/myyntipuut/)${missing.length ? `, ei puuta: ${missing.join(", ")} (vapaa myyjä)` : ""}`);
}
console.log(`   API-kutsuja enintään ${maxCalls}, ${concurrency} peliä rinnakkain.`);
if (!run) {
  console.log("\nTämä oli kuiva ajo: API:a ei kutsuttu. Lisää --aja, niin pelit pelataan (maksaa API-krediittejä).");
  process.exit(0);
}

const usage: Usage = { calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
const client = meteredClient(new Anthropic(CLIENT_OPTIONS), usage);
const buyerFactory = createClaudeBuyerFactory(aiConfig, client);
const freeSeller = new ClaudeSeller(client, sellerModel);
const seller: Seller = usePlaybook ? new PlaybookSeller(client, sellerModel, playbooks, loadBuyerTunings(), freeSeller) : freeSeller;

let done = 0;
const total = selected.length * games;
const tasks = selected.flatMap((persona) =>
  rotation.map((product) => async () => {
    const result = await simulateGame(persona, product, buyerFactory(persona, product), seller);
    done++;
    console.log(`   [${done}/${total}] ${persona.id} / ${product.id}: ${result.outcome}${result.outcome === "sold" ? ` ${result.priceEur} €` : ""}`);
    if (result.error) console.warn(`      virhe: ${result.error}`);
    return result;
  }),
);

const started = Date.now();
const results = await runPool(tasks, concurrency);
const summary = summarize(results);
const date = new Date().toISOString().replace(/:\d\d\.\d+Z$/, "").replace("T", " ");
const data: ReportData = {
  date,
  buyerModel: aiConfig.ANTHROPIC_MODEL,
  sellerModel,
  gamesPerPersona: games,
  seed,
  products: rotation.map((p) => p.id),
  ...(usePlaybook ? { sellerMode: "myyntipuu" as const } : {}),
  summary,
  usage,
  results,
  prompts: currentPrompts(sellerModel, selected),
};
const dir = `reports/balance-${date.replace(/[ :]/g, "-")}`;
writeReport(dir, data);

console.log(`
${renderMarkdown(summary, { date, buyerModel: data.buyerModel, sellerModel, gamesPerPersona: games, usage })}`);
console.log(`⏱️  ${Math.round((Date.now() - started) / 1000)} s`);
