/** Speksin openspec/specs/game-engine skenaariot, joita engine.test.ts ei kata. */
import { describe, expect, it } from "vitest";
import { personas, type Persona } from "../src/content/personas.js";
import { products, type Product } from "../src/content/products.js";
import { applyDecision, createGame, declineFinalOffer, giveUp, maxPrice, roundPrice, sanitizeSellerText, timeOut } from "../src/game/engine.js";
import { GameSession, SessionNotActiveError, type Buyer } from "../src/game/session.js";
import type { BuyerDecision, GameState } from "../src/game/types.js";

const persona: Persona = { ...personas[0]!, budgetEur: 200, patienceTurns: 8, startInterest: 30, startSuspicion: 20 };
const product: Product = { ...products[0]!, trueValueEur: 1, absurdity: 1 };
const game = (over: Partial<GameState> = {}): GameState => ({ ...createGame(persona, product, "u1"), ...over });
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

describe("pelin alustus", () => {
  it("lähtöarvot tulevat ostajalta ja vuoro on 0", () => {
    const s = createGame(persona, product, "u1");
    expect(s).toMatchObject({ interest: 30, suspicion: 20, turnsLeft: 8, turn: 0, status: "active", currentOffer: null, outcome: null });
    expect(s.transcript).toEqual([{ speaker: "buyer", text: persona.greeting }]);
  });
});

describe("myyjän tekstin siistiminen", () => {
  it("poistaa ohjausmerkit ja reunojen tyhjät", () => {
    expect(sanitizeSellerText("  hei\u0000\u0007 kaveri\u007F  ")).toBe("hei kaveri");
  });

  it("säilyttää rivinvaihdot ja sarkaimet", () => {
    expect(sanitizeSellerText("rivi\nrivi\tsarake")).toBe("rivi\nrivi\tsarake");
  });

  it("tyhjä viesti hylätään kuluttamatta vuoroa", async () => {
    const buyer: Buyer = { respond: async () => decision() };
    const session = new GameSession(persona, product, "u1", buyer);
    await expect(session.handleSellerMessage(" \u0000 ")).rejects.toThrow("Tyhjä viesti");
    expect(session.state.turnsLeft).toBe(8);
  });
});

describe("puhelun sulkeminen", () => {
  it("epäluulon täyttyminen ohittaa ostajan tarjouksen", () => {
    const { state } = applyDecision(game({ interest: 90, suspicion: 90 }), decision({ suspicion_delta: 15, action: "offer", price_eur: 50 }));
    expect(state.outcome).toEqual({ type: "hung_up" });
    expect(state.currentOffer).toBeNull();
  });
});

describe("maksukyky", () => {
  it("täysi kiinnostus ja luottamus = koko budjetti", () => {
    expect(maxPrice({ persona, interest: 100, suspicion: 0 })).toBe(200);
  });

  it("epäluulo puolittaa maksukyvyn enimmillään", () => {
    expect(maxPrice({ persona, interest: 100, suspicion: 100 })).toBe(100);
  });

  it("virheellinen tai negatiivinen hinta on 0", () => {
    expect(roundPrice(Number.NaN)).toBe(0);
    expect(roundPrice(-5)).toBe(0);
    expect(roundPrice(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("tarjousten edellytykset", () => {
  it("nollahintainen tarjous estetään", () => {
    const { state, events } = applyDecision(game({ interest: 80 }), decision({ action: "offer", price_eur: 0 }));
    expect(state.currentOffer).toBeNull();
    expect(events).toContainEqual({ type: "action_blocked", action: "offer", reason: "ei kelvollista hintaa" });
  });

  it("hyväksyntä ilman myyjän hintaa ja summaa estetään", () => {
    const { state, events } = applyDecision(game({ interest: 80 }), decision({ action: "accept" }));
    expect(state.status).toBe("active");
    expect(events.some((e) => e.type === "action_blocked")).toBe(true);
  });
});

describe("myyjän päätökset", () => {
  it("luovutus päättää pelin, ja päättyneeseen peliin luovutus ei vaikuta", () => {
    const first = giveUp(game());
    expect(first.state.outcome).toEqual({ type: "gave_up" });
    expect(first.events).toEqual([{ type: "ended", outcome: { type: "gave_up" } }]);
    const second = giveUp(first.state);
    expect(second.events).toEqual([]);
    expect(second.state).toBe(first.state);
  });

  it("aikakatkaisu päättää pelin tulokseen timeout", () => {
    expect(timeOut(game()).state.outcome).toEqual({ type: "timeout" });
    const ended = giveUp(game()).state;
    expect(timeOut(ended).state.outcome).toEqual({ type: "gave_up" });
  });

  it("hylätä voi vain viimeisen tarjouksen", () => {
    const active = game({ currentOffer: 30 });
    expect(declineFinalOffer(active).state).toBe(active);
    const final = declineFinalOffer(game({ currentOffer: 30, status: "final_offer" }));
    expect(final.state.outcome).toEqual({ type: "timeout" });
  });

  it("viimeisen tarjouksen tilassa myyjän viestejä ei käsitellä vuoroina", async () => {
    const script = [decision({ interest_delta: 20, action: "offer", price_eur: 20 })];
    const buyer: Buyer = { respond: async () => script.shift() ?? decision() };
    const session = new GameSession({ ...persona, patienceTurns: 1, startInterest: 60 }, product, "u1", buyer);
    await session.handleSellerMessage("Ostatko?");
    expect(session.state.status).toBe("final_offer");
    await expect(session.handleSellerMessage("Entä nyt?")).rejects.toBeInstanceOf(SessionNotActiveError);
  });
});
