# game-content Specification

## Purpose
Ostajat ja tuotteet ovat YAML-tiedostoissa `content/personas.yaml` ja `content/products.yaml`. `src/content/loader.ts` lukee ja tarkistaa ne käynnistyksessä, jotta kirjoitusvirhe ei kaada peliä kesken.

## Requirements
### Requirement: Sisältökansio
Sisältö MUST lukea kansiosta `content/` projektin juuresta, tai kansiosta, jonka ympäristömuuttuja `CONTENT_DIR` kertoo.

#### Scenario: Oma kansio
- **WHEN** `CONTENT_DIR` osoittaa toiseen kansioon
- **THEN** ostajat ja tuotteet luetaan sieltä

### Requirement: Ostajan kentät
Jokaisella ostajalla MUST olla: `id` (a-z, 0-9, -), nimi, ikä 1–120, emoji, julkinen kuvaus, piilotettu tausta, puhetyyli, salainen heikkous, heikkousvihje, heikkouden aihe, budjetti (> 0 €), vaikeustaso 1–3, lähtökiinnostus ja -epäluulo 0–100, kärsivällisyys 1–30 vuoroa, tervehdys ja äänen kuvaus.

#### Scenario: Kärsivällisyys liian suuri
- **WHEN** ostajan kärsivällisyys on 40 vuoroa
- **THEN** botti ei käynnisty ja virhe kertoo kentän polun

### Requirement: Ostajan äänet
Jokaisella ostajalla MUST olla ääni kolmelle palvelulle:
- Azure: `fi-FI-SelmaNeural`, `fi-FI-NooraNeural` tai `fi-FI-HarriNeural`, sävelkorkeus ja tempo muodossa `+5%`.
- Piper: `lengthScale` 0,5–2 ja `pitch` 0,6–1,6.
- F5: `ref` (referenssiäänen nimi) ja `speed` 0,6–1,6.

#### Scenario: Tuntematon Azure-ääni
- **WHEN** ostajan Azure-ääni on `en-US-JennyNeural`
- **THEN** botti ei käynnisty ja virhe kertoo kentän polun

### Requirement: Tuotteen kentät
Jokaisella tuotteella MUST olla `id`, nimi, kuvaus, todellinen arvo (≥ 0 €) ja absurdiustaso 1–3.

#### Scenario: Virheellinen absurdius
- **WHEN** tuotteen absurdius on 4
- **THEN** virhe kertoo polun, esim. `products.12.absurdity`

### Requirement: Uniikit tunnisteet
Ostajien ja tuotteiden `id`:iden MUST olla uniikkeja omassa tiedostossaan. Olemassa olevan `id`:n vaihtaminen rikkoo tilastot, koska `id` tallentuu niihin.

#### Scenario: Sama id kahdesti
- **WHEN** kahdella tuotteella on sama `id`
- **THEN** botti ei käynnisty ja virhe kertoo, että id on jo käytössä

### Requirement: Ostajien määrä
Ostajia MUST olla 1–25, koska Discord sallii komennon valintalistassa enintään 25 vaihtoehtoa. Tuotteita MUST olla vähintään yksi.

#### Scenario: Liikaa ostajia
- **WHEN** ostajia on 26
- **THEN** botti ei käynnisty

### Requirement: Selkeät virheet
Virheellisen tai puuttuvan sisältötiedoston MUST pysäyttää käynnistys virheellä, joka kertoo tiedoston, jokaisen virheellisen kentän polun ja syyn.

#### Scenario: Tiedosto puuttuu
- **WHEN** `products.yaml` puuttuu
- **THEN** virhe kertoo, ettei tiedostoa voitu lukea, ja nimeää tiedoston
