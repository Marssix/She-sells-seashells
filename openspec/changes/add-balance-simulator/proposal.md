# Proposal

## Why

Pelin säännöt (`RULES` tiedostossa `engine.ts`) ja ostajien arvot (`content/personas.yaml`) on säädetty muutaman käsin pelatun pelin perusteella. Ei tiedetä, onko jokin ostaja liian helppo tai mahdoton, onko kiinnostusraja 40 oikea tai kuinka usein heikkous löytyy. Äänipelien pelaaminen Terrified Testerillä on hidasta: yksi peli kestää minuutteja ja vaatii Discordin. Tarvitaan nopea tapa pelata kymmeniä pelejä ja saada niistä luvut.

## What Changes

- Uusi komentorivityökalu `npm run balance`, joka pelaa tekoälymyyjällä (Claude) pelejä oikeaa Claude-ostajaa vastaan ilman Discordia ja ääntä, samalla pelimoottorilla kuin oikeat pelit.
- Työkalu raportoi ostajittain: myyntiprosentin, keskihinnan ja ylihinnan, keskipisteet, käytetyt vuorot, heikkouden löytymisen ja lopputulokset, sekä käytetyt tokenit.
- Työkalu ei käytä API:a ilman erillistä vahvistusta (`--aja`): ilman sitä se näyttää vain suunnitelman ja enimmäismäärän API-kutsuja.
- Uusi moduuli `src/ai/seller.ts` (tekoälymyyjä), joka näkee vain sen, minkä pelaajakin näkee.
- Raportit tallennetaan kansioon `reports/`, joka ei ole gitissä.
- Raportti on tarkastettava: jokaisesta siirrosta kirjataan Clauden ehdotus, moottorin tapahtumat ja mittarit. Raporttikansiossa on pelikertomukset, myyjän repliikit TSV-taulukkona ja käsikirjoitus (myyjän ja ostajien ohjeet). Vanhan ajon JSON-tiedostosta voi rakentaa raportin ilman API-kutsuja (`--raportti`).
- Prosessi, tarkastusohje ja simulaation vinoumat: `docs/SIMULATION.md`.

## Capabilities

### New Capabilities
- `balance-simulator`: pelien simulointi tekoälymyyjällä ja tasapainoraportti

### Modified Capabilities

## Impact

- Uudet tiedostot: `src/ai/seller.ts`, `src/sim/balance.ts`, `src/sim/report.ts`, `src/cli/balance.ts`, `tests/balance.test.ts`, `tests/balance-report.test.ts`, `docs/SIMULATION.md`.
- `package.json`: skripti `balance`. `.gitignore`: `reports/`.
- Ei muutoksia peliin, Discord-botiin eikä tietosuojaan: simulaatio ei käsittele pelaajien dataa. Anthropicille lähtee vain simuloitu keskustelu. Raportin käsikirjoituksessa on ostajien salaiset heikkoudet, joten `reports/` pysyy poissa gitistä.
- Ajo maksaa API-krediittejä: ylläpitäjä hyväksyy ajon koon ennen ajoa.
- Ympäristömuuttujat: käyttää olemassa olevia `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` ja `ANTHROPIC_EFFORT`.
