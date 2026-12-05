import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { computeScore } from "../game/engine.js";
import type { GameState, Outcome } from "../game/types.js";

/** Yksi päättynyt kauppa tallennettuna. */
export interface RoundRecord {
  userId: string;
  guildId: string;
  personaId: string;
  productId: string;
  outcome: Outcome["type"];
  priceEur: number;
  trueValueEur: number;
  score: number;
  weaknessFound: boolean;
  turnsUsed: number;
  endedAt: string;
  /** Päivän haasteen päivä (YYYY-MM-DD), tai null/puuttuu, jos kauppa ei ollut haaste. */
  challengeDay?: string | null;
}

/** Yksi rivi päivän haasteen tulostaulussa. */
export interface ChallengeEntry {
  userId: string;
  score: number;
  outcome: Outcome["type"];
  priceEur: number;
}

/** Yksi rivi kaikkien aikojen tulostaulussa. */
export interface AllTimeEntry {
  userId: string;
  totalScore: number;
  sold: number;
  played: number;
}

export interface PersonaRecord {
  personaId: string;
  played: number;
  sold: number;
}

export interface BestSale {
  productId: string;
  personaId: string;
  priceEur: number;
  trueValueEur: number;
  score: number;
}

export interface UserStats {
  played: number;
  sold: number;
  totalRevenueEur: number;
  totalScore: number;
  bestScore: number;
  weaknessesFound: number;
  outcomes: Partial<Record<Outcome["type"], number>>;
  perPersona: PersonaRecord[];
  bestSale: BestSale | null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS rounds (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         TEXT    NOT NULL,
  guild_id        TEXT    NOT NULL,
  persona_id      TEXT    NOT NULL,
  product_id      TEXT    NOT NULL,
  outcome         TEXT    NOT NULL,
  price_eur       REAL    NOT NULL,
  true_value_eur  REAL    NOT NULL,
  score           INTEGER NOT NULL,
  weakness_found  INTEGER NOT NULL,
  turns_used      INTEGER NOT NULL,
  ended_at        TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS rounds_user_guild ON rounds (guild_id, user_id);

-- Päiväraja: montako peliä käyttäjä on aloittanut kuluvana päivänä (kaikilla palvelimilla yhteensä).
-- Vain kuluvan päivän rivit säilytetään; vanhemmat poistetaan aina uutta peliä kirjattaessa.
CREATE TABLE IF NOT EXISTS daily_usage (
  user_id  TEXT    NOT NULL,
  day      TEXT    NOT NULL,
  games    INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
`;

/** Päivämäärä Suomen ajassa (YYYY-MM-DD). Päiväraja nollautuu keskiyöllä Suomen aikaa. */
export function helsinkiDay(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(date);
}

/** Muuntaa päättyneen pelin tallennettavaksi riviksi. */
export function toRoundRecord(state: GameState, guildId: string, endedAt = new Date(), challengeDay: string | null = null): RoundRecord {
  const score = computeScore(state);
  return {
    userId: state.sellerId,
    guildId,
    personaId: state.persona.id,
    productId: state.product.id,
    outcome: state.outcome?.type ?? "gave_up",
    priceEur: score.priceEur,
    trueValueEur: state.product.trueValueEur,
    score: score.total,
    weaknessFound: state.weaknessFound,
    turnsUsed: state.turn,
    endedAt: endedAt.toISOString(),
    challengeDay,
  };
}

/** Pelitilastot SQLite-tietokannassa (Noden sisäänrakennettu node:sqlite, ei lisäriippuvuuksia). */
export class StatsRepository {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(SCHEMA);
    this.migrate();
    // Päivärajan laskurit säilytetään vain kuluvalta päivältä.
    this.db.prepare(`DELETE FROM daily_usage WHERE day <> ?`).run(helsinkiDay());
  }

  /** Päivittää vanhan tietokannan: lisää puuttuvat sarakkeet menettämättä tietoja. */
  private migrate(): void {
    const columns = this.db.prepare(`PRAGMA table_info(rounds)`).all() as { name: string }[];
    if (!columns.some((c) => c.name === "challenge_day")) this.db.exec(`ALTER TABLE rounds ADD COLUMN challenge_day TEXT`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS rounds_challenge ON rounds (guild_id, challenge_day)`);
  }

  /** Montako peliä käyttäjä on aloittanut annettuna päivänä. */
  gamesStarted(userId: string, day: string): number {
    const row = this.db.prepare(`SELECT games FROM daily_usage WHERE user_id = ? AND day = ?`).get(userId, day) as { games: number } | undefined;
    return Number(row?.games ?? 0);
  }

  /** Kirjaa aloitetun pelin ja poistaa edellisten päivien laskurit. Palauttaa päivän uuden määrän. */
  addGameStart(userId: string, day: string): number {
    this.db.prepare(`DELETE FROM daily_usage WHERE day <> ?`).run(day);
    this.db
      .prepare(`INSERT INTO daily_usage (user_id, day, games) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET games = games + 1`)
      .run(userId, day);
    return this.gamesStarted(userId, day);
  }

  /** Perutaan kirjaus, jos pelin aloitus epäonnistui kesken (ei rangaista botin virheestä). */
  removeGameStart(userId: string, day: string): void {
    this.db.prepare(`UPDATE daily_usage SET games = MAX(0, games - 1) WHERE user_id = ? AND day = ?`).run(userId, day);
  }

  recordRound(r: RoundRecord): void {
    this.db
      .prepare(
        `INSERT INTO rounds (user_id, guild_id, persona_id, product_id, outcome, price_eur, true_value_eur, score, weakness_found, turns_used, ended_at, challenge_day)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        r.userId,
        r.guildId,
        r.personaId,
        r.productId,
        r.outcome,
        r.priceEur,
        r.trueValueEur,
        r.score,
        r.weaknessFound ? 1 : 0,
        r.turnsUsed,
        r.endedAt,
        r.challengeDay ?? null,
      );
  }

  getUserStats(userId: string, guildId: string): UserStats {
    const totals = this.db
      .prepare(
        `SELECT COUNT(*) AS played,
                SUM(outcome = 'sold') AS sold,
                COALESCE(SUM(price_eur), 0) AS revenue,
                COALESCE(SUM(score), 0) AS total_score,
                COALESCE(MAX(score), 0) AS best_score,
                COALESCE(SUM(weakness_found), 0) AS weaknesses
         FROM rounds WHERE guild_id = ? AND user_id = ?`,
      )
      .get(guildId, userId) as Record<string, number | null>;

    const outcomeRows = this.db
      .prepare(`SELECT outcome, COUNT(*) AS n FROM rounds WHERE guild_id = ? AND user_id = ? GROUP BY outcome`)
      .all(guildId, userId) as { outcome: Outcome["type"]; n: number }[];

    const personaRows = this.db
      .prepare(
        `SELECT persona_id AS personaId, COUNT(*) AS played, SUM(outcome = 'sold') AS sold
         FROM rounds WHERE guild_id = ? AND user_id = ? GROUP BY persona_id ORDER BY played DESC, persona_id`,
      )
      .all(guildId, userId) as unknown as PersonaRecord[];

    const best = this.db
      .prepare(
        `SELECT product_id AS productId, persona_id AS personaId, price_eur AS priceEur, true_value_eur AS trueValueEur, score
         FROM rounds WHERE guild_id = ? AND user_id = ? AND outcome = 'sold'
         ORDER BY score DESC, price_eur DESC, id ASC LIMIT 1`,
      )
      .get(guildId, userId) as BestSale | undefined;

    return {
      played: Number(totals.played ?? 0),
      sold: Number(totals.sold ?? 0),
      totalRevenueEur: Number(totals.revenue ?? 0),
      totalScore: Number(totals.total_score ?? 0),
      bestScore: Number(totals.best_score ?? 0),
      weaknessesFound: Number(totals.weaknesses ?? 0),
      outcomes: Object.fromEntries(outcomeRows.map((r) => [r.outcome, Number(r.n)])),
      perPersona: personaRows.map((r) => ({ personaId: r.personaId, played: Number(r.played), sold: Number(r.sold ?? 0) })),
      bestSale: best ? { ...best } : null,
    };
  }

  /** Päivän haasteen tulokset tällä palvelimella: paras ensin, tasapisteissä aiemmin pelannut ensin. */
  challengeLeaderboard(guildId: string, day: string, limit = 10): ChallengeEntry[] {
    const rows = this.db
      .prepare(
        `SELECT user_id AS userId, score, outcome, price_eur AS priceEur FROM rounds
         WHERE guild_id = ? AND challenge_day = ? ORDER BY score DESC, ended_at ASC, id ASC LIMIT ?`,
      )
      .all(guildId, day, limit) as unknown as ChallengeEntry[];
    return rows.map((r) => ({ ...r, score: Number(r.score), priceEur: Number(r.priceEur) }));
  }

  /** Pelaajan tulos päivän haasteessa tällä palvelimella, tai null jos hän ei ole pelannut sitä. */
  challengeResult(userId: string, guildId: string, day: string): ChallengeEntry | null {
    const row = this.db
      .prepare(
        `SELECT user_id AS userId, score, outcome, price_eur AS priceEur FROM rounds
         WHERE guild_id = ? AND challenge_day = ? AND user_id = ? ORDER BY id ASC LIMIT 1`,
      )
      .get(guildId, day, userId) as ChallengeEntry | undefined;
    return row ? { ...row, score: Number(row.score), priceEur: Number(row.priceEur) } : null;
  }

  /** Pelaajan sija päivän haasteessa tällä palvelimella (1 = paras), tai null jos hän ei ole pelannut sitä. */
  challengeRank(userId: string, guildId: string, day: string): { rank: number; total: number } | null {
    const ids = this.db
      .prepare(`SELECT user_id AS userId FROM rounds WHERE guild_id = ? AND challenge_day = ? ORDER BY score DESC, ended_at ASC, id ASC`)
      .all(guildId, day) as { userId: string }[];
    const index = ids.findIndex((r) => r.userId === userId);
    return index < 0 ? null : { rank: index + 1, total: ids.length };
  }

  /** Kaikkien aikojen kokonaispisteet tällä palvelimella: paras ensin, tasapisteissä aiemmin aloittanut ensin. */
  allTimeLeaderboard(guildId: string, limit = 10): AllTimeEntry[] {
    const rows = this.db
      .prepare(
        `SELECT user_id AS userId, SUM(score) AS totalScore, SUM(outcome = 'sold') AS sold, COUNT(*) AS played
         FROM rounds WHERE guild_id = ? GROUP BY user_id ORDER BY totalScore DESC, MIN(id) ASC LIMIT ?`,
      )
      .all(guildId, limit) as unknown as AllTimeEntry[];
    return rows.map((r) => ({ userId: r.userId, totalScore: Number(r.totalScore), sold: Number(r.sold), played: Number(r.played) }));
  }

  /** Poistaa käyttäjän kaikki tiedot tältä palvelimelta. Palauttaa poistettujen rivien määrän. */
  deleteUser(userId: string, guildId: string): number {
    const result = this.db.prepare(`DELETE FROM rounds WHERE guild_id = ? AND user_id = ?`).run(guildId, userId);
    return Number(result.changes);
  }

  close(): void {
    this.db.close();
  }
}
