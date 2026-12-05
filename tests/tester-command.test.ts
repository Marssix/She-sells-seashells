import { describe, expect, it } from "vitest";
import { canControlGame, TESTER_COMMAND, TESTER_DECISION, TESTER_STOP, testerDecisionProblem } from "../src/bot/games.js";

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

describe("testipelin ohjausoikeus", () => {
  const testers = new Set(["tester"]);

  it("myyjä saa aina ohjata omaa peliään", () => {
    expect(canControlGame("u1", "u1", false, testers)).toBe(true);
  });

  it("tavallisessa pelissä muut eivät saa ohjata", () => {
    expect(canControlGame("u1", "u2", false, testers)).toBe(false);
  });

  it("testibotin pelissä kuka tahansa ihminen saa ohjata, mutta muut botit eivät", () => {
    expect(canControlGame("tester", "u2", false, testers)).toBe(true);
    expect(canControlGame("tester", "other-bot", true, testers)).toBe(false);
  });
});

describe("testibotin tarjouspäätös", () => {
  it("hyväksyntä vaatii voimassa olevan tarjouksen", () => {
    expect(testerDecisionProblem(true, { status: "active", currentOffer: null })).toBe("Ei tarjousta hyväksyttäväksi.");
    expect(testerDecisionProblem(true, { status: "active", currentOffer: 20 })).toBeNull();
  });

  it("hylkäys vaatii viimeisen tarjouksen tilan", () => {
    expect(testerDecisionProblem(false, { status: "active", currentOffer: 20 })).toBe("Hylätä voi vain viimeisen tarjouksen.");
    expect(testerDecisionProblem(false, { status: "final_offer", currentOffer: 20 })).toBeNull();
  });
});
