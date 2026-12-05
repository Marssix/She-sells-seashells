# Spec Delta

## MODIFIED Requirements

### Requirement: Komennot
Botin MUST tarjota komennot `/ping` ja `/kauppa` alikomennoilla `aloita [ostaja]`, `soita [ostaja]`, `haaste [ääni]`, `top [lista]`, `ostajat`, `stats [pelaaja]` ja `unohda vahvista`. Ostajavalinnat MUST muodostaa sisältötiedoston ostajista. Komentojen nimet MUST olla uniikkeja ja Discordin sääntöjen mukaisia.

#### Scenario: Ostajalista
- **WHEN** pelaaja käyttää komentoa `/kauppa ostajat`
- **THEN** botti näyttää vain pelaajalle kaikki ostajat vaikeustasoineen, budjettiluokkineen ja heikkousvihjeineen
