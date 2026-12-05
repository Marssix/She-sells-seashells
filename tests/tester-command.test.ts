import { describe, expect, it } from "vitest";
import { TESTER_COMMAND, TESTER_DECISION, TESTER_STOP } from "../src/bot/games.js";

describe("testibotin aloitusviesti", () => {
  it("tunnistaa soita- ja aloita-komennot ja valinnaisen ostajan", () => {
    expect(TESTER_COMMAND.exec("!kauppa soita veeti")?.slice(1)).toEqual(["soita", "veeti"]);
    expect(TESTER_COMMAND.exec("!kauppa aloita")?.slice(1)).toEqual(["aloita", undefined]);
    expect(TESTER_COMMAND.exec("!KAUPPA Soita Pirkko")?.slice(1)).toEqual(["Soita", "Pirkko"]);
  });

  it("ei hyväksy muita viestejä", () => {
    for (const text of ["kauppa soita", "!kauppa", "!kauppa soita veeti extra", "!kauppa stats", "hei !kauppa soita"]) {
      expect(TESTER_COMMAND.exec(text)).toBeNull();
    }
  });

  it("tunnistaa lopetusviestin", () => {
    expect(TESTER_STOP.test("!kauppa lopeta")).toBe(true);
    expect(TESTER_STOP.test("!KAUPPA Lopeta ")).toBe(true);
    expect(TESTER_STOP.test("!kauppa lopeta nyt")).toBe(false);
    expect(TESTER_COMMAND.exec("!kauppa lopeta")).toBeNull();
  });

  it("tunnistaa tarjouspäätöksen", () => {
    expect(TESTER_DECISION.exec("!kauppa hyväksy")?.[1]).toBe("hyväksy");
    expect(TESTER_DECISION.exec("!KAUPPA Hylkää")?.[1]).toBe("Hylkää");
    expect(TESTER_DECISION.exec("!kauppa hyväksy 10")).toBeNull();
  });
});
