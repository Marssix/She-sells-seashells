/**
 * Tasapainosimulaatio: tekoälymyyjä pelaa pelejä oikeaa Claude-ostajaa vastaan ilman Discordia.
 *   npm run balance -- --pelit 5                    näyttää suunnitelman (ei API-kutsuja)
 *   npm run balance -- --pelit 5 --aja              pelaa 5 peliä jokaiselle ostajalle
 *   npm run balance -- --ostajat pirkko,raimo --myyja-malli claude-haiku-5-5 --rinnakkain 4 --aja
 * Raportti tallennetaan kansioon reports/ (Markdown ja JSON, jossa myös keskustelut).
 * Ajo maksaa API-krediittejä.
 */
import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, writeFileSync } from "node:fs";
import { createClaudeBuyerFactory, CLIENT_OPTIONS } from "../ai/buyer.js";
import { ClaudeSeller } from "../ai/seller.js";
import { loadAiConfig } from "../config.js";
import { getPersona, personas } from "../content/personas.js";
import { products } from "../content/products.js";
import { meteredClient, productRotation, renderMarkdown, runPool, simulateGame, summarize, type Usage } from "../sim/balance.js";

function option(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const aiConfig = loadAiConfig();
const games = Number(option("pelit") ?? 5);
const concurrency = Number(option("rinnakkain") ?? 3);
const sellerModel = option("myyja-malli") ?? aiConfig.ANTHROPIC_MODEL;
const run = process.argv.includes("--aja");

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
const rotation = productRotation(products, games);

// Jokainen myyjän repliikki = myyjän ja ostajan kutsu. Lisäksi viimeinen päätös.
const maxCalls = selected.reduce((sum, p) => sum + games * (p.patienceTurns * 2 + 2), 0);
console.log(`🧮 Tasapainosimulaatio: ${selected.length} ostajaa × ${games} peliä = ${selected.length * games} peliä`);
console.log(`   Ostajat: ${selected.map((p) => p.id).join(", ")}`);
console.log(`   Ostajan malli: ${aiConfig.ANTHROPIC_MODEL} (effort ${aiConfig.ANTHROPIC_EFFORT}) · myyjän malli: ${sellerModel}`);
console.log(`   Tuotteet: ${rotation.map((p) => p.id).join(", ")}`);
console.log(`   API-kutsuja enintään ${maxCalls}, ${concurrency} peliä rinnakkain.`);
if (!run) {
  console.log("\nTämä oli kuiva ajo: API:a ei kutsuttu. Lisää --aja, niin pelit pelataan (maksaa API-krediittejä).");
  process.exit(0);
}

const usage: Usage = { calls: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
const client = meteredClient(new Anthropic(CLIENT_OPTIONS), usage);
const buyerFactory = createClaudeBuyerFactory(aiConfig, client);
const seller = new ClaudeSeller(client, sellerModel);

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
const markdown = renderMarkdown(summary, { date, buyerModel: aiConfig.ANTHROPIC_MODEL, sellerModel, gamesPerPersona: games, usage });

mkdirSync("reports", { recursive: true });
const file = `reports/balance-${date.replace(/[ :]/g, "-")}`;
writeFileSync(`${file}.md`, markdown);
writeFileSync(`${file}.json`, JSON.stringify({ date, buyerModel: aiConfig.ANTHROPIC_MODEL, sellerModel, summary, usage, results }, null, 2));

console.log(`\n${markdown}`);
console.log(`⏱️  ${Math.round((Date.now() - started) / 1000)} s · raportti: ${file}.md ja .json`);
