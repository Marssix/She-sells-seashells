# Proposal

## Why

Peli on nyt yksinpeli: jokainen saa satunnaisen tuotteen ja ostajan, eikä tuloksia voi verrata kavereiden kanssa. Kun kaikki pelaavat saman päivän tehtävän ja näkevät parhaat tulokset, pelistä tulee sosiaalinen ja pelaajilla on syy palata joka päivä.

## What Changes

- `/kauppa haaste [ääni]`: päivän haaste. Kaikki pelaajat kaikilla palvelimilla saavat samana päivänä saman tuotteen ja ostajan. Haasteen voi pelata kerran päivässä per palvelin.
- `/kauppa top [lista]`: palvelimen tulostaulu, joko päivän haasteen parhaat tai kaikkien aikojen kokonaispisteet. Tulostaulu mainitsee pelaajat, mutta ei lähetä heille ilmoitusta.
- Haasteen päätyttyä ketjuun kerrotaan pelaajan sijoitus päivän haasteessa.
- Tilastoihin tallennetaan, oliko kauppa päivän haaste (sarake `challenge_day`). Vanha tietokanta päivitetään automaattisesti.

## Capabilities

### New Capabilities
- `daily-challenge`: päivän haasteen valinta, yksi yritys päivässä ja sijoitus
- `leaderboard`: palvelimen tulostaulut

### Modified Capabilities
- `discord-game`: komentolistaan tulevat `haaste` ja `top`
- `player-stats`: tallennettu kauppa kertoo, oliko se päivän haaste

## Impact

- Koodi: `src/game/challenge.ts` (uusi), `src/db/stats.ts`, `src/bot/games.ts`, `src/bot/ui.ts`, `src/commands/kauppa.ts`.
- Tietokanta: uusi sarake `rounds.challenge_day` ja indeksi. Lisätään automaattisesti käynnistyksessä, eikä vanhoja tietoja menetetä.
- Komennot pitää rekisteröidä uudelleen: `npm run deploy-commands -- --global`.
- Tietosuoja: palvelimen jäsenet näkevät tulostaulusta muiden pelaajien pisteet (kuten jo nyt `/kauppa stats` -komennolla). `docs/PRIVACY.md` päivitetään. Uutta dataa ei kerätä, eikä mitään lähetetä uusiin paikkoihin.
- Päiväraja koskee myös haastetta.
