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
