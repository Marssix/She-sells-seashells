/**
 * Päivän haaste: tuote ja ostaja määräytyvät vain päivämäärästä, joten ne ovat samat kaikilla palvelimilla.
 * Haaste vaihtuu keskiyöllä Suomen aikaa (päivämäärä tulee funktiosta helsinkiDay).
 */
import type { Persona } from "../content/personas.js";
import type { Product } from "../content/products.js";

export interface DailyChallenge {
  /** YYYY-MM-DD Suomen aikaa. */
  day: string;
  persona: Persona;
  product: Product;
}

/** FNV-1a (32 bit): pieni, deterministinen hajautus, ei kryptografinen. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (const ch of new TextEncoder().encode(text)) {
    h ^= ch;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function dailyChallenge(day: string, personaList: readonly Persona[], productList: readonly Product[]): DailyChallenge {
  return {
    day,
    persona: personaList[hash(`${day}:ostaja`) % personaList.length]!,
    product: productList[hash(`${day}:tuote`) % productList.length]!,
  };
}

/** "2026-12-05" -> "5.12.2026" */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-");
  return `${Number(d)}.${Number(m)}.${y}`;
}
