# voice-input Specification

## Purpose
Äänipelissä botti kuuntelee myyjän puhetta äänikanavalla, tunnistaa sen paikallisella Whisperillä ja käsittelee tekstin kuten kirjoitetun myyntipuheen (`src/voice/voice-line.ts`, `transcriber.ts`).

## Requirements
### Requirement: Kuunnellaan vain myyjää
Botin MUST vastaanottaa ääntä vain pelin myyjältä. Jos puheentunnistus on pois päältä (`STT_PROVIDER=off`), botti liittyy kanavalle kuuroutettuna eikä vastaanota kenenkään ääntä. Ketjuun MUST kertoa, ketä kuunnellaan ja ettei ääntä tallenneta.

#### Scenario: Toinen pelaaja puhuu
- **WHEN** joku muu kuin myyjä puhuu äänikanavalla
- **THEN** botti ei vastaanota eikä tunnista hänen puhettaan

### Requirement: Ääntä ei tallenneta
Ääni MUST käsitellä vain muistissa ja lähettää vain paikalliselle puhepalvelulle. Ääntä MUST NOT tallentaa levylle eikä lähettää koneelta.

#### Scenario: Puheenvuoro
- **WHEN** myyjä puhuu puheenvuoron
- **THEN** ääni muunnetaan 16 kHz monoksi muistissa ja lähetetään vain osoitteeseen `SPEECH_URL/stt`

### Requirement: Puheenvuoron rajaus
Puheenvuoro MUST päättyä 1,2 sekunnin hiljaisuuteen tai viimeistään 30 sekunnin kohdalla. Alle 0,4 sekunnin äänet ohitetaan. Puheenvuoro, joka alkaa ostajan puhuessa, ohitetaan, koska se on usein kaikua tai päälle puhumista.

#### Scenario: Yskäisy
- **WHEN** myyjän ääni kestää 0,3 sekuntia
- **THEN** ääntä ei tunnisteta

#### Scenario: Päälle puhuminen
- **WHEN** myyjä alkaa puhua, kun ostajan repliikki soi
- **THEN** puheenvuoro ohitetaan

### Requirement: Äänen muunnos
Discordin ääni (48 kHz, stereo, s16le) MUST muuntaa Whisperin muotoon (16 kHz, mono, s16le) keskiarvottamalla kanavat ja kolme peräkkäistä näytettä. Vajaa loppu ei saa kaataa muunnosta eikä arvo ylivuotaa.

#### Scenario: Sekunti ääntä
- **WHEN** muunnetaan sekunti 48 kHz stereota
- **THEN** tuloksena on sekunti 16 kHz monoa (32 000 tavua)

### Requirement: Kohinan suodatus
Tunnistuksesta MUST siistiä ylimääräiset välit. Alle kahden merkin tulokset ja Whisperin tunnetut hallusinaatiot (esim. "Kiitos katsomisesta", "Tekstitys", pelkät välimerkit) MUST hylätä. Oikea puhe, jossa on sama sana, säilyy.

#### Scenario: Hallusinaatio
- **WHEN** Whisper palauttaa "Kiitos katsomisesta!"
- **THEN** tulos hylätään eikä siitä tule myyntipuhetta

#### Scenario: Oikea kiitos
- **WHEN** Whisper palauttaa "Kiitos, tämä on hyvä tarjous"
- **THEN** teksti käsitellään myyntipuheena

### Requirement: Sanastovihje
Whisperille MUST lähettää vihje, jossa on vain tämän pelin ostajan nimi ja tuote. Koko tuotelistaa ei lähetetä, koska se sai Whisperin kuulemaan vääriä sanoja.

#### Scenario: Vihje
- **WHEN** peli on Pirkon kanssa ja tuote on Kultainen purkki
- **THEN** vihje sisältää nimet Pirkko ja Kultainen purkki eikä muita tuotteita

### Requirement: Puhe on myyjän vuoro
Tunnistettu teksti MUST näyttää ketjussa muodossa `🎙️ **myyjä:** teksti` ja käsitellä täsmälleen kuten kirjoitettu myyntipuhe. Puhe ohitetaan, jos ostaja miettii, peli on viimeisen tarjouksen tilassa tai peli on päättynyt tunnistuksen aikana. Jos tunnistus epäonnistuu, ketjuun kerrotaan, että pitää sanoa uudelleen tai kirjoittaa.

#### Scenario: Tunnistus epäonnistuu
- **WHEN** puhepalvelu palauttaa virheen
- **THEN** ketjuun tulee viesti "Puhetta ei saatu tunnistettua. Sano uudelleen tai kirjoita tähän ketjuun."
