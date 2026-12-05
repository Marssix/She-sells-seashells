# tester-bot Specification

## Purpose
Discord ei anna bottien käyttää toisten bottien slash-komentoja eikä nappeja. Sallitut testibotit (esim. [Terrified Tester](https://github.com/Marssix/Terrified-tester)) ohjaavat peliä tekstiviesteillä, jotta äänipeliä voi testata päästä päähän ilman ihmispelaajaa.

## Requirements
### Requirement: Sallitut testibotit
Bottien viestit MUST ohittaa, ellei lähettäjän tunnus ole asetuksessa `TESTER_BOT_IDS` (pilkuilla erotettu lista). Tyhjä asetus kytkee testibotit pois.

#### Scenario: Tuntematon botti
- **WHEN** botti, jota ei ole listalla, lähettää `!kauppa soita`
- **THEN** viesti ohitetaan

### Requirement: Aloitusviesti
Testibotin MUST voida aloittaa peli viestillä `!kauppa soita [ostaja]` (äänipeli) tai `!kauppa aloita [ostaja]` (tekstipeli). Komento ei välitä kirjainkoosta, ja ostaja on valinnainen. Tuntemattomasta ostajasta botti vastaa vaihtoehtojen listalla. Testibotti on pelin myyjä, ja peli alkaa samoin tarkistuksin kuin slash-komennolla, paitsi että päiväraja ei koske testibottia.

#### Scenario: Äänipeli Pirkolle
- **WHEN** sallittu testibotti lähettää `!kauppa soita pirkko`
- **THEN** äänipeli alkaa Pirkon kanssa testibotin äänikanavalla

#### Scenario: Muu viesti
- **WHEN** testibotti lähettää `!kauppa soita pirkko nyt heti`
- **THEN** peliä ei aloiteta

### Requirement: Lopetusviesti
Viesti `!kauppa lopeta` MUST lopettaa testibotin käynnissä olevan pelin luovutuksena ja vastata linkillä ketjuun. Jos peliä ei ole, botti vastaa, ettei testipeliä ole käynnissä.

#### Scenario: Lopetus
- **WHEN** testibotilla on peli käynnissä ja se lähettää `!kauppa lopeta`
- **THEN** peli päättyy tulokseen `gave_up` ja botti vastaa "Testipeli lopetettu"

### Requirement: Tarjouspäätös viestillä
Testibotin MUST voida vastata tarjoukseen pelin ketjussa viestillä `!kauppa hyväksy` tai `!kauppa hylkää`. Hyväksyntä vaatii voimassa olevan tarjouksen, ja hylkäys viimeisen tarjouksen tilan. Muuten botti kertoo syyn. Päätöstä ei käsitellä ostajan miettiessä, eikä muiden bottien päätöksiä käsitellä.

#### Scenario: Hyväksyntä ilman tarjousta
- **WHEN** testibotti lähettää `!kauppa hyväksy` eikä tarjousta ole
- **THEN** botti vastaa "Ei tarjousta hyväksyttäväksi."

#### Scenario: Hylkäys liian aikaisin
- **WHEN** tarjous on voimassa, mutta peli ei ole viimeisen tarjouksen tilassa
- **THEN** botti vastaa "Hylätä voi vain viimeisen tarjouksen."

### Requirement: Ihmiset voivat osallistua testipeliin
Testibotin pelissä kuka tahansa ihminen MUST voida kirjoittaa myyntipuhetta ketjuun ja käyttää nappeja (esim. Luovuta lopettaa testin). Ketjuun kerrotaan tästä testipelin alussa. Muut botit eivät saa ohjata testipeliä.

#### Scenario: Ihminen kirjoittaa testipeliin
- **WHEN** ihminen kirjoittaa testibotin peliketjuun
- **THEN** viesti käsitellään myyjän vuorona

#### Scenario: Ihminen luovuttaa testipelin
- **WHEN** ihminen painaa testipelissä Luovuta-nappia
- **THEN** peli päättyy tulokseen `gave_up`
