# Spec Delta

## MODIFIED Requirements

### Requirement: Puheenvuoron rajaus
Puheenvuoro MUST päättyä 1,2 sekunnin hiljaisuuteen tai viimeistään 30 sekunnin kohdalla. Alle 0,4 sekunnin äänet ohitetaan. Puheenvuoro, joka alkaa ostajan puhuessa, ohitetaan, ellei se keskeytä ostajaa (ks. Ostajan keskeyttäminen).

#### Scenario: Yskäisy
- **WHEN** myyjän ääni kestää 0,3 sekuntia
- **THEN** ääntä ei tunnisteta

#### Scenario: Päälle puhuminen
- **WHEN** myyjä sanoo "mm" (0,3 s), kun ostajan repliikki soi
- **THEN** ostaja jatkaa puhumista ja ääni ohitetaan

## ADDED Requirements

### Requirement: Ostajan keskeyttäminen
Kun `VOICE_INTERRUPT` on päällä (oletus) ja myyjä puhuu ostajan päälle kuuluvalla äänellä yhteensä vähintään 0,6 sekuntia, ostajan MUST lopettaa puhuminen heti, jonossa odottavat repliikit MUST perua, ja myyjän puheenvuoro käsitellään vuorona. Ketjussa keskeyttävä puhe merkitään ✋-merkillä.

#### Scenario: Myyjä keskeyttää
- **WHEN** ostaja puhuu ja myyjä sanoo selvästi "Hetkinen, kuuntele nyt" (1,5 s)
- **THEN** ostaja vaikenee, ja myyjän lause näkyy ketjussa ✋-merkillä ja menee ostajalle vuorona

#### Scenario: Ominaisuus pois päältä
- **WHEN** `VOICE_INTERRUPT=off` ja myyjä puhuu ostajan päälle
- **THEN** ostaja jatkaa puhumista ja puheenvuoro ohitetaan

### Requirement: Kaiku ei keskeytä
Keskeytykseen MUST laskea vain palat, joiden äänenvoimakkuus ylittää rajan. Hiljainen ääni, kuten kaiuttimista mikrofoniin vuotava ostajan puhe tai taustakohina, MUST NOT keskeyttää ostajaa, vaikka sitä kestäisi pitkään.

#### Scenario: Hiljainen kaiku
- **WHEN** myyjän mikrofonista kuuluu 3 sekuntia hiljaista ääntä rajan alapuolella ostajan puhuessa
- **THEN** ostajaa ei keskeytetä

#### Scenario: Keskeytys ilmoitetaan kerran
- **WHEN** myyjä puhuu ostajan päälle 3 sekuntia kuuluvalla äänellä
- **THEN** keskeytys tapahtuu kerran, 0,6 sekunnin kohdalla
