/**
 * Numerot suomeksi sanoina. F5-TTS:n suomalainen malli ei osaa lukea numeroita (mallikortti), joten
 * ostajan repliikin hinnat ja muut luvut kirjoitetaan auki ennen puhesynteesiä.
 * Luvut tuotetaan perusmuodossa ("viisitoista eurolla"), mikä on puheessa ymmärrettävää.
 */

const ONES = ["nolla", "yksi", "kaksi", "kolme", "neljä", "viisi", "kuusi", "seitsemän", "kahdeksan", "yhdeksän"];

function below100(n: number): string {
  if (n < 10) return ONES[n]!;
  if (n === 10) return "kymmenen";
  if (n < 20) return `${ONES[n - 10]}toista`;
  const tens = Math.floor(n / 10);
  const rest = n % 10;
  return `${ONES[tens]}kymmentä${rest ? ONES[rest] : ""}`;
}

function below1000(n: number): string {
  if (n < 100) return below100(n);
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const head = hundreds === 1 ? "sata" : `${ONES[hundreds]}sataa`;
  return rest ? `${head}${below100(rest)}` : head;
}

/** Kokonaisluku 0–999 999 999 sanoina. Suuremmat palautetaan numeroina. */
export function integerToFinnish(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999) return String(n);
  if (n < 1000) return below1000(n);
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000);
    const rest = n % 1000;
    const head = thousands === 1 ? "tuhat" : `${below1000(thousands)}tuhatta`;
    return rest ? `${head} ${below1000(rest)}` : head;
  }
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  const head = millions === 1 ? "miljoona" : `${below1000(millions)} miljoonaa`;
  return rest ? `${head} ${integerToFinnish(rest)}` : head;
}

/** "12,50" -> { whole: 12, cents: 50 } (enintään kaksi desimaalia sentteinä). */
function parseMoney(raw: string): { whole: number; cents: number } {
  const [w, f = ""] = raw.split(/[.,]/);
  const cents = f ? Number((f + "0").slice(0, 2)) : 0;
  return { whole: Number(w), cents };
}

function euros(raw: string): string {
  const { whole, cents } = parseMoney(raw);
  const parts: string[] = [];
  if (whole > 0 || cents === 0) parts.push(`${integerToFinnish(whole)} ${whole === 1 ? "euro" : "euroa"}`);
  if (cents > 0) parts.push(`${integerToFinnish(cents)} ${cents === 1 ? "sentti" : "senttiä"}`);
  return parts.join(" ");
}

/** Tuhaterotin: tavallinen tai sitova välilyönti (U+00A0) kahden numeron välissä, esim. "1 000". */
const THOUSANDS_SEPARATOR = new RegExp("(\\d)[ \\u00a0](?=\\d{3}\\b)", "g");

/**
 * Muuttaa tekstin luvut sanoiksi: hinnat ("12,50 €", "15€", "15 euroa"), prosentit ("50 %"),
 * desimaaliluvut ("1,5") ja kokonaisluvut ("1997", "1 000"). Muu teksti säilyy ennallaan.
 */
export function numbersToFinnish(text: string): string {
  return (
    text
      .replace(THOUSANDS_SEPARATOR, "$1")
      // Hinnat euromerkillä
      .replace(/(\d+(?:[.,]\d+)?)\s*€/g, (_, n: string) => euros(n))
      // Hinnat sanalla "euroa/euro/eurolla…", desimaalit sentteinä: "12,50 euroa" -> "kaksitoista euroa viisikymmentä senttiä"
      .replace(/(\d+)[.,](\d{1,2})\s+(euro\w*)/gi, (_, w: string, c: string, word: string) => {
        const cents = Number((c + "0").slice(0, 2));
        return `${integerToFinnish(Number(w))} ${word}${cents ? ` ${integerToFinnish(cents)} senttiä` : ""}`;
      })
      .replace(/(\d+)\s*%/g, (_, n: string) => `${integerToFinnish(Number(n))} prosenttia`)
      // Muut desimaaliluvut: "1,5" -> "yksi pilkku viisi"
      .replace(/(\d+)[.,](\d+)/g, (_, w: string, f: string) => `${integerToFinnish(Number(w))} pilkku ${f.split("").map((d) => ONES[Number(d)]).join(" ")}`)
      .replace(/\d+/g, (n) => integerToFinnish(Number(n)))
      .replace(/€/g, "euroa")
  );
}
