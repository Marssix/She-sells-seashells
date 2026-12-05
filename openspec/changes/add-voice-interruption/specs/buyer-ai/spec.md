# Spec Delta

## ADDED Requirements

### Requirement: Tieto keskeytyksestä
Jos myyjä keskeytti ostajan puheen, vuoroviestin `<pelitila>`-lohkon MUST kertoa siitä, jotta ostaja voi reagoida hahmona. Järjestelmäprompti MUST NOT muuttua.

#### Scenario: Keskeytetty ostaja
- **WHEN** myyjän puheenvuoro keskeytti ostajan
- **THEN** vuoroviestissä lukee "Myyjä keskeytti puheesi kesken lauseen."

#### Scenario: Tavallinen vuoro
- **WHEN** myyjä puhui vasta ostajan jälkeen tai kirjoitti viestin
- **THEN** vuoroviestissä ei mainita keskeytystä
