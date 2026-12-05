# player-stats Specification

## Purpose
Pelitilastot (`src/db/stats.ts`) tallentavat päättyneet kaupat SQLite-tietokantaan palvelin- ja pelaajakohtaisesti, ja `/kauppa stats` näyttää ne.

## Requirements
### Requirement: Kaupan tallennus
Jokainen päättynyt peli MUST tallentaa yhtenä rivinä: pelaaja, palvelin, ostajan id, tuotteen id, lopputulos, myyntihinta (0, jos ei myyty), tuotteen todellinen arvo, pisteet, löytyikö heikkous, käytetyt vuorot ja päättymisaika. Pelien keskusteluja MUST NOT tallentaa.

#### Scenario: Myyty kauppa
- **WHEN** peli päättyy myyntiin 50 €:lla
- **THEN** tietokantaan tallentuu rivi, jonka lopputulos on `sold`, hinta 50 ja pisteet samat kuin tuloskortissa

### Requirement: Tilastojen yhteenveto
`/kauppa stats [pelaaja]` MUST näyttää pelaajan tilastot vain tältä palvelimelta: kaupat (myyty/pelattu ja prosentti), myynti yhteensä, kokonaispisteet ja paras tulos, paras kauppa, ostajakohtaiset tulokset, lopputulokset tyypeittäin, löydetyt heikkoudet ja titteli. Pelaajat ja palvelimet MUST pitää erillään.

#### Scenario: Uusi pelaaja
- **WHEN** pelaajalla ei ole kauppoja tällä palvelimella
- **THEN** botti kertoo, ettei kauppoja ole vielä, ja neuvoo aloittamaan

#### Scenario: Toinen palvelin
- **WHEN** pelaaja on pelannut vain palvelimella A ja katsoo tilastoja palvelimella B
- **THEN** tilastot ovat tyhjät

### Requirement: Tittelit
Pelaajan titteli MUST määräytyä kokonaispisteistä: alle 250 Kirpparimyyjä, 250 Torikauppias, 1000 Puhelinmyyjä, 2500 Kryptoprofeetta ja 5000 Myi Hiekkaa Saharaan. Tilastot kertovat, montako pistettä seuraavaan titteliin puuttuu.

#### Scenario: Seuraava titteli
- **WHEN** pelaajalla on 900 pistettä
- **THEN** titteli on Torikauppias ja seuraavaan titteliin (Puhelinmyyjä) puuttuu 100 pistettä

### Requirement: Omien tietojen poisto
`/kauppa unohda vahvista:True` MUST poistaa kaikki pyytäjän kaupat tältä palvelimelta ja kertoa vain hänelle, montako poistettiin. Ilman vahvistusta mitään MUST NOT poistaa. Muiden pelaajien ja muiden palvelimien tietoihin MUST NOT koskea.

#### Scenario: Ilman vahvistusta
- **WHEN** pelaaja käyttää `/kauppa unohda vahvista:False`
- **THEN** mitään ei poisteta ja botti kertoo, miten poisto vahvistetaan

#### Scenario: Poisto
- **WHEN** pelaajalla on 3 kauppaa tällä palvelimella ja 2 toisella, ja hän vahvistaa poiston
- **THEN** 3 kauppaa poistetaan ja toisen palvelimen 2 kauppaa säilyvät

### Requirement: Tietokanta
Tilastot MUST tallentaa paikalliseen SQLite-tiedostoon (`DATABASE_PATH`, oletus `data/kauppa.sqlite`), jonka kansio luodaan tarvittaessa. Tietokanta MUST sulkea, kun botti sammuu.

#### Scenario: Kansio puuttuu
- **WHEN** botti käynnistyy eikä kansiota `data/` ole
- **THEN** kansio ja tietokanta luodaan
