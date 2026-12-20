# Spec Delta

## ADDED Requirements

### Requirement: Heikkouden tunnistus
Järjestelmäpromptin MUST ohjeistaa ostajaa merkitsemään heikkouden osutuksi vain, kun myyjän repliikin pääasiallinen myyntiperuste vetoaa suoraan ja nimenomaisesti heikkouden aiheeseen, vaikka ostaja ei olisi vielä vakuuttunut. Ohimennen mainittu sana tai yleinen kohteliaisuus MUST NOT riittää.

#### Scenario: Ohje promptissa
- **WHEN** järjestelmäprompti rakennetaan
- **THEN** se sisältää heikkouden aiheen ja ohjeen, ettei ohimennen mainittu sana tai yleinen kohteliaisuus riitä

#### Scenario: Simulaatio
- **WHEN** tasapainosimulaatio ajetaan 10 pelillä per ostaja
- **THEN** heikkous löytyy selvästi harvemmin kuin ennen muutosta (84 %)

### Requirement: Sanat vastaavat sallittuja toimintoja
`<pelitila>`-lohkon MUST kertoa, saako ostaja tehdä tarjouksia ja saako hän lähteä, samoilla ehdoilla kuin moottori. Järjestelmäpromptin MUST kieltää ostajaa nimeämästä omaa hintaa tai lupaamasta ostaa, kun tarjoukset eivät ole sallittuja, ja hyvästelemästä, kun lähteminen ei ole sallittua.

#### Scenario: Lähteminen ei ole sallittua
- **WHEN** epäluulo on 69 ja kiinnostus 50
- **THEN** pelitila sanoo "Voit lähteä: ei"

#### Scenario: Viimeinen vuoro ilman tarjousoikeutta
- **WHEN** on viimeinen vuoro eikä ostaja saa tehdä tarjouksia
- **THEN** viesti pyytää ostajaa kieltäytymään kaupasta eikä pyydä viimeistä tarjousta

### Requirement: Repliikki ilman tageja
Ostajan repliikistä MUST poistaa XML-tyyliset tagit (esim. `</reply>`) ennen kuin se näytetään, luetaan ääneen tai tallennetaan historiaan. Jos repliikki jää tyhjäksi, ostaja MUST sanoa hämmentyneen oletusrepliikin.

#### Scenario: Tagi repliikin lopussa
- **WHEN** malli palauttaa repliikin "Ostan.</reply>"
- **THEN** pelaaja näkee ja kuulee "Ostan."

