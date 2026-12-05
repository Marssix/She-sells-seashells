# Spec Delta

## Purpose
Päivän haaste antaa kaikille pelaajille saman tuotteen ja ostajan samana päivänä, jotta tuloksia voi verrata tulostaululla.

## ADDED Requirements

### Requirement: Sama haaste kaikille
Päivän haasteen tuote ja ostaja MUST määräytyä vain päivämäärästä (Suomen aikaa), joten ne ovat samat kaikilla palvelimilla koko päivän. Haaste vaihtuu keskiyöllä Suomen aikaa. Sisältötiedostojen muutos voi vaihtaa haasteen.

#### Scenario: Sama päivä
- **WHEN** kaksi pelaajaa eri palvelimilla aloittaa haasteen samana päivänä
- **THEN** kummankin tuote ja ostaja ovat samat

#### Scenario: Eri päivä
- **WHEN** haaste lasketaan kahdelle peräkkäiselle päivälle
- **THEN** haasteet voivat olla erilaiset, ja sama päivä antaa aina saman haasteen

### Requirement: Haasteen aloitus
`/kauppa haaste` MUST aloittaa pelin päivän haasteen tuotteella ja ostajalla. Valinnalla `ääni: True` peli on äänipeli samoin edellytyksin kuin `/kauppa soita`. Aloitusviesti ja ketjun ohje kertovat, että kyseessä on päivän haaste. Päiväraja koskee haastetta kuten muitakin pelejä.

#### Scenario: Tekstihaaste
- **WHEN** pelaaja käyttää komentoa `/kauppa haaste`
- **THEN** peli alkaa päivän haasteen tuotteella ja ostajalla, ja aloitusviestissä lukee "Päivän haaste"

### Requirement: Yksi yritys päivässä
Pelaaja MUST voida pelata päivän haasteen kerran päivässä per palvelin. Jokainen päättynyt haaste lasketaan yritykseksi, myös luovutus. Jos pelaaja on jo pelannut, botti kertoo vain hänelle tuloksen ja ohjaa tulostaululle.

#### Scenario: Toinen yritys
- **WHEN** pelaaja on jo pelannut tämän päivän haasteen tällä palvelimella ja yrittää uudelleen
- **THEN** peliä ei aloiteta, ja botti kertoo hänen pisteensä ja komennon `/kauppa top`

#### Scenario: Toinen palvelin
- **WHEN** pelaaja on pelannut haasteen palvelimella A ja aloittaa sen palvelimella B
- **THEN** peli alkaa

### Requirement: Sijoitus pelin jälkeen
Kun haaste päättyy, ketjuun MUST kertoa pelaajan sijoitus tämän päivän haasteessa tällä palvelimella muodossa "sija N/M".

#### Scenario: Toiseksi paras
- **WHEN** palvelimella on jo kaksi haastetulosta (300 ja 100 pistettä) ja pelaaja saa 200 pistettä
- **THEN** ketjussa kerrotaan sija 2/3
