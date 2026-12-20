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
Tekoälymyyjälle MUST NOT näyttää ostajan salaista heikkoutta, taustaa eikä mittarien arvoja. Myyjä näkee tuotteen ja sen todellisen arvon, ostajan julkisen esittelyn, heikkousvihjeen, keskustelun ja voimassa olevan tarjouksen, eli saman kuin pelaaja.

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
Simulaattorin MUST raportoida jokaisesta ostajasta: pelien määrä, myyntiprosentti, myytyjen keskihinta ja ylihinnan mediaani, keskipisteet kaikista peleistä, keskimäärin käytetyt vuorot, heikkouden löytymisprosentti ja lopputulokset tyypeittäin. Lisäksi raportoidaan kaikkien pelien yhteenveto ja käytetyt tokenit. Raportti tallennetaan ajokohtaiseen kansioon `reports/`-kansion alle.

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

### Requirement: Siirtojen kirjaus
Simulaattorin MUST kirjata jokaisesta myyjän siirrosta myyjän siirron ja tekstin, alkuperäisen siirron jos peli korjasi sen, ostajan ehdotuksen sellaisenaan, moottorin tapahtumat ja pelin mittarit siirron jälkeen enimmäishinta mukaan lukien. Lisäksi kirjataan pelin alkutila. Virhe kirjataan siihen siirtoon, jossa se tapahtui.

#### Scenario: Moottori rajaa ehdotuksen
- **WHEN** ostaja ehdottaa kiinnostukseen +50 ja moottori toteuttaa pienemmän muutoksen
- **THEN** siirron kirjauksessa on sekä ehdotus +50 että kiinnostus siirron jälkeen

#### Scenario: Korjattu siirto
- **WHEN** myyjä yrittää hylätä tarjouksen, joka ei ole viimeinen
- **THEN** kirjauksessa siirto on puhu ja alkuperäinen siirto on hylkää

### Requirement: Tarkastettava raportti
Raporttikansiossa MUST olla yhteenveto ja pelien hakemisto, jokaisesta pelistä oma kertomus siirto siirrolta, myyjän siirrot taulukkona yksi rivi per siirto, käsikirjoitus eli myyjän ja ostajien ohjeet sellaisina kuin ne ajossa olivat, sekä kaikki data JSON-tiedostona. Taulukon tekstikentissä ei saa olla sarkaimia eikä rivinvaihtoja.

#### Scenario: Pelikertomus
- **WHEN** peli on pelattu
- **THEN** sen kertomuksessa on jokaisen siirron myyjän repliikki, ostajan vastaus, mittarien muutos ja moottorin tapahtumat

#### Scenario: Repliikkitaulukko
- **WHEN** myyjän repliikissä on sarkain
- **THEN** taulukon rivillä on yhtä monta saraketta kuin otsikossa

### Requirement: Myyjän repliikin pituus
Simulaattorin MUST lyhentää yli 160 merkin myyjän repliikki viimeiseen kokonaiseen lauseeseen rajan sisällä, tai sanan rajalta, jos lausetta ei mahdu, ja kirjata lyhennys ja alkuperäinen pituus raporttiin.

#### Scenario: Pitkä repliikki
- **WHEN** myyjän repliikki on 190 merkkiä ja siinä on lauseen loppu ennen 160:tä merkkiä
- **THEN** ostaja saa repliikin siihen lauseeseen asti, ja pelikertomuksessa lukee "lyhennetty 190 → n merkkiin"

### Requirement: Tuotekierron valinta
Valitsimella `--siemen N` simulaattorin MUST arpoa tuotekierron siemenellä N (oletus 1), ja valitsimella `--tuotteet` vain annetuista tuotteista. Tuntematon tuote MUST lopettaa ajon ennen API-kutsuja. Siemen ja tuotteet MUST tallentua raporttiin.

#### Scenario: Eri siemen
- **WHEN** ajetaan siemenillä 1 ja 7
- **THEN** tuotteet ovat eri, ja sama siemen antaa aina samat tuotteet

### Requirement: Keskustelun kehityksen kaaviot
Raporttikansiossa MUST olla jokaisesta siirtokirjatusta pelistä kaavio, jossa näkyvät kiinnostus ja epäluulo siirroittain moottorin rajoineen, tapahtumat sekä hinnat, ja yhteenvetokaavio kiinnostuksesta ostajittain. Peleistä ilman siirtokirjausta MUST NOT tulla kaaviota eikä linkkiä siihen.

#### Scenario: Siirtokirjattu peli
- **WHEN** raportti rakennetaan pelistä, jossa on siirtokirjaus
- **THEN** pelin kertomus näyttää kaavion ja README yhteenvetokaavion

#### Scenario: Vanha ajo
- **WHEN** raportti rakennetaan ajosta ilman siirtokirjausta
- **THEN** kaavioita ei tule eikä raportti viittaa niihin

### Requirement: Vanhan ajon raportti
Valitsimella `--raportti <json>` simulaattorin MUST rakentaa raporttikansion aiemman ajon JSON-tiedostosta kutsumatta API:a. Jos vanhasta ajosta puuttuu siirtojen kirjaus, kertomukseen tulee pelkkä keskustelu. Jos ohjeet puuttuvat, käsikirjoitukseen tulevat nykyiset ohjeet ja varoitus.

#### Scenario: Vanha raportti
- **WHEN** raportti rakennetaan JSON-tiedostosta, jossa ei ole siirtoja eikä ohjeita
- **THEN** pelikertomuksessa on keskustelu ja käsikirjoituksessa varoitus, että ohjeet ovat nykyiset

### Requirement: Myyjä hinnoittelee ostajan mukaan
Tekoälymyyjän ohjeen MUST kieltää pyytämästä tuotteen todellista arvoa, panttia tai ostohintaa ja tarjoamasta itse hintaa, joka on ostajan tarjousta tai tuotteen todellista arvoa pienempi. Viimeisen tarjouksen myyjä hylkää vain, jos se on todellista arvoa pienempi.

Ohjeen MUST myös käskeä arvioimaan hinta ostajan varallisuuden ja kiinnostuksen mukaan eikä tuotteen arvosta, ja olemaan laskematta hintaa, jos ostaja suostuu helposti.

#### Scenario: Pantillinen tuote
- **WHEN** tuotteen kuvauksessa on panttiarvo
- **THEN** myyjän ohje kieltää käyttämästä panttia hinnan perusteena
