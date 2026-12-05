# daily-limit Specification

## Purpose
Päiväraja suojaa botin ylläpitäjää tekoälyn käyttökuluilta rajaamalla, montako peliä yksi käyttäjä voi aloittaa vuorokaudessa kaikilla palvelimilla yhteensä.

## Requirements
### Requirement: Pelien enimmäismäärä
Jokainen käyttäjä MUST voida aloittaa enintään `DAILY_GAME_LIMIT` peliä (oletus 20) vuorokaudessa kaikilla palvelimilla yhteensä. Rajan täyttyessä botti kertoo vain pelaajalle rajan ja että se nollautuu keskiyöllä Suomen aikaa. Arvo 0 kytkee rajan pois.

#### Scenario: Raja täynnä
- **WHEN** käyttäjä on aloittanut tänään 20 peliä ja raja on 20
- **THEN** uutta peliä ei aloiteta ja käyttäjä näkee viestin, jossa on raja ja nollautumisaika

#### Scenario: Raja pois päältä
- **WHEN** `DAILY_GAME_LIMIT=0`
- **THEN** pelejä ei lasketa eikä rajoiteta

### Requirement: Vuorokausi Suomen ajassa
Vuorokauden MUST vaihtua keskiyöllä Suomen aikaa (Europe/Helsinki), ei UTC:ssä. Vain kuluvan päivän laskurit säilytetään: vanhemmat poistetaan käynnistyksessä ja aina uutta peliä kirjattaessa.

#### Scenario: Keskiyö
- **WHEN** kello on 23.30 UTC kesäaikaan
- **THEN** päivämäärä on jo seuraava päivä Suomen aikaa

### Requirement: Vapautetut käyttäjät
Rajaa MUST NOT soveltaa käyttäjiin, jotka on lueteltu asetuksessa `LIMIT_EXEMPT_USER_IDS`, eikä sallittuihin testibotteihin (`TESTER_BOT_IDS`).

#### Scenario: Ylläpitäjä testaa
- **WHEN** vapautettu käyttäjä aloittaa 25. pelin päivän aikana
- **THEN** peli alkaa

### Requirement: Botin virhe ei kuluta rajaa
Jos pelin aloitus epäonnistuu kesken botin virheen takia, kirjattu aloitus MUST perua. Laskuri MUST NOT mennä negatiiviseksi.

#### Scenario: Ketjun luonti epäonnistuu
- **WHEN** aloitus kirjataan ja ketjun luonti heittää virheen
- **THEN** käyttäjän päivän laskuri on sama kuin ennen yritystä

### Requirement: Laskurin näyttäminen
Kun raja on käytössä, peliketjuun MUST kertoa pelaajalle päivän kauppojen määrä ja raja muodossa "Tämän päivän kaupat: N/raja".

#### Scenario: Kolmas peli
- **WHEN** pelaaja aloittaa päivän kolmannen pelin ja raja on 20
- **THEN** ketjussa lukee "Tämän päivän kaupat: 3/20"
