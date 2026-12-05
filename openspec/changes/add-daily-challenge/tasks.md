# Tasks

## 1. Haaste ja tietokanta

- [x] 1.1 `src/game/challenge.ts`: päivän haaste päivämäärästä (puhdas funktio)
- [x] 1.2 `src/db/stats.ts`: sarake `challenge_day` ja automaattinen päivitys, `challengeResult`, `challengeRank`, `challengeLeaderboard`, `allTimeLeaderboard`

## 2. Discord

- [x] 2.1 `GameManager`: haasteen aloitus (yksi yritys päivässä per palvelin), haastepäivä tilastoihin, sijoitus pelin jälkeen
- [x] 2.2 `/kauppa haaste [ääni]` ja `/kauppa top [lista]`, tulostaulun upotus ilman pingejä
- [x] 2.3 README ja `docs/PRIVACY.md`

## 3. Testit ja tarkistus

- [x] 3.1 Testit: haasteen valinta, tietokannan päivitys, tulostaulujen järjestys ja palvelinrajaus, sijoitus, tulostaulun upotus
- [x] 3.2 typecheck, lint, testit ja `openspec validate --all --strict`
