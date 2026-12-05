# Spec Delta

## Purpose
Tasapainosimulaattori pelaa pelejä tekoälymyyjällä oikeaa tekoälyostajaa ja pelimoottoria vastaan ilman Discordia, ja raportoi ostajakohtaiset tulokset sääntöjen ja ostajien säätämistä varten.

## ADDED Requirements

### Requirement: Simuloitu peli
Simulaattorin MUST pelata peli samalla pelimoottorilla ja ostajalla kuin oikea peli. Myyjä vuorottelee ostajan kanssa, kunnes peli päättyy. Viimeisen tarjouksen tilassa myyjä hyväksyy tai hylkää tarjouksen. Jos peli ei ole päättynyt, kun vuorot ovat loppuneet, simulaattori luovuttaa.

#### Scenario: Kauppa syntyy
- **WHEN** ostaja tekee tarjouksen ja myyjä hyväksyy sen
- **THEN** pelin tulos on `sold` tarjouksen hinnalla

#### Scenario: Viimeinen tarjous
- **WHEN** ostajan kärsivällisyys loppuu ja tarjous on voimassa
- **THEN** myyjä hyväksyy tai hylkää sen, ja peli päättyy

### Requirement: Myyjä näkee vain julkiset tiedot
Tekoälymyyjälle MUST NOT näyttää ostajan salaista heikkoutta, taustaa eikä mittarien arvoja. Myyjä näkee tuotteen, ostajan julkisen esittelyn, heikkousvihjeen, keskustelun ja voimassa olevan tarjouksen, eli saman kuin pelaaja.

#### Scenario: Salainen heikkous
- **WHEN** myyjän pyyntö rakennetaan
- **THEN** pyynnössä on heikkousvihje mutta ei ostajan salaista heikkoutta eikä taustaa

### Requirement: Myyjän siirron korjaus
Myyjän siirto MUST korjata, jos peli ei hyväksyisi sitä: tyhjä puhe saa oletuslauseen, hyväksyntä ilman tarjousta ja hylkäys ilman viimeistä tarjousta muuttuvat puheeksi. Viimeisen tarjouksen tilassa puhe muuttuu hyväksynnäksi.

#### Scenario: Hylkäys liian aikaisin
- **WHEN** myyjä haluaa hylätä, mutta tarjous ei ole viimeinen
- **THEN** myyjä puhuu

#### Scenario: Puhe viimeisen tarjouksen aikana
- **WHEN** peli on viimeisen tarjouksen tilassa ja myyjä haluaa puhua
- **THEN** myyjä hyväksyy tarjouksen

### Requirement: Vertailukelpoiset tuotteet
Jokaiselle ostajalle MUST pelata samat tuotteet samassa järjestyksessä, jotta ostajien tulokset ovat vertailukelpoisia.

#### Scenario: Kaksi ostajaa
- **WHEN** simuloidaan 3 peliä Pirkolle ja Jarmolle
- **THEN** kumpikin pelaa samat 3 tuotetta

### Requirement: Raportti ostajittain
Simulaattorin MUST raportoida jokaisesta ostajasta: pelien määrä, myyntiprosentti, myytyjen keskihinta ja ylihinnan mediaani, keskipisteet kaikista peleistä, keskimäärin käytetyt vuorot, heikkouden löytymisprosentti ja lopputulokset tyypeittäin. Lisäksi raportoidaan kaikkien pelien yhteenveto ja käytetyt tokenit. Raportti tallennetaan Markdown- ja JSON-tiedostona kansioon `reports/`.

#### Scenario: Yhteenveto
- **WHEN** Pirkolle pelataan 4 peliä, joista 2 myydään hintaan 10 € ja 30 €
- **THEN** Pirkon myyntiprosentti on 50 ja myytyjen keskihinta 20 €

### Requirement: Virhe ei pysäytä ajoa
Jos yksittäinen peli epäonnistuu API-virheen takia, simulaattorin MUST kirjata pelin virheeksi ja jatkaa muita pelejä. Virhepelit näytetään raportissa erikseen eikä niitä lasketa tuloksiin.

#### Scenario: Ostaja ei vastaa
- **WHEN** yhden pelin ostajan kutsu epäonnistuu
- **THEN** peli merkitään virheeksi ja muut pelit pelataan loppuun

### Requirement: Kulut hyväksytään ennen ajoa
Ilman valitsinta `--aja` simulaattori MUST NOT kutsua API:a. Se näyttää pelien määrän, ostajat, mallit ja API-kutsujen enimmäismäärän.

#### Scenario: Kuiva ajo
- **WHEN** ajetaan `npm run balance -- --pelit 10`
- **THEN** työkalu näyttää suunnitelman ja lopettaa tekemättä yhtään API-kutsua
