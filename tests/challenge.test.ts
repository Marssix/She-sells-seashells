/** Speksien daily-challenge ja leaderboard skenaariot (openspec/changes/add-daily-challenge). */
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { challengeAlreadyPlayedMessage, challengeRankMessage } from "../src/bot/games.js";
import { allTimeLeaderboardEmbed, challengeLeaderboardEmbed } from "../src/bot/ui.js";
import { commandData } from "../src/commands/index.js";
import { personas } from "../src/content/personas.js";
import { products } from "../src/content/products.js";
import { StatsRepository, toRoundRecord, type RoundRecord } from "../src/db/stats.js";
import { dailyChallenge, formatDay } from "../src/game/challenge.js";
import { createGame, giveUp } from "../src/game/engine.js";

const round = (r: Partial<RoundRecord> = {}): RoundRecord => ({
  userId: "u1",
  guildId: "g1",
  personaId: "pirkko",
  productId: "kasetti",
  outcome: "sold",
  priceEur: 10,
  trueValueEur: 1,
  score: 100,
  weaknessFound: false,
  turnsUsed: 4,
  endedAt: "2026-12-05T10:00:00.000Z",
  challengeDay: "2026-12-05",
  ...r,
});

describe("päivän haasteen valinta", () => {
  it("sama päivä antaa aina saman tuotteen ja ostajan", () => {
    const a = dailyChallenge("2026-12-05", personas, products);
    const b = dailyChallenge("2026-12-05", personas, products);
    expect(b.persona.id).toBe(a.persona.id);
    expect(b.product.id).toBe(a.product.id);
    expect(a.day).toBe("2026-12-05");
  });

  it("haaste vaihtelee päivittäin", () => {
    const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
    const picks = new Set(days.map((d) => { const c = dailyChallenge(d, personas, products); return `${c.persona.id}/${c.product.id}`; }));
    expect(picks.size).toBeGreaterThan(7);
    const buyers = new Set(days.map((d) => dailyChallenge(d, personas, products).persona.id));
    expect(buyers.size).toBeGreaterThan(1);
  });

  it("päivämäärä suomalaisessa muodossa", () => {
    expect(formatDay("2026-12-05")).toBe("5.12.2026");
  });
});

describe("haasteen tilastot", () => {
  let repo: StatsRepository;
  beforeEach(() => (repo = new StatsRepository(":memory:")));
  afterEach(() => repo.close());

  it("haastepäivä tallentuu, ja tavallinen kauppa ei ole haaste", () => {
    const state = giveUp(createGame(personas[0]!, products[0]!, "u1")).state;
    repo.recordRound(toRoundRecord(state, "g1", new Date("2026-12-05T10:00:00Z"), "2026-12-05"));
    repo.recordRound(toRoundRecord(state, "g1"));
    expect(repo.challengeResult("u1", "g1", "2026-12-05")).toMatchObject({ outcome: "gave_up", score: 0 });
    expect(repo.challengeLeaderboard("g1", "2026-12-05")).toHaveLength(1);
  });

  it("yksi yritys päivässä per palvelin: tulos löytyy vain samalta palvelimelta ja päivältä", () => {
    repo.recordRound(round({ score: 150 }));
    expect(repo.challengeResult("u1", "g1", "2026-12-05")?.score).toBe(150);
    expect(repo.challengeResult("u1", "g2", "2026-12-05")).toBeNull();
    expect(repo.challengeResult("u1", "g1", "2026-12-06")).toBeNull();
    expect(challengeAlreadyPlayedMessage(150)).toContain("150 pistettä");
    expect(challengeAlreadyPlayedMessage(150)).toContain("/kauppa top");
  });

  it("tulostaulu: paras ensin, tasapisteissä aiemmin pelannut ensin, vain tämä palvelin", () => {
    repo.recordRound(round({ userId: "a", score: 120, endedAt: "2026-12-05T09:00:00.000Z" }));
    repo.recordRound(round({ userId: "b", score: 300, endedAt: "2026-12-05T11:00:00.000Z" }));
    repo.recordRound(round({ userId: "c", score: 120, endedAt: "2026-12-05T08:00:00.000Z" }));
    repo.recordRound(round({ userId: "x", score: 999, guildId: "g2" }));
    repo.recordRound(round({ userId: "y", score: 999, challengeDay: null }));
    expect(repo.challengeLeaderboard("g1", "2026-12-05").map((e) => e.userId)).toEqual(["b", "c", "a"]);
    expect(repo.challengeLeaderboard("g1", "2026-12-05", 2)).toHaveLength(2);
  });

  it("sija pelin jälkeen", () => {
    repo.recordRound(round({ userId: "a", score: 300 }));
    repo.recordRound(round({ userId: "b", score: 100 }));
    repo.recordRound(round({ userId: "me", score: 200, endedAt: "2026-12-05T12:00:00.000Z" }));
    expect(repo.challengeRank("me", "g1", "2026-12-05")).toEqual({ rank: 2, total: 3 });
    expect(repo.challengeRank("nobody", "g1", "2026-12-05")).toBeNull();
    expect(challengeRankMessage(2, 3)).toContain("sija 2/3");
  });

  it("kaikkien aikojen tulostaulu laskee kokonaispisteet palvelimittain", () => {
    repo.recordRound(round({ userId: "a", score: 100, challengeDay: null }));
    repo.recordRound(round({ userId: "a", score: 50, outcome: "timeout", challengeDay: null }));
    repo.recordRound(round({ userId: "b", score: 120 }));
    repo.recordRound(round({ userId: "c", score: 500, guildId: "g2" }));
    expect(repo.allTimeLeaderboard("g1")).toEqual([
      { userId: "a", totalScore: 150, sold: 1, played: 2 },
      { userId: "b", totalScore: 120, sold: 1, played: 1 },
    ]);
  });
});

describe("vanhan tietokannan päivitys", () => {
  let dir: string;
  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "kauppa-"))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("lisää haastepäivän sarakkeen menettämättä vanhoja kauppoja", () => {
    const path = join(dir, "old.sqlite");
    const old = new DatabaseSync(path);
    old.exec(`CREATE TABLE rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, guild_id TEXT NOT NULL, persona_id TEXT NOT NULL,
      product_id TEXT NOT NULL, outcome TEXT NOT NULL, price_eur REAL NOT NULL, true_value_eur REAL NOT NULL,
      score INTEGER NOT NULL, weakness_found INTEGER NOT NULL, turns_used INTEGER NOT NULL, ended_at TEXT NOT NULL)`);
    old.exec(`INSERT INTO rounds (user_id, guild_id, persona_id, product_id, outcome, price_eur, true_value_eur, score, weakness_found, turns_used, ended_at)
      VALUES ('u1', 'g1', 'pirkko', 'kasetti', 'sold', 10, 1, 100, 0, 4, '2026-11-01T10:00:00.000Z')`);
    old.close();

    const repo = new StatsRepository(path);
    expect(repo.getUserStats("u1", "g1").played).toBe(1);
    repo.recordRound(round({ score: 200 }));
    expect(repo.challengeLeaderboard("g1", "2026-12-05").map((e) => e.score)).toEqual([200]);
    repo.close();
    // Toinen käynnistys ei yritä lisätä saraketta uudelleen.
    new StatsRepository(path).close();
  });
});

describe("tulostaulun näkymä", () => {
  const challenge = dailyChallenge("2026-12-05", personas, products);

  it("haastetaulu näyttää tuotteen, ostajan, mitalit ja maininnat", () => {
    const e = challengeLeaderboardEmbed(challenge, [
      { userId: "a", score: 300, outcome: "sold", priceEur: 40 },
      { userId: "b", score: 0, outcome: "hung_up", priceEur: 0 },
    ]).toJSON();
    expect(e.title).toBe("🏆 Päivän haaste 5.12.2026");
    expect(e.description).toContain(challenge.product.name);
    expect(e.description).toContain("🥇 <@a> · 300 p · myyty 40 €");
    expect(e.description).toContain("🥈 <@b> · 0 p · puhelu suljettu");
  });

  it("kaikkien aikojen taulu näyttää pisteet, kaupat ja tittelin", () => {
    const e = allTimeLeaderboardEmbed([{ userId: "a", totalScore: 1200, sold: 5, played: 8 }]).toJSON();
    expect(e.description).toBe("🥇 <@a> · 1200 p · 5/8 myyty · 📞 Puhelinmyyjä");
  });

  it("komennoissa on haaste ja top", () => {
    const kauppa = commandData.find((c) => c.name === "kauppa")!.toJSON();
    const subs = (kauppa.options ?? []).map((o) => o.name);
    expect(subs).toEqual(expect.arrayContaining(["haaste", "top"]));
  });
});
