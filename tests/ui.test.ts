/** Speksin openspec/specs/discord-game skenaariot: tilakortin napit, tapahtumahuomiot ja tuloskortti. */
import { describe, expect, it } from "vitest";
import { BUTTON, buyerLine, eur, eventNotes, rankTitle, resultEmbed, statusButtons, statusEmbed } from "../src/bot/ui.js";
import { personas } from "../src/content/personas.js";
import { products } from "../src/content/products.js";
import { acceptOffer, createGame, giveUp } from "../src/game/engine.js";
import type { GameState } from "../src/game/types.js";

const persona = personas[0]!;
const product = { ...products[0]!, trueValueEur: 2, absurdity: 1 as const };
const game = (over: Partial<GameState> = {}): GameState => ({ ...createGame(persona, product, "u1"), ...over });

const buttons = (state: GameState) =>
  statusButtons(state).flatMap((row) => row.components.map((b) => b.toJSON() as { custom_id: string; label: string }));

describe("tilakortin napit", () => {
  it("ilman tarjousta vain Luovuta", () => {
    expect(buttons(game()).map((b) => b.custom_id)).toEqual([BUTTON.quit]);
  });

  it("voimassa oleva tarjous tuo Hyväksy-napin summan kanssa", () => {
    const b = buttons(game({ currentOffer: 25 }));
    expect(b.map((x) => x.custom_id)).toEqual([BUTTON.accept, BUTTON.quit]);
    expect(b[0]!.label).toBe(`Hyväksy ${eur(25)}`);
  });

  it("viimeisen tarjouksen aikana Hyväksy ja Hylkää", () => {
    expect(buttons(game({ currentOffer: 30, status: "final_offer" })).map((b) => b.custom_id)).toEqual([BUTTON.accept, BUTTON.decline]);
  });

  it("päättyneessä pelissä ei nappeja", () => {
    expect(statusButtons(giveUp(game()).state)).toEqual([]);
  });
});

describe("tilakortti", () => {
  it("näyttää tuotteen, mittarit ja heikkousvihjeen", () => {
    const e = statusEmbed(game({ interest: 55 }), "Myyjä").toJSON();
    expect(e.description).toContain(persona.weaknessHint);
    const fields = Object.fromEntries((e.fields ?? []).map((f) => [f.name, f.value]));
    expect(fields["🎁 Myytävä tuote"]).toContain(product.name);
    expect(fields["💚 Kiinnostus"]).toMatch(/55$/);
  });
});

describe("tapahtumahuomiot", () => {
  it("kertoo heikkoudesta, rajatusta tarjouksesta ja tarjouksesta", () => {
    const notes = eventNotes(game(), [
      { type: "weakness_found" },
      { type: "offer_capped", requestedEur: 500, priceEur: 120 },
      { type: "offer", priceEur: 120 },
    ]);
    expect(notes).toHaveLength(3);
    expect(notes[1]).toContain(eur(500));
    expect(notes[2]).toContain("Tarjous");
  });

  it("viimeinen tarjous korvaa tavallisen tarjousilmoituksen", () => {
    const notes = eventNotes(game(), [
      { type: "offer", priceEur: 30 },
      { type: "final_offer", priceEur: 30 },
    ]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("Viimeinen tarjous");
  });
});

describe("tuloskortti", () => {
  it("myyty kauppa näyttää hinnan, arvon, ylihinnan ja pisteet", () => {
    const sold = acceptOffer(game({ currentOffer: 20 })).state;
    const e = resultEmbed(sold, "Myyjä").toJSON();
    expect(e.title).toBe("💰 KAUPAT TEHTY!");
    const names = (e.fields ?? []).map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(["Myyntihinta", "Todellinen arvo", "Ylihinta"]));
    expect(names.some((n) => n.startsWith("🏆 Pisteet:"))).toBe(true);
  });

  it("myymätön kauppa paljastaa heikkouden, jos sitä ei löydetty", () => {
    const e = resultEmbed(giveUp(game()).state, "Myyjä").toJSON();
    expect(e.title).toBe("🏳️ Myyjä luovutti");
    expect(e.fields).toContainEqual({ name: "🔍 Heikkous olisi ollut", value: persona.weakness });
  });

  it("löydettyä heikkoutta ei näytetä uudelleen", () => {
    const e = resultEmbed(giveUp(game({ weaknessFound: true })).state, "Myyjä").toJSON();
    expect((e.fields ?? []).some((f) => f.name.includes("Heikkous olisi ollut"))).toBe(false);
  });
});

describe("muut", () => {
  it("ostajan repliikki tunne-emojin kanssa", () => {
    expect(buyerLine(persona, "Jaahas.", "suspicious")).toBe(`🤨 **${persona.name}:** Jaahas.`);
  });

  it("titteli ja seuraavaan puuttuvat pisteet", () => {
    expect(rankTitle(900)).toEqual({ title: "🥕 Torikauppias", next: { title: "📞 Puhelinmyyjä", minScore: 1000 } });
    expect(rankTitle(6000).next).toBeNull();
  });
});
