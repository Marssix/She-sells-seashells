# voice-output Specification

## Purpose
Äänipelissä ostaja puhuu repliikkinsä äänikanavalla (`src/voice/speaker.ts`, `voice-line.ts`, `numbers.ts`, `pronunciation.ts`). Puhesynteesin palveluntarjoaja valitaan asetuksella `TTS_PROVIDER`.

## Requirements
### Requirement: Palveluntarjoajat
Puhesynteesin MUST voida tehdä paikallisella Piperillä (`piper`, oletus), paikallisella F5-TTS:llä (`f5`) tai Azure Speechillä (`azure`). Azure vaatii avaimen, muuten äänitila on pois päältä. Toteuttamaton `elevenlabs` käyttää Piperiä. Jokainen palveluntarjoaja MUST palauttaa Ogg/Opus-ääntä 48 kHz:llä, jonka Discord toistaa ilman uudelleenkoodausta.

#### Scenario: Azure ilman avainta
- **WHEN** `TTS_PROVIDER=azure` eikä `AZURE_SPEECH_KEY` ole asetettu
- **THEN** botti käynnistyy ilman äänitilaa ja kirjaa varoituksen

### Requirement: Tekstin siistiminen puheeksi
Ennen puhesynteesiä tekstistä MUST poistaa emojit, Markdown-merkit (`* _ ~ \` # > |`) ja ylimääräiset välilyönnit. Suomen kirjaimet ja hinnat säilyvät.

#### Scenario: Emoji ja lihavointi
- **WHEN** repliikki on `**Hmm** 🤔  kalliilta   kuulostaa`
- **THEN** puhuttava teksti on `Hmm kalliilta kuulostaa`

### Requirement: Numerot sanoina F5:lle
F5-mallille luvut MUST kirjoittaa auki suomeksi: hinnat euromerkillä ja sanalla euroa (sentit mukaan), prosentit, desimaaliluvut ("pilkku"), tuhaterottimet ja kokonaisluvut 0–999 999 999. Piperille numeroita ei muuteta, koska se lukee ne itse.

#### Scenario: Hinta senteillä
- **WHEN** F5:lle puhuttava teksti on `12,50 €`
- **THEN** teksti on `kaksitoista euroa viisikymmentä senttiä`

#### Scenario: Piper lukee numerot itse
- **WHEN** Piperille puhuttava teksti on `15 €`
- **THEN** teksti on `15 euroa`

### Requirement: Ääntämiskorjaukset
Paikalliselle puhesynteesille englanninkieliset slangisanat MUST kirjoittaa suomalaisittain (esim. `bro` → `brou`, `deal` → `diil`, `cringe` → `krinssi`, `NFT` → `än äf tee`). Korjaukset koskevat vain kokonaisia sanoja.

#### Scenario: Suomen sana, jossa on sama kirjainyhdistelmä
- **WHEN** teksti sisältää sanan `brokkoli`
- **THEN** sana säilyy ennallaan

### Requirement: Azure SSML
Azure-pyynnön SSML MUST käyttää ostajan Azure-ääntä, sävelkorkeutta ja tempoa, ja kaikki teksti MUST escapata, jotta repliikki ei voi rikkoa XML:ää.

#### Scenario: XML-merkit repliikissä
- **WHEN** repliikki sisältää `<speak>` ja `&`
- **THEN** SSML sisältää `&lt;speak&gt;` ja `&amp;` eikä uutta elementtiä synny

### Requirement: Ostajakohtainen ääni
Paikallinen puhesynteesi MUST lähettää aina ostajan Piper-säädöt (`length_scale`, `pitch`), ja F5-tilassa lisäksi ostajan F5-referenssin ja puhenopeuden, jotta palvelu voi käyttää Piperiä varalla. Jokaisen ostajan MUST kuulostaa erilaiselta kummallakin palvelulla.

#### Scenario: F5-pyyntö
- **WHEN** F5-tilassa puhutaan Pirkon repliikki
- **THEN** pyynnössä on `engine: f5`, `ref`, `speed` sekä Pirkon Piper-säädöt

### Requirement: Toistojono
Repliikit MUST toistaa järjestyksessä yksi kerrallaan. Epäonnistunut synteesi tai toisto kirjataan lokiin, eikä se pysäytä jonoa eikä peliä. Kun peli päättyy, botti odottaa jonon tyhjenemisen ja poistuu kanavalta.

#### Scenario: Puhepalvelu ei vastaa
- **WHEN** puhepalvelu ei ole käynnissä ja ostaja vastaa
- **THEN** repliikki näkyy ketjussa tekstinä ja peli jatkuu

### Requirement: Selkeät virheet
Puhesynteesin virheen MUST kertoa syy: paikallinen palvelu ei vastaa (osoitteen kanssa), Azuren väärä avain (401, ohje tarkistaa avain ja alue) tai muu HTTP-virhe tilakoodeineen.

#### Scenario: Väärä Azure-avain
- **WHEN** Azure vastaa 401
- **THEN** virhe kehottaa tarkistamaan `AZURE_SPEECH_KEY`:n ja `AZURE_SPEECH_REGION`:n
