# Spec Delta

## MODIFIED Requirements

### Requirement: Kaupan tallennus
Jokainen päättynyt peli MUST tallentaa yhtenä rivinä: pelaaja, palvelin, ostajan id, tuotteen id, lopputulos, myyntihinta (0, jos ei myyty), tuotteen todellinen arvo, pisteet, löytyikö heikkous, käytetyt vuorot, päättymisaika ja päivän haasteen päivä (tyhjä, jos kauppa ei ollut haaste). Pelien keskusteluja MUST NOT tallentaa.

#### Scenario: Myyty kauppa
- **WHEN** peli päättyy myyntiin 50 €:lla
- **THEN** tietokantaan tallentuu rivi, jonka lopputulos on `sold`, hinta 50 ja pisteet samat kuin tuloskortissa

#### Scenario: Päivän haaste
- **WHEN** päivän haaste päättyy 5.12.2026
- **THEN** tallennetun rivin haastepäivä on `2026-12-05`

#### Scenario: Vanha tietokanta
- **WHEN** botti käynnistyy tietokannalla, jossa haastepäivän saraketta ei ole
- **THEN** sarake lisätään eikä vanhoja kauppoja menetetä
