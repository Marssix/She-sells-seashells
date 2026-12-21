/** Myyntipuut: tiedostojen tarkistus, päättely, hinnoittelu ja myyjä (Claude korvattu valeella). */
import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { budgetClass, capPrices, decide, estimateCap, lastAskedPrice, PlaybookSeller } from "../src/ai/playbook-seller.js";
import type { Seller } from "../src/ai/seller.js";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadBuyerTunings, loadPlaybook, PlaybookSchema, playbookDir, type Playbook } from "../src/content/playbook.js";
import { getPersona, personas } from "../src/content/personas.js";
import { getProduct, products } from "../src/content/products.js";
import { createGame } from "../src/game/engine.js";
import type { GameState } from "../src/game/types.js";

const tunings = loadBuyerTunings();
const kuntopyora = loadPlaybook("kuntopyora")!;

function game(personaId: string, productId: string, patch: Partial<GameState> = {}): GameState {
  return { ...createGame(getPersona(personaId)!, getProduct(productId)!, "u1"), ...patch };
}

describe("myyntipuutiedostot", () => {
  it("jokaisella tuotteella on kelvollinen myyntipuu", () => {
    for (const p of products) {
      const pb = loadPlaybook(p.id);
      expect(pb, p.id).not.toBeNull();
      expect(pb!.tuote).toBe(p.id);
    }
  });

  it("ostajasäädöt koskevat olemassa olevia ostajia ja ohitettavat säännöt ovat puissa", () => {
    const ids = new Set(personas.map((p) => p.id));
    for (const [id, t] of Object.entries(tunings)) {
      expect(ids.has(id), id).toBe(true);
      for (const name of t.ohita ?? []) expect(kuntopyora.puu.some((r) => r.nimi === name), name).toBe(true);
    }
  });

  it("tuote saa yhteisen logiikan, ja sen omat hinnoittelu ja puu korvaavat yhteisen", () => {
    const dir = mkdtempSync(join(tmpdir(), "myyntipuu-"));
    mkdirSync(join(dir, "myyntipuut"));
    copyFileSync(join(playbookDir(), "_myyntilogiikka.yaml"), join(dir, "myyntipuut", "_myyntilogiikka.yaml"));
    writeFileSync(join(dir, "myyntipuut", "a.yaml"), "tuote: a\nkulmat: { hyöty: x, rehellisyys: y }\nhinnoittelu: { alin_eur: 7 }\n");
    writeFileSync(join(dir, "myyntipuut", "b.yaml"), "tuote: b\nkulmat: { hyöty: x }\npuu:\n  - nimi: Oma\n    tee: { kulma: hyöty }\n");
    const a = loadPlaybook("a", dir)!;
    expect(a.puu.map((r) => r.nimi)).toEqual(kuntopyora.puu.map((r) => r.nimi));
    expect(a.hinnoittelu).toEqual({ ...kuntopyora.hinnoittelu, alin_eur: 7 });
    expect(loadPlaybook("b", dir)!.puu.map((r) => r.nimi)).toEqual(["Oma"]);
  });

  it("tuntematon kulma ja ehdollinen viimeinen sääntö hylätään", () => {
    const bad = { ...kuntopyora, puu: [{ nimi: "x", kun: { tarjous: true }, tee: { kulma: "eiole" } }] };
    const issues = PlaybookSchema.safeParse(bad).error!.issues.map((i) => i.message).join(" ");
    expect(issues).toMatch(/kulmaa "eiole"/);
    expect(issues).toMatch(/viimeisellä säännöllä/);
  });
});

describe("hinnan arvio", () => {
  it("budjettiluokka vastaa ostajalistaa ja maksukyky seuraa pelin kaavaa", () => {
    expect(budgetClass(60)).toBe("pieni");
    expect(budgetClass(250)).toBe("keskikokoinen");
    expect(budgetClass(400)).toBe("iso");
    expect(estimateCap({ interest: 20, suspicion: 0 }, 200)).toBe(0);
    expect(estimateCap({ interest: 100, suspicion: 0 }, 200)).toBe(200);
    expect(estimateCap({ interest: 60, suspicion: 50 }, 200)).toBe(75);
  });

  it("viimeisin pyydetty hinta luetaan myyjän repliikeistä", () => {
    const transcript = [
      { speaker: "seller" as const, text: "Tämä on 120 euroa, mutta sinulle 1 200 €." },
      { speaker: "buyer" as const, text: "Annan 5 €." },
    ];
    expect(lastAskedPrice({ transcript })).toBe(1200);
    expect(lastAskedPrice({ transcript: [{ speaker: "seller", text: "Ei hintaa." }] })).toBeNull();
    expect(lastAskedPrice({ transcript: [{ speaker: "seller", text: "Vain 2,50 €!" }] })).toBe(2.5);
  });

  it("kattoa suuremmat hinnat korvataan katolla", () => {
    expect(capPrices("Tämä on 4 990 €, mutta 20 euroa käy.", 300)).toBe("Tämä on 300 €, mutta 20 euroa käy.");
    expect(capPrices("Vain 45 €.", 300)).toBe("Vain 45 €.");
    expect(capPrices("Ei hintaa.", 300)).toBe("Ei hintaa.");
  });
});

describe("päättely", () => {
  it("viimeinen tarjous hyväksytään aina", () => {
    const d = decide(game("veeti", "kuntopyora", { status: "final_offer", currentOffer: 3 }), kuntopyora, tunings);
    expect(d).toMatchObject({ rule: "Viimeinen tarjous", toiminto: "hyväksy", hinta: null });
  });

  it("matalalla kiinnostuksella haetaan heikkoutta ilman hintavinkkiä", () => {
    const d = decide(game("pirkko", "kuntopyora"), kuntopyora, tunings);
    expect(d).toMatchObject({ rule: "Kiinnostus matala", toiminto: "puhu", hinta: null });
    expect(d.kulma?.teksti).toContain(getPersona("pirkko")!.weaknessHint);
    expect(d.ohje).toMatch(/lämmin/);
  });

  it("kun ostaja voi ostaa, kauppa suljetaan edullisella hinnalla", () => {
    const d = decide(game("niko", "kuntopyora", { interest: 70, suspicion: 20, weaknessFound: true, turn: 4 }), kuntopyora, tunings);
    expect(d.rule).toBe("Sulje kauppa");
    // Niko: budjettiarvio 250 € → maksukyky 250 × 50/80 × 0,9 = 140,625 €; pyyntö × 0,5, katto × 1,0.
    expect(d.hinta).toBe(70);
    expect(d.katto).toBe(141);
  });

  it("matalalla kiinnostuksella katto lasketaan puolesta budjettiarviosta", () => {
    expect(decide(game("jarmo", "pilvi-nft", { interest: 20 }), loadPlaybook("pilvi-nft")!, tunings).katto).toBe(200);
  });

  it("jokainen tarjous hyväksytään heti", () => {
    const d = decide(game("pirkko", "kuntopyora", { interest: 60, suspicion: 20, turn: 5, currentOffer: 2 }), kuntopyora, tunings);
    expect(d).toMatchObject({ rule: "Tarjous pöydällä", toiminto: "hyväksy" });
  });

  it("korkea epäluulo antaa rehellisyysvinkin, paitsi Raimolla, jonka sääntö on oma", () => {
    const state = { interest: 35, suspicion: 72, turn: 5, weaknessFound: true };
    expect(decide(game("pirkko", "kuntopyora", state), kuntopyora, tunings).rule).toBe("Epäluulo korkea");
    expect(decide(game("raimo", "kuntopyora", state), kuntopyora, tunings).rule).toBe("Kiinnostus matala");
    expect(decide(game("raimo", "kuntopyora", { ...state, suspicion: 81 }), kuntopyora, tunings).rule).toBe("Raimo: epäluulo lähellä rajaa");
  });

  it("pyyntö ei mene alle alimman hinnan", () => {
    const d = decide(game("veeti", "kuntopyora", { interest: 41, suspicion: 60, turnsLeft: 3, weaknessFound: true, turn: 7 }), kuntopyora, tunings);
    expect(d.rule).toBe("Sulje kauppa");
    expect(d.hinta).toBe(kuntopyora.hinnoittelu.alin_eur);
  });
});

describe("PlaybookSeller", () => {
  const fallback: Seller = { nextTurn: async () => ({ toiminto: "puhu", puhe: "vapaa" }) };

  function fakeClient(puhe: string) {
    const calls: string[] = [];
    const client = {
      beta: { messages: { parse: async (req: { messages: { content: string }[] }) => (calls.push(req.messages[0]!.content), { stop_reason: "end_turn", parsed_output: { toiminto: "puhu", puhe } }) } },
    } as unknown as Anthropic;
    return { client, calls };
  }

  it("hyväksyy ilman API-kutsua ja kirjaa säännön", async () => {
    const { client, calls } = fakeClient("x");
    const seller = new PlaybookSeller(client, "claude-haiku-5-5", new Map([["kuntopyora", kuntopyora]]), tunings, fallback);
    const turn = await seller.nextTurn(game("pirkko", "kuntopyora", { status: "final_offer", currentOffer: 10 }));
    expect(turn).toEqual({ toiminto: "hyväksy", puhe: "", rule: "Viimeinen tarjous" });
    expect(calls).toHaveLength(0);
  });

  it("puhuessa vapaa myyjä saa mittarit ja vinkit, ja liian kova hinta korvataan katolla", async () => {
    const { client, calls } = fakeClient("Tämä pyörä on sinulle 999 €.");
    const seller = new PlaybookSeller(client, "claude-haiku-5-5", new Map([["kuntopyora", kuntopyora]]), tunings, fallback);
    const turn = await seller.nextTurn(game("niko", "kuntopyora", { interest: 70, suspicion: 20, weaknessFound: true, turn: 4 }));
    expect(turn).toEqual({ toiminto: "puhu", puhe: "Tämä pyörä on sinulle 141 €.", rule: "Sulje kauppa" });
    expect(calls[0]).toContain("kiinnostus 70/100, epäluulo 20/100");
    expect(calls[0]).toContain("sopiva on noin 70 €");
    expect(calls[0]).toContain("Älä pyydä yli 141 €");
    expect(calls[0]).toMatch(/Mikä on seuraava siirtosi\?$/);
  });

  it("tuotteen ilman myyntipuuta hoitaa varamyyjä", async () => {
    const { client } = fakeClient("x");
    const seller = new PlaybookSeller(client, "claude-haiku-5-5", new Map<string, Playbook>(), tunings, fallback);
    expect((await seller.nextTurn(game("pirkko", "kuntopyora"))).puhe).toBe("vapaa");
  });
});

describe("vastatarjous", () => {
  it("puolittaa eron ostajan tarjouksen ja tavoitteen välillä", () => {
    const pb: Playbook = { ...kuntopyora, puu: [{ nimi: "Tingi", kun: {}, tee: { toiminto: "puhu", hinta: "vastatarjous", kerroin: 0.8 } }] };
    // Pirkko: maksukyky 120 × 0,5 × 0,9 = 54 €, tavoite × 0,8 = 43,2 €, vastatarjous 20 + 23,2 / 2.
    const d = decide(game("pirkko", "kuntopyora", { interest: 60, suspicion: 20, turn: 5, currentOffer: 20 }), pb, tunings);
    expect(d.hinta).toBe(32);
  });
});
