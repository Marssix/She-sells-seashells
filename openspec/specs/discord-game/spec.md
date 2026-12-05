# discord-game Specification

## Purpose
Discord-käyttöliittymä (`src/bot/`, `src/commands/`): slash-komennot, peliketjut, tilakortti, napit ja pelien elinkaari palvelimella.

## Requirements
### Requirement: Komennot
Botin MUST tarjota komennot `/ping` ja `/kauppa` alikomennoilla `aloita [ostaja]`, `soita [ostaja]`, `ostajat`, `stats [pelaaja]` ja `unohda vahvista`. Ostajavalinnat MUST muodostaa sisältötiedoston ostajista. Komentojen nimet MUST olla uniikkeja ja Discordin sääntöjen mukaisia.

#### Scenario: Ostajalista
- **WHEN** pelaaja käyttää komentoa `/kauppa ostajat`
- **THEN** botti näyttää vain pelaajalle kaikki ostajat vaikeustasoineen, budjettiluokkineen ja heikkousvihjeineen

### Requirement: Pelin aloitus
Pelin MUST voida aloittaa vain tavallisella tekstikanavalla. Jokaisella pelaajalla MUST olla enintään yksi käynnissä oleva peli. Aloitus valitsee pyydetyn tai satunnaisen ostajan ja satunnaisen tuotteen, lähettää julkisen aloitusviestin ja avaa siitä ketjun, jonka nimi alkaa `🛒 `. Ketjuun lähetetään tilakortti, ostajan tervehdys ja ohje.

#### Scenario: Toinen peli samaan aikaan
- **WHEN** pelaajalla on peli käynnissä ja hän aloittaa uuden
- **THEN** botti kertoo vain pelaajalle linkin käynnissä olevaan peliin eikä aloita uutta

#### Scenario: Väärä kanava
- **WHEN** pelaaja aloittaa pelin ketjussa tai yksityisviestissä
- **THEN** botti pyytää vain pelaajalle aloittamaan tavallisella tekstikanavalla

### Requirement: Äänipelin aloitus
`/kauppa soita` MUST vaatia, että puhesynteesi on käytössä, pelaaja on äänikanavalla, palvelimella ei ole toista äänipeliä ja botilla on oikeus liittyä ja puhua kanavalla. Virheestä kerrotaan vain pelaajalle ennen kuin mitään luodaan. Jos liittyminen epäonnistuu, peli jatkuu tekstinä ja palvelimen äänilukko vapautetaan.

#### Scenario: Ei äänikanavalla
- **WHEN** pelaaja käyttää `/kauppa soita` olematta äänikanavalla
- **THEN** botti pyytää liittymään ensin äänikanavalle eikä aloita peliä

#### Scenario: Palvelimella on jo äänipeli
- **WHEN** palvelimella on äänipeli käynnissä ja toinen pelaaja käyttää `/kauppa soita`
- **THEN** botti kertoo, että äänipeli on jo käynnissä, ja ehdottaa tekstipeliä

### Requirement: Myyjän vuorot ketjussa
Ketjun viesti MUST käsitellä myyjän vuorona vain, jos kirjoittaja saa ohjata peliä (myyjä itse, tai testibotin pelissä kuka tahansa ihminen). Muiden viestit MUST ohittaa. Ostajan miettiessä tullut viesti saa reaktion ⏳ eikä kuluta vuoroa. Viimeisen tarjouksen aikana viestiin vastataan, että tarjous ratkaistaan napeilla.

#### Scenario: Toisen pelaajan viesti
- **WHEN** joku muu kuin myyjä kirjoittaa tavallisen pelaajan peliketjuun
- **THEN** viesti ei vaikuta peliin

#### Scenario: Ostaja miettii
- **WHEN** myyjä kirjoittaa, kun ostaja ei ole vielä vastannut
- **THEN** viesti saa reaktion ⏳ eikä sitä käsitellä vuorona

### Requirement: Ostajan vastaus ketjussa
Jokaisen vuoron jälkeen botin MUST lähettää ostajan repliikki tunne-emojin kanssa, selittää näkymättömät tapahtumat (heikkous löytyi, tarjous, rajattu tarjous, viimeinen tarjous) ja päivittää tilakortti ja napit. Jos ostaja ei vastaa, botin MUST kertoa syy ja että viesti ei kuluttanut vuoroa.

#### Scenario: Tarjous
- **WHEN** ostaja tekee tarjouksen 25 €
- **THEN** ketjussa kerrotaan tarjouksesta ja tilakorttiin tulee nappi "Hyväksy 25 €"

#### Scenario: Ostaja ei vastaa
- **WHEN** Claude-kutsu epäonnistuu
- **THEN** botti kertoo selkokielisen syyn ja että viesti ei kuluttanut vuoroa

### Requirement: Napit
Tilakortissa MUST olla nappi "Hyväksy" aina, kun tarjous on voimassa, viimeisen tarjouksen aikana nappi "Hylkää", ja muuten nappi "Luovuta". Päättyneessä pelissä nappeja ei ole. Vain peliä ohjaamaan oikeutettu käyttäjä saa käyttää nappeja, ja nappeja MUST NOT käsitellä ostajan miettiessä.

#### Scenario: Viimeinen tarjous
- **WHEN** tila on `final_offer` ja tarjous on 30 €
- **THEN** napit ovat "Hyväksy 30 €" ja "Hylkää"

#### Scenario: Väärä käyttäjä
- **WHEN** joku muu kuin myyjä painaa nappia tavallisessa pelissä
- **THEN** botti kertoo vain hänelle, että napit ovat vain myyjälle

### Requirement: Pelin päättyminen
Kun peli päättyy, botin MUST päivittää tilakortti, tallentaa tilastot, lähettää tuloskortti (myyntihinta, todellinen arvo, ylihinta ja pisteiden erittely, tai myymättömässä pelissä heikkous, jos sitä ei löydetty), poistua äänikanavalta repliikin soitua ja arkistoida ketju minuutin kuluttua. Tilastojen tallennusvirhe MUST NOT kaataa peliä.

#### Scenario: Kauppa syntyy
- **WHEN** myyjä hyväksyy tarjouksen
- **THEN** ketjuun tulee tuloskortti "KAUPAT TEHTY!" pisteineen ja ketju arkistoidaan minuutin kuluttua

### Requirement: Aikakatkaisu
Jos myyjä ei kirjoita eikä puhu 10 minuuttiin, pelin MUST päättyä aikakatkaisuun, ellei ostaja ole juuri miettimässä vastausta.

#### Scenario: Myyjä lähti
- **WHEN** viimeisestä myyjän vuorosta on kulunut 10 minuuttia
- **THEN** peli päättyy tulokseen `timeout`

### Requirement: Katkenneet pelit
Pelitila on vain muistissa. Kun botin luomaan peliketjuun (omistaja botti, nimi alkaa `🛒 `) kirjoitetaan eikä peliä ole muistissa, botin MUST kertoa kerran ketjua kohden, ettei peli ole enää käynnissä ja miten aloitetaan uusi. Muihin ketjuihin ja kanaviin MUST NOT reagoida.

#### Scenario: Uudelleenkäynnistyksen jälkeen
- **WHEN** botti on käynnistynyt uudelleen ja pelaaja kirjoittaa vanhaan peliketjuun kahdesti
- **THEN** botti vastaa ilmoituksella vain ensimmäiseen viestiin

### Requirement: Vikasietoisuus
Yksittäinen virhe viestin, napin tai komennon käsittelyssä MUST NOT kaataa bottia. Komennon virheestä pelaaja saa yleisen virheilmoituksen. Käsittelemätön lupausvirhe kirjataan ja botti jatkaa. Synkroninen kaatava virhe sulkee tietokannan ja lopettaa prosessin, jolloin pm2 käynnistää sen uudelleen.

#### Scenario: Komento epäonnistuu
- **WHEN** komennon käsittely heittää virheen
- **THEN** pelaaja saa vain itselleen viestin "Hups, kauppias kompastui. Yritä uudelleen."
