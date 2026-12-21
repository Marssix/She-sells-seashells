# Proposal

## Why

Simulaation myyjä on tähän asti toiminut pelkän ohjeen varassa, ja kielimalli on päättänyt itse, milloin hinta pyydetään, paljonko pyydetään ja milloin tarjous hyväksytään. Simulaatioissa se jätti rahaa pöydälle (myyty hinta mediaanina 7–16 % ostajan maksukyvystä), pyysi joskus satakertaisen hinnan ostajan maksukykyyn nähden ja menetti kauppoja, koska ei hyväksynyt tarjousta ajoissa. Ohjeen muuttaminen ei kerro, mikä päätös johti mihinkin, eikä tuotekohtaisia kokemuksia voi kirjata mihinkään.

Tavoite on myyjä, joka myy tuotteen mahdollisimman tehokkaasti, ja jonka päätöksenteko on luettavissa ja muokattavissa tuote kerrallaan.

## What Changes

- Jokaisella tuotteella on myyntipuu `content/myyntipuut/<tuote-id>.yaml`: myyntikulmat, hinnoittelu, ostajasäädöt ja päättelypuu (säännöt ylhäältä alas, ensimmäinen osuva valitaan). Kaikkia tuotteita koskevat ostajasäädöt ovat tiedostossa `_ostajat.yaml`. Yhteinen puu ja hinnoittelu ovat yhdessä luettavassa tiedostossa `_myyntilogiikka.yaml`, ja tuotetiedostoissa on vain tuotteen omat tiedot.
- Myyntipuu on hybridi: se päättää hyväksynnän ja hylkäyksen (ilman API-kutsua) sekä hinnan katon, ja vapaa myyjä puhuu saaden säännön taktiikan, kulman ja hintavinkin vinkkeinä. Ensimmäiset versiot, joissa puu ohjasi jokaista repliikkiä, myivät selvästi huonommin (50–58 % vs. 80 %).
- Hinta lasketaan arvioidusta maksukyvystä, jonka myyntipuu päättelee pelaajalle näkyvistä tiedoista: budjettiarvio, kiinnostus ja epäluulo.
- Myyntipuu käyttää vain pelaajalle näkyviä tietoja. Ostajasäädöt perustuvat esittelyyn, vihjeeseen ja aiempien pelien kokemukseen, eivät salaisiin heikkouksiin.
- Simulaatio: `npm run balance -- --myyntipuu`. Pelikertomuksissa näkyy, mikä sääntö valitsi kunkin siirron. Ilman valitsinta myyjä toimii kuten ennen, jotta tuloksia voi verrata.

## Capabilities

### New Capabilities
- `seller-playbook`: tuotekohtainen myyntipuu, sen tarkistus ja sitä seuraava myyjä

### Modified Capabilities

## Impact

- Koodi: `src/content/playbook.ts`, `src/ai/playbook-seller.ts` (uudet), `src/ai/seller.ts`, `src/sim/balance.ts`, `src/sim/report.ts`, `src/cli/balance.ts`.
- Sisältö: `content/myyntipuut/` (30 tuotetta, `_ostajat.yaml`, `README.md`).
- Oikea peli ei muutu: myyntipuu ohjaa vain simulaation myyjää. Tester-botti (`terrified-tester`) voi myöhemmin lukea samat tiedostot.
- Tietosuoja ei muutu.
