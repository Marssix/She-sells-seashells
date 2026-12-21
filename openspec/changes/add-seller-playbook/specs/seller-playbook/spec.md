# Spec Delta

## Purpose
Myyntipuu ohjaa simulaation myyjää tuotekohtaisella, ihmisen luettavalla päättelypuulla hybridinä: puu päättää hyväksynnän ja hinnan katon, vapaa myyjä puhuu,, jotta myyjän päätökset ovat tarkastettavia ja tuotekohtaisesti säädettäviä.

## ADDED Requirements

### Requirement: Tuotekohtainen tiedosto
Jokaisella tuotteella MUST olla myyntipuu tiedostossa `content/myyntipuut/<tuote-id>.yaml`. Tiedosto MUST sisältää myyntikulmat, ja se MAY sisältää ostajakohtaisia säätöjä. Kaikkia tuotteita koskevat ostajasäädöt MAY olla tiedostossa `content/myyntipuut/_ostajat.yaml`. Virheellinen tiedosto MUST pysäyttää simulaation ennen API-kutsuja.

#### Scenario: Tuntematon kulma
- **WHEN** säännön kulma ei ole tiedoston kulmissa eikä `vihje`
- **THEN** tiedosto hylätään ja virheilmoitus nimeää säännön ja kulman

#### Scenario: Oletussiirto puuttuu
- **WHEN** viimeisellä säännöllä on ehtoja
- **THEN** tiedosto hylätään

### Requirement: Yhteinen myyntilogiikka
Kaikille tuotteille yhteinen puu ja hinnoittelu MUST olla yhdessä kommentoidussa tiedostossa `content/myyntipuut/_myyntilogiikka.yaml`. Tuotetiedoston hinnoittelu MAY korvata yhteisen kenttä kerrallaan, ja tuotetiedoston oma puu MAY korvata yhteisen puun kokonaan.

#### Scenario: Tuotteella ei ole omaa puuta
- **WHEN** tuotetiedostossa on vain kulmat ja alin hinta
- **THEN** tuote käyttää yhteistä puuta ja yhteistä hinnoittelua omalla alimmalla hinnallaan

### Requirement: Päättely
Myyjä MUST käydä säännöt läpi ylhäältä alas ja valita ensimmäisen, jonka kaikki ehdot täyttyvät. Ostajasäätöjen säännöt MUST käydä läpi ennen puun sääntöjä, ja ostajasäätöjen ohittamat säännöt MUST jättää pois. Ehdot MUST perustua vain pelaajalle näkyviin tietoihin: mittarit, kärsivällisyys, tarjous, löydetty heikkous, vuoro, budjettiluokka ja keskustelu.

#### Scenario: Viimeinen tarjous
- **WHEN** ostajan kärsivällisyys on loppunut ja tarjous odottaa
- **THEN** oletuspuu hyväksyy tarjouksen ilman API-kutsua

#### Scenario: Ostajan oma sääntö
- **WHEN** ostajasäädöt ohittavat säännön "Epäluulo korkea"
- **THEN** sääntöä ei valita tämän ostajan kanssa

### Requirement: Hybridi
Hyväksyntä ja hylkäys MUST tehdä osuvan säännön mukaan ilman kielimallia. Muulloin siirron ja repliikin MUST päättää vapaa myyjä (`SELLER_SYSTEM_PROMPT`), jolle säännön taktiikka, myyntikulma, hintavinkki, ostajaohje ja tilakortin mittarit annetaan vinkkeinä.

#### Scenario: Puhevuoro
- **WHEN** osuva sääntö on "Kiinnostus kypsä"
- **THEN** vapaa myyjä saa vinkin sopivasta hinnasta ja kirjoittaa repliikin itse

### Requirement: Hinnan katto
Hinnan katto MUST olla `katto` × arvioitu maksukyky, kuitenkin vähintään `katto` × puolet budjettiarviosta ja vähintään `alin_eur`. Arvioitu maksukyky = budjettiarvio × kiinnostuskerroin × luottamuskerroin. Repliikin kattoa suuremmat hinnat MUST korvata katolla. Hintavinkki MUST NOT olla alle `alin_eur`:n eikä alle ostajan voimassa olevan tarjouksen.

#### Scenario: Liian kova pyyntö
- **WHEN** katto on 300 € ja vapaa myyjä pyytää "4 990 €"
- **THEN** repliikissä lukee "300 €"

### Requirement: Simulaatio
`npm run balance -- --myyntipuu` MUST käyttää myyntipuita niille tuotteille, joilla on myyntipuu, ja tavallista myyjää muille. Raportin MUST kertoa jokaisen myyjän siirron kohdalla sääntö, joka sen valitsi.

#### Scenario: Ilman valitsinta
- **WHEN** simulaatio ajetaan ilman `--myyntipuu`-valitsinta
- **THEN** myyjä toimii kuten ennen, eikä myyntipuita lueta
