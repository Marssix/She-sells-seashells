/** Speksin add-voice-interruption skenaariot: tunnistus, ostajan tieto keskeytyksestä ja asetus. */
import { describe, expect, it } from "vitest";
import { buildSystemPrompt, buildTurnMessage } from "../src/ai/prompts.js";
import { loadConfig } from "../src/config.js";
import { personas } from "../src/content/personas.js";
import { products } from "../src/content/products.js";
import { createGame } from "../src/game/engine.js";
import { GameSession, type Buyer } from "../src/game/session.js";
import type { BuyerDecision, TurnContext } from "../src/game/types.js";
import { INTERRUPT_AFTER_S, INTERRUPT_MIN_RMS, InterruptDetector, rms16 } from "../src/voice/interrupt.js";

/** 20 ms Discordin ääntä (48 kHz stereo s16le) vakioamplitudilla. */
const frame = (amplitude: number) => {
  const buf = Buffer.alloc(960 * 2 * 2);
  for (let i = 0; i < buf.length / 2; i++) buf.writeInt16LE(i % 2 ? amplitude : -amplitude, i * 2);
  return buf;
};
const FRAMES_PER_SECOND = 50;

describe("rms16", () => {
  it("vakioamplitudin RMS on amplitudi, hiljaisuuden 0", () => {
    expect(rms16(frame(1000))).toBeCloseTo(1000);
    expect(rms16(Buffer.alloc(100))).toBe(0);
    expect(rms16(Buffer.alloc(0))).toBe(0);
  });
});

describe("InterruptDetector", () => {
  const feed = (detector: InterruptDetector, amplitude: number, seconds: number) =>
    Array.from({ length: Math.round(seconds * FRAMES_PER_SECOND) }, () => detector.feed(frame(amplitude)));

  it("kuuluva puhe keskeyttää 0,6 sekunnin kohdalla, ja keskeytys ilmoitetaan kerran", () => {
    const d = new InterruptDetector();
    const results = feed(d, 5000, 3);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.indexOf(true)).toBe(Math.round(INTERRUPT_AFTER_S * FRAMES_PER_SECOND) - 1);
    expect(d.triggered).toBe(true);
  });

  it("hiljainen kaiku ei keskeytä, vaikka sitä kestäisi pitkään", () => {
    const d = new InterruptDetector();
    expect(feed(d, INTERRUPT_MIN_RMS - 100, 3).some(Boolean)).toBe(false);
  });

  it("lyhyt ääni (mm, 0,3 s) ei keskeytä", () => {
    expect(feed(new InterruptDetector(), 5000, 0.3).some(Boolean)).toBe(false);
  });

  it("vain kuuluvat palat lasketaan: hiljaiset tauot eivät kerrytä aikaa", () => {
    const d = new InterruptDetector();
    feed(d, 5000, 0.3);
    feed(d, 100, 1);
    expect(d.triggered).toBe(false);
    expect(feed(d, 5000, 0.3).some(Boolean)).toBe(true);
  });
});

describe("ostajan tieto keskeytyksestä", () => {
  const state = createGame(personas[0]!, products[0]!, "u1");

  it("vuoroviesti kertoo keskeytyksestä pelitila-lohkossa", () => {
    const msg = buildTurnMessage(state, "Hetkinen!", { interrupted: true });
    const pelitila = msg.slice(msg.indexOf("<pelitila>"), msg.indexOf("</pelitila>"));
    expect(pelitila).toContain("Myyjä keskeytti puheesi kesken lauseen.");
  });

  it("tavallisessa vuorossa keskeytystä ei mainita, eikä järjestelmäprompti muutu", () => {
    expect(buildTurnMessage(state, "Hei")).not.toContain("keskeytti");
    expect(buildTurnMessage(state, "Hei", { interrupted: false })).not.toContain("keskeytti");
    expect(buildSystemPrompt(personas[0]!, products[0]!)).not.toContain("keskeytti puheesi");
  });

  it("istunto välittää tiedon ostajalle", async () => {
    const seen: (TurnContext | undefined)[] = [];
    const reply: BuyerDecision = {
      reply: "No?",
      emotion: "annoyed",
      interest_delta: 0,
      suspicion_delta: 0,
      weakness_triggered: false,
      action: "continue",
      price_eur: null,
      seller_asked_price_eur: null,
    };
    const buyer: Buyer = { respond: async (_s, _t, context) => (seen.push(context), reply) };
    const session = new GameSession(personas[0]!, products[0]!, "u1", buyer);
    await session.handleSellerMessage("Hetkinen!", { interrupted: true });
    await session.handleSellerMessage("Kirjoitettu viesti");
    expect(seen).toEqual([{ interrupted: true }, {}]);
  });
});

describe("VOICE_INTERRUPT", () => {
  const base = { DISCORD_TOKEN: "x", DISCORD_CLIENT_ID: "1" };
  it("on oletuksena päällä ja voidaan kytkeä pois", () => {
    expect(loadConfig(base).VOICE_INTERRUPT).toBe("on");
    expect(loadConfig({ ...base, VOICE_INTERRUPT: "off" }).VOICE_INTERRUPT).toBe("off");
    expect(() => loadConfig({ ...base, VOICE_INTERRUPT: "maybe" })).toThrow(/VOICE_INTERRUPT/);
  });
});
