# Spec Delta

## Purpose
Tulostaulu näyttää palvelimen parhaat myyjät, joko päivän haasteessa tai kaikkien aikojen pisteissä.

## ADDED Requirements

### Requirement: Päivän haasteen tulostaulu
`/kauppa top` (tai `lista: haaste`) MUST näyttää tämän palvelimen kymmenen parasta tämän päivän haasteessa pisteiden mukaan. Tasapisteissä aiemmin pelannut on edellä. Riveillä näkyy sija, pelaaja, pisteet ja lopputulos (myyntihinta, jos myyty). Otsikossa kerrotaan haasteen tuote ja ostaja.

#### Scenario: Järjestys
- **WHEN** palvelimella on haastetulokset 120, 300 ja 120 pistettä
- **THEN** järjestys on 300, sitten aiemmin pelattu 120 ja viimeisenä myöhemmin pelattu 120

#### Scenario: Ei tuloksia
- **WHEN** kukaan ei ole vielä pelannut tämän päivän haastetta tällä palvelimella
- **THEN** botti kertoo, ettei tuloksia ole, ja neuvoo komennon `/kauppa haaste`

### Requirement: Kaikkien aikojen tulostaulu
`lista: kaikki` MUST näyttää tämän palvelimen kymmenen parasta kokonaispisteiden mukaan, ja jokaiselle myydyt ja pelatut kaupat sekä titteli.

#### Scenario: Kokonaispisteet
- **WHEN** pelaajalla A on kaksi kauppaa (100 ja 50 pistettä) ja pelaajalla B yksi (120 pistettä)
- **THEN** A on ensimmäinen 150 pisteellä ja B toinen 120 pisteellä

### Requirement: Ei ilmoituksia
Tulostaulu MUST näyttää pelaajat mainintoina, mutta MUST NOT lähettää heille ilmoitusta (ping). Tulostaulu näytetään julkisesti kanavalla.

#### Scenario: Maininta ilman pingiä
- **WHEN** tulostaulu lähetetään
- **THEN** viestin sallitut maininnat ovat tyhjät

### Requirement: Palvelimet erillään
Tulostaulu MUST näyttää vain tämän palvelimen kaupat.

#### Scenario: Toisen palvelimen tulos
- **WHEN** pelaaja on pelannut vain palvelimella A
- **THEN** hän ei näy palvelimen B tulostaululla
