# configuration Specification

## Purpose
Botti lukee asetuksensa ympäristömuuttujista (`.env`, `src/config.ts`) ja tarkistaa ne käynnistyksessä. Komennot rekisteröidään erillisellä skriptillä.

## Requirements
### Requirement: Pakolliset asetukset
`DISCORD_TOKEN` ja `DISCORD_CLIENT_ID` MUST olla asetettuja. Puuttuva tai virheellinen asetus MUST pysäyttää käynnistyksen virheellä, joka luettelee jokaisen ongelman ja viittaa tiedostoon `.env.example`. Tyhjä arvo tulkitaan puuttuvaksi.

#### Scenario: Token puuttuu
- **WHEN** `DISCORD_TOKEN` on tyhjä
- **THEN** botti ei käynnisty ja virhe kertoo, että `DISCORD_TOKEN` puuttuu

### Requirement: Oletusarvot
Valinnaisilla asetuksilla MUST olla oletukset: `DATABASE_PATH` = `data/kauppa.sqlite`, `DAILY_GAME_LIMIT` = 20, `TTS_PROVIDER` = `piper`, `STT_PROVIDER` = `whisper`, `SPEECH_URL` = `http://127.0.0.1:5005`, `AZURE_SPEECH_REGION` = `northeurope`, `ANTHROPIC_MODEL` = `claude-opus-5-5` ja `ANTHROPIC_EFFORT` = `low`.

#### Scenario: Minimiasetukset
- **WHEN** vain `DISCORD_TOKEN` ja `DISCORD_CLIENT_ID` on asetettu
- **THEN** botti käyttää yllä lueteltuja oletuksia

### Requirement: Tekoälyasetukset erikseen
Tekoälyasetukset (`ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`) MUST voida lukea ilman Discord-tunnuksia, jotta terminaalipeli (`npm run play`) toimii pelkällä API-avaimella. Puuttuvasta API-avaimesta botti varoittaa käynnistyksessä, mutta käynnistyy.

#### Scenario: Terminaalipeli
- **WHEN** Discord-tunnuksia ei ole asetettu ja ajetaan `npm run play`
- **THEN** tekoälyasetukset latautuvat oletuksineen

### Requirement: Luetteloasetukset
`LIMIT_EXEMPT_USER_IDS` ja `TESTER_BOT_IDS` MUST lukea pilkuilla erotettuina luetteloina, joista välilyönnit ja tyhjät poistetaan.

#### Scenario: Välilyönnit
- **WHEN** `TESTER_BOT_IDS=" 111 , ,222"`
- **THEN** sallitut testibotit ovat 111 ja 222

### Requirement: Komentojen rekisteröinti
`npm run deploy-commands` MUST rekisteröidä komennot vain palvelimelle `DISCORD_GUILD_ID` (näkyvät heti). Valitsimella `--global`, tai jos palvelinta ei ole asetettu, komennot rekisteröidään kaikille palvelimille, ja testipalvelimen omat kopiot poistetaan, etteivät komennot näy kahdesti.

#### Scenario: Globaali rekisteröinti
- **WHEN** ajetaan `npm run deploy-commands -- --global` ja `DISCORD_GUILD_ID` on asetettu
- **THEN** komennot rekisteröidään globaalisti ja testipalvelimen komennot tyhjennetään

### Requirement: Hallittu sammutus
SIGINT ja SIGTERM MUST katkaista Discord-yhteyden ja sulkea tietokannan ennen prosessin päättymistä.

#### Scenario: pm2 pysäyttää botin
- **WHEN** prosessi saa SIGTERM-signaalin
- **THEN** Discord-yhteys suljetaan, tietokanta suljetaan ja prosessi päättyy koodilla 0
