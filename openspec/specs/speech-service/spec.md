# speech-service Specification

## Purpose
Paikallinen puhepalvelu (`speech/server.py`, `speech/f5_engine.py`) tekee puhesynteesin (Piper tai F5-TTS) ja puheentunnistuksen (Whisper large-v3-turbo) HTTP-rajapinnan kautta. Se ajetaan erillisenä pm2-prosessina `she-sells-speech`.

## Requirements
### Requirement: Vain paikallinen
Palvelun MUST kuunnella vain osoitetta 127.0.0.1 (oletusportti 5005, `SPEECH_PORT`). Ääntä ja tekstiä MUST käsitellä vain muistissa: mitään ei tallenneta, eikä pyyntöjä tai niiden sisältöä lokiteta.

#### Scenario: Pyyntöloki
- **WHEN** palvelu käsittelee puhesynteesin pyynnön
- **THEN** lokiin ei kirjoiteta pyynnön tekstiä

### Requirement: Tila
`GET /health` MUST palauttaa palvelun tilan: Piper-ääni, näytetaajuus, Whisperin tila (`ready`, `loading` tai `unavailable`), F5:n tila (tai `disabled`) ja käytettävissä olevat F5-äänet. Muut polut palauttavat 404.

#### Scenario: Whisper latautuu
- **WHEN** palvelu on juuri käynnistynyt
- **THEN** `/health` vastaa heti, ja `stt` on `loading`

### Requirement: Puhesynteesi
`POST /tts` MUST ottaa JSON-rungon (`text`, Piperin `length_scale` ja `pitch`, F5:lle lisäksi `engine: "f5"`, `ref` ja `speed`) ja palauttaa `audio/ogg` (Opus, 48 kHz, mono, 64 kbit/s). Otsake `X-Engine` kertoo käytetyn moottorin. Teksti rajataan 1000 merkkiin, ja säädöt rajataan sallittuihin väleihin (`length_scale` 0,5–2, `pitch` 0,6–1,6, `speed` 0,6–1,6). Tyhjä teksti palauttaa 400.

#### Scenario: Tyhjä teksti
- **WHEN** `/tts` saa rungon `{"text": ""}`
- **THEN** palvelu vastaa 400

#### Scenario: Säätö rajojen ulkopuolella
- **WHEN** `pitch` on 5
- **THEN** palvelu käyttää arvoa 1,6

### Requirement: F5 varalla Piper
Jos F5:tä pyydetään, mutta se ei ole valmis tai synteesi epäonnistuu, palvelun MUST tehdä äänen Piperillä ja kertoa siitä otsakkeessa `X-Engine: piper`. Ostajan puhe MUST NOT jäädä pois F5:n takia.

#### Scenario: F5 latautuu vielä
- **WHEN** F5:n tila on `loading` ja pyyntö pyytää F5:tä
- **THEN** vastaus on Piperin ääni ja `X-Engine` on `piper`

### Requirement: Tasainen äänenvoimakkuus
Jokaisen äänen MUST kulkea saman loppukäsittelyn läpi: ylipäästö 80 Hz ja äänenvoimakkuuden tasaus (EBU R128, −16 LUFS, huippu −1,5 dBTP), jotta kaikki ostajat kuuluvat yhtä kovaa.

#### Scenario: Eri moottorit
- **WHEN** sama lause tehdään Piperillä ja F5:llä
- **THEN** molempien äänenvoimakkuus on noin −16 LUFS

### Requirement: F5:n tahdistus
F5:n uuden puheen kesto MUST arvioida referenssiäänen puhenopeudesta (merkkiä sekunnissa) kerrottuna `F5_DURATION_SLACK`:lla (oletus 1,05), ja jokaista välimerkkiä (`. , ! ? ; :`) kohden lisätään tauko `F5_PAUSE_S` (oletus 0,10 s). Lyhin uuden puheen kesto on 1,4 s, jotta lyhyiden repliikkien sanat eivät jää pois.

#### Scenario: Oletustahdistus
- **WHEN** ympäristömuuttujia ei ole asetettu ja repliikissä on kaksi välimerkkiä
- **THEN** kesto on referenssin puhenopeudella arvioitu kesto × 1,05 + 0,20 s

#### Scenario: Lyhyt repliikki
- **WHEN** repliikki on "ok."
- **THEN** uuden puheen kesto on vähintään 1,4 s

### Requirement: Puheentunnistus
`POST /stt` MUST ottaa rungoksi raa'an PCM:n (s16le, 16 kHz, mono, enintään 45 s, parillinen tavumäärä) ja otsakkeen `X-Prompt` (URL-koodattu sanastovihje, enintään 400 merkkiä), ja palauttaa `{"text", "duration_s", "took_ms"}`. Tunnistus tehdään suomeksi. Jaksot, jotka Whisper itse arvioi epätodennäköiseksi puheeksi, hylätään. Jos Whisper ei ole valmis, palvelu vastaa 503. Virheellinen pituus palauttaa 400.

#### Scenario: Whisper ei valmis
- **WHEN** `/stt` kutsutaan, kun Whisper latautuu
- **THEN** palvelu vastaa 503

#### Scenario: Pariton tavumäärä
- **WHEN** rungon pituus on pariton
- **THEN** palvelu vastaa 400

### Requirement: Vikasietoisuus
Yksittäinen virhe (FFmpeg, malli) MUST palauttaa 500 virheen tyypin kanssa eikä kaataa palvelua.

#### Scenario: FFmpeg epäonnistuu
- **WHEN** FFmpeg palauttaa virheen
- **THEN** palvelu vastaa 500 `{"error": "ffmpeg"}` ja jatkaa seuraavien pyyntöjen käsittelyä
