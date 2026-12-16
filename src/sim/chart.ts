/**
 * Simulaatioraportin kaaviot SVG-tiedostoina (issue #3). Puhtaita funktioita ilman riippuvuuksia:
 * tiedot tulevat siirtokirjauksesta (GameResult.start ja steps[].after), joten kaaviot voi piirtää
 * myös vanhasta ajosta (--raportti). Pelit ilman siirtokirjausta jäävät ilman kaaviota.
 *
 *   gameChart     yksi peli: kiinnostus ja epäluulo rajoineen, tapahtumat ja hinnat siirroittain
 *   summaryChart  kaikki pelit: kiinnostuskäyrät ostajittain
 */
import { RULES } from "../game/engine.js";
import type { GameEvent } from "../game/types.js";
import type { GameResult } from "./balance.js";

/** Kiinteät värit: SVG näytetään kuvana, joten teeman CSS-muuttujat eivät ole käytössä. */
const C = {
  bg: "#FFFFFF",
  text: "#3D3D3A",
  muted: "#73726C",
  grid: "#E8E6DC",
  interest: "#0F6E56",
  suspicion: "#D85A30",
  price: "#185FA5",
  asked: "#993556",
  value: "#888780",
  weakness: "#EF9F27",
  blocked: "#E24B4A",
  final: "#534AB7",
  sold: "#3B6D11",
  lost: "#A32D2D",
} as const;

const FONT = `font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"`;
const r1 = (v: number) => Math.round(v * 10) / 10;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const eur = (v: number) => `${v.toLocaleString("fi-FI", { maximumFractionDigits: 2 })} €`;

function text(x: number, y: number, s: string, opts: { size?: number; fill?: string; anchor?: "start" | "middle" | "end"; weight?: number } = {}): string {
  const { size = 12, fill = C.muted, anchor = "start", weight = 400 } = opts;
  return `<text x="${r1(x)}" y="${r1(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}" ${FONT}>${esc(s)}</text>`;
}

function polyline(points: [number, number][], stroke: string, extra = ""): string {
  return `<polyline points="${points.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ")}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" ${extra}/>`;
}

function hline(x1: number, x2: number, y: number, stroke: string, dash = "4 4"): string {
  return `<line x1="${r1(x1)}" x2="${r1(x2)}" y1="${r1(y)}" y2="${r1(y)}" stroke="${stroke}" stroke-width="1" stroke-dasharray="${dash}"/>`;
}

/** Tapahtuman merkki: muoto ja väri, jotta merkit erottuvat ilman värejäkin. */
function marker(kind: "weakness" | "offer" | "blocked" | "final" | "sold" | "lost", x: number, y: number): string {
  const s = 5;
  switch (kind) {
    case "weakness": {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? s + 2 : s / 2;
        return `${r1(x + rr * Math.cos(a))},${r1(y + rr * Math.sin(a))}`;
      });
      return `<polygon points="${pts.join(" ")}" fill="${C.weakness}" stroke="#854F0B" stroke-width="0.5"/>`;
    }
    case "offer":
      return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${s - 1}" fill="${C.price}"/>`;
    case "blocked":
      return `<path d="M${r1(x - s)} ${r1(y - s)}L${r1(x + s)} ${r1(y + s)}M${r1(x + s)} ${r1(y - s)}L${r1(x - s)} ${r1(y + s)}" stroke="${C.blocked}" stroke-width="2.5" stroke-linecap="round"/>`;
    case "final":
      return `<polygon points="${r1(x)},${r1(y - s)} ${r1(x + s)},${r1(y)} ${r1(x)},${r1(y + s)} ${r1(x - s)},${r1(y)}" fill="${C.final}"/>`;
    case "sold":
      return `<rect x="${r1(x - s)}" y="${r1(y - s)}" width="${2 * s}" height="${2 * s}" rx="1" fill="${C.sold}"/>`;
    case "lost":
      return `<rect x="${r1(x - s)}" y="${r1(y - s)}" width="${2 * s}" height="${2 * s}" rx="1" fill="none" stroke="${C.lost}" stroke-width="2"/>`;
  }
}

function eventKinds(events: GameEvent[]): ("weakness" | "offer" | "blocked" | "final" | "sold" | "lost")[] {
  const kinds: ("weakness" | "offer" | "blocked" | "final" | "sold" | "lost")[] = [];
  for (const e of events) {
    if (e.type === "weakness_found") kinds.push("weakness");
    else if (e.type === "offer") kinds.push("offer");
    else if (e.type === "action_blocked" || e.type === "offer_capped") kinds.push("blocked");
    else if (e.type === "final_offer") kinds.push("final");
    else if (e.type === "ended") kinds.push(e.outcome.type === "sold" ? "sold" : "lost");
  }
  return kinds;
}

/** Pyöreä yläraja euroasteikolle (1, 2, 5 × 10^n). */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

/** Yhden pelin kaavio. Palauttaa null, jos pelissä ei ole siirtokirjausta. */
export function gameChart(r: GameResult): string | null {
  if (!r.start || !r.steps?.length) return null;
  const W = 720;
  const L = 48;
  const R = 150; // oikea marginaali rajojen nimille
  const PW = W - L - R;
  const meterTop = 44;
  const meterH = 200;
  const trackY = meterTop + meterH + 26;
  const priceTop = trackY + 34;
  const priceH = 110;
  const H = priceTop + priceH + 46;

  const n = r.steps.length;
  const x = (i: number) => L + (i * PW) / n;
  const ym = (v: number) => meterTop + meterH - (v / 100) * meterH;
  const snaps = [r.start, ...r.steps.map((s) => s.after)];

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`,
    `<title>Keskustelun kehitys siirroittain</title>`,
    `<rect width="${W}" height="${H}" fill="${C.bg}"/>`,
  ];

  // Selite
  const legend: [string, string][] = [
    ["kiinnostus", C.interest],
    ["epäluulo", C.suspicion],
  ];
  let lx = L;
  for (const [label, color] of legend) {
    out.push(`<line x1="${lx}" x2="${lx + 18}" y1="18" y2="18" stroke="${color}" stroke-width="2"/>`, text(lx + 24, 22, label, { fill: C.text }));
    lx += 24 + label.length * 7 + 22;
  }
  const markers: [Parameters<typeof marker>[0], string][] = [
    ["weakness", "heikkous"],
    ["offer", "tarjous"],
    ["blocked", "estetty"],
    ["final", "viimeinen tarjous"],
    ["sold", "myyty"],
    ["lost", "ei kauppaa"],
  ];
  for (const [kind, label] of markers) {
    out.push(marker(kind, lx + 5, 18), text(lx + 14, 22, label));
    lx += 14 + label.length * 6.5 + 14;
  }

  // Mittaripaneeli
  for (const v of [0, 20, 40, 60, 80, 100]) {
    out.push(hline(L, L + PW, ym(v), C.grid, "0"), text(L - 8, ym(v) + 4, String(v), { anchor: "end", size: 11 }));
  }
  const thresholds: [number, string, string][] = [
    [RULES.minInterestToBuy, `${RULES.minInterestToBuy}: ostaa voi`, C.interest],
    [RULES.minSuspicionToLeave, `${RULES.minSuspicionToLeave}: lähteä voi`, C.suspicion],
    [RULES.maxSuspicionToBuy, `${RULES.maxSuspicionToBuy}: ei enää osta`, C.suspicion],
  ];
  for (const [v, label, color] of thresholds) out.push(hline(L, L + PW, ym(v), color), text(L + PW + 8, ym(v) + 4, label, { fill: color, size: 11 }));
  out.push(text(L + PW + 8, ym(100) + 4, "100: sulkee puhelun", { fill: C.suspicion, size: 11 }));

  out.push(
    polyline(snaps.map((s, i) => [x(i), ym(s.interest)]), C.interest),
    polyline(snaps.map((s, i) => [x(i), ym(s.suspicion)]), C.suspicion),
  );
  for (const [i, s] of snaps.entries()) {
    out.push(`<circle cx="${r1(x(i))}" cy="${r1(ym(s.interest))}" r="2.5" fill="${C.interest}"/>`, `<circle cx="${r1(x(i))}" cy="${r1(ym(s.suspicion))}" r="2.5" fill="${C.suspicion}"/>`);
  }

  // Tapahtumarivi
  out.push(text(L - 8, trackY + 4, "tapaht.", { anchor: "end", size: 11 }));
  out.push(hline(L, L + PW, trackY, C.grid, "0"));
  for (const [i, step] of r.steps.entries()) {
    const kinds = eventKinds(step.events);
    kinds.forEach((k, j) => out.push(marker(k, x(i + 1) - ((kinds.length - 1) * 13) / 2 + j * 13, trackY)));
    if (kinds.includes("weakness")) out.push(marker("weakness", x(i + 1), ym(step.after.interest) - 12));
  }

  // Hintapaneeli
  const asked = r.steps.map((s) => s.buyer?.seller_asked_price_eur ?? null);
  const maxEur = niceMax(
    Math.max(r.trueValueEur, r.priceEur, ...snaps.map((s) => Math.max(s.maxPriceEur, s.currentOffer ?? 0)), ...asked.map((a) => a ?? 0)),
  );
  const yp = (v: number) => priceTop + priceH - (Math.min(v, maxEur) / maxEur) * priceH;
  for (const v of [0, maxEur / 2, maxEur]) out.push(hline(L, L + PW, yp(v), C.grid, "0"), text(L - 8, yp(v) + 4, eur(v), { anchor: "end", size: 11 }));
  /** Oikean reunan nimet: järjestetään korkeuden mukaan ja siirretään alemmas, jos ne osuisivat päällekkäin. */
  const labels: { y: number; s: string; fill: string }[] = [
    { y: yp(snaps.at(-1)!.maxPriceEur), s: "enimmäishinta", fill: C.muted },
    { y: yp(r.trueValueEur), s: `todellinen arvo ${eur(r.trueValueEur)}`, fill: C.muted },
  ];
  out.push(polyline(snaps.map((s, i) => [x(i), yp(s.maxPriceEur)]), C.value, `stroke-dasharray="5 4"`), hline(L, L + PW, yp(r.trueValueEur), C.value, "1 3"));
  // Voimassa oleva tarjous porrasviivana niiltä siirroilta, joilla se oli voimassa.
  const offerPts: [number, number][] = [];
  for (const [i, s] of snaps.entries()) {
    if (s.currentOffer === null) continue;
    if (offerPts.length && i > 0) offerPts.push([x(i), offerPts.at(-1)![1]]);
    offerPts.push([x(i), yp(s.currentOffer)]);
  }
  if (offerPts.length) {
    out.push(polyline(offerPts, C.price));
    labels.push({ y: offerPts.at(-1)![1], s: "ostajan tarjous", fill: C.price });
  }
  asked.forEach((a, i) => {
    if (a !== null) out.push(`<circle cx="${r1(x(i + 1))}" cy="${r1(yp(a))}" r="3.5" fill="none" stroke="${C.asked}" stroke-width="1.5"/>`);
  });
  // Ostajan sanoma hinta, jonka moottori esti: näkyy, mitä ostaja lupasi ja mitä ei toteutunut.
  let blockedPrice = false;
  for (const [i, s] of r.steps.entries()) {
    const p = s.buyer?.price_eur;
    if (p == null || !s.events.some((e) => e.type === "action_blocked")) continue;
    out.push(marker("blocked", x(i + 1), yp(p)));
    blockedPrice = true;
  }
  const notes = [
    asked.some((a) => a !== null) ? { s: "○ myyjän pyyntö", fill: C.asked } : null,
    blockedPrice ? { s: "✕ estetty tarjous", fill: C.blocked } : null,
  ].filter((v) => v !== null);
  notes.forEach((note, i) => out.push(text(L + PW + 8, priceTop + priceH + 18 + i * 14, note.s, { fill: note.fill, size: 11 })));
  labels.sort((a, b) => a.y - b.y);
  let lastY = -Infinity;
  for (const l of labels) {
    const y = Math.max(l.y + 4, lastY + 13);
    out.push(text(L + PW + 8, y, l.s, { fill: l.fill, size: 11 }));
    lastY = y;
  }
  if (r.outcome === "sold") out.push(marker("sold", x(n), yp(r.priceEur)), text(x(n) - 8, yp(r.priceEur) - 9, eur(r.priceEur), { fill: C.sold, anchor: "end", size: 11, weight: 500 }));

  // Vaaka-akseli: siirrot
  for (let i = 0; i <= n; i++) out.push(text(x(i), H - 24, i === 0 ? "alku" : String(i), { anchor: "middle", size: 11 }));
  out.push(text(L + PW / 2, H - 8, "myyjän siirto", { anchor: "middle", size: 11 }));
  out.push("</svg>");
  return `${out.join("\n")}\n`;
}

/** Kiinnostuskäyrät kaikista peleistä ostajittain. Palauttaa null, jos yhdessäkään pelissä ei ole siirtokirjausta. */
export function summaryChart(results: GameResult[], personaName: (id: string) => string): string | null {
  const withSteps = results.filter((r) => r.start && r.steps?.length);
  if (!withSteps.length) return null;
  const personas = [...new Set(withSteps.map((r) => r.personaId))];
  const cols = Math.min(2, personas.length);
  const PW = 300;
  const PH = 130;
  const cellW = PW + 60;
  const cellH = PH + 58;
  const W = cols * cellW + 20;
  const H = 34 + Math.ceil(personas.length / cols) * cellH;
  const maxSteps = Math.max(...withSteps.map((r) => r.steps!.length));

  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`,
    `<title>Kiinnostus siirroittain ostajittain</title>`,
    `<rect width="${W}" height="${H}" fill="${C.bg}"/>`,
    text(44, 20, `Kiinnostus siirroittain · katkoviiva = ostoraja ${RULES.minInterestToBuy}`, { fill: C.text }),
    marker("sold", W - 170, 16),
    text(W - 160, 20, "myyty", { size: 11 }),
    marker("lost", W - 100, 16),
    text(W - 90, 20, "ei kauppaa", { size: 11 }),
  ];
  personas.forEach((pid, p) => {
    const ox = 44 + (p % cols) * cellW;
    const oy = 44 + Math.floor(p / cols) * cellH + 14;
    const x = (i: number) => ox + (i * PW) / maxSteps;
    const y = (v: number) => oy + PH - (v / 100) * PH;
    out.push(text(ox, oy - 8, personaName(pid), { fill: C.text, weight: 500 }));
    for (const v of [0, 50, 100]) out.push(hline(ox, ox + PW, y(v), C.grid, "0"), text(ox - 6, y(v) + 4, String(v), { anchor: "end", size: 11 }));
    out.push(hline(ox, ox + PW, y(RULES.minInterestToBuy), C.interest));
    const games = withSteps.filter((r) => r.personaId === pid);
    games.forEach((r, g) => {
      const pts: [number, number][] = [r.start!, ...r.steps!.map((s) => s.after)].map((s, i) => [x(i), y(s.interest)]);
      const dash = ["", `stroke-dasharray="6 3"`, `stroke-dasharray="2 3"`, `stroke-dasharray="8 3 2 3"`][g % 4];
      out.push(polyline(pts, C.interest, `stroke-opacity="0.85" ${dash}`));
      const [ex, ey] = pts.at(-1)!;
      out.push(marker(r.outcome === "sold" ? "sold" : "lost", ex, ey));
    });
    out.push(text(ox + PW / 2, oy + PH + 18, `siirto (0–${maxSteps}) · ${games.length} peliä`, { anchor: "middle", size: 11 }));
  });
  out.push("</svg>");
  return `${out.join("\n")}\n`;
}
