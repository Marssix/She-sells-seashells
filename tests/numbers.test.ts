import { describe, expect, it } from "vitest";
import { integerToFinnish, numbersToFinnish } from "../src/voice/numbers.js";

describe("integerToFinnish", () => {
  it.each([
    [0, "nolla"],
    [1, "yksi"],
    [10, "kymmenen"],
    [11, "yksitoista"],
    [15, "viisitoista"],
    [20, "kaksikymmentä"],
    [45, "neljäkymmentäviisi"],
    [100, "sata"],
    [120, "satakaksikymmentä"],
    [365, "kolmesataakuusikymmentäviisi"],
    [999, "yhdeksänsataayhdeksänkymmentäyhdeksän"],
    [1000, "tuhat"],
    [1997, "tuhat yhdeksänsataayhdeksänkymmentäseitsemän"],
    [2000, "kaksituhatta"],
    [45000, "neljäkymmentäviisituhatta"],
    [1_000_000, "miljoona"],
    [2_500_000, "kaksi miljoonaa viisisataatuhatta"],
  ])("%i -> %s", (n, words) => {
    expect(integerToFinnish(n)).toBe(words);
  });
});

describe("numbersToFinnish", () => {
  it("hinnat euromerkillä", () => {
    expect(numbersToFinnish("Annan tästä 15 €.")).toBe("Annan tästä viisitoista euroa.");
    expect(numbersToFinnish("Hinta 12,50€")).toBe("Hinta kaksitoista euroa viisikymmentä senttiä");
    expect(numbersToFinnish("1 € riittää")).toBe("yksi euro riittää");
    expect(numbersToFinnish("0,05 €")).toBe("viisi senttiä");
  });

  it("hinnat sanalla euroa, myös taivutettuna", () => {
    expect(numbersToFinnish("kolmella 3,20 eurolla")).toBe("kolmella kolme eurolla kaksikymmentä senttiä");
    expect(numbersToFinnish("45 euroa")).toBe("neljäkymmentäviisi euroa");
  });

  it("prosentit, desimaalit, vuosiluvut ja tuhaterottimet", () => {
    expect(numbersToFinnish("50 % alennus")).toBe("viisikymmentä prosenttia alennus");
    expect(numbersToFinnish("1,5 kiloa")).toBe("yksi pilkku viisi kiloa");
    expect(numbersToFinnish("Kesähitit 1997")).toBe("Kesähitit tuhat yhdeksänsataayhdeksänkymmentäseitsemän");
    expect(numbersToFinnish("1 000 € tai 1000 €")).toBe("tuhat euroa tai tuhat euroa");
  });

  it("ei muuta tekstiä, jossa ei ole numeroita", () => {
    expect(numbersToFinnish("Voi hyvänen aika, kuulkaas!")).toBe("Voi hyvänen aika, kuulkaas!");
  });
});
