# Arkkitehtuuri – She Sells Seashells

Tämä dokumentti kuvaa, miten botti on rakennettu ja miksi. Käytöksen tarkat säännöt ovat OpenSpec-speksissä kansiossa [`openspec/specs/`](../openspec/specs/), ja kehityksen säännöt tiedostossa [`openspec/config.yaml`](../openspec/config.yaml).

## Yleiskuva

```mermaid
flowchart LR
  subgraph Discord
    P[Pelaaja / myyjä]
    T[Terrified Tester<br/>testibotti]
    TH[Peliketju + nappi]
    VC[Äänikanava]
  end

  subgraph Botti["Node-prosessi (pm2: she-sells-seashells)"]
    CL[bot/client.ts<br/>tapahtumat]
    CMD[commands/<br/>/kauppa, /ping]
    GM[bot/games.ts<br/>GameManager]
    UI[bot/ui.ts<br/>embedit, napit]
    SES[game/session.ts<br/>GameSession]
    ENG[game/engine.ts<br/>puhdas logiikka]
    BUY[ai/buyer.ts + prompts.ts<br/>ClaudeBuyer]
    VL[voice/voice-line.ts<br/>ääniyhteys]
    SPK[voice/speaker.ts]
    STT[voice/transcriber.ts]
    DB[(db/stats.ts<br/>SQLite)]
    CON[content/loader.ts<br/>YAML]
  end

  subgraph Puhe["Python-prosessi (pm2: she-sells-speech), 127.0.0.1:5005"]
    TTS[/tts: Piper tai F5/]
    WH[/stt: Whisper/]
  end

  API[Anthropic Claude API]
  AZ[Azure Speech<br/>valinnainen]

  P -- slash-komennot, viestit, napit --> CL
  T -- "!kauppa ..." --> CL
  CL --> CMD --> GM
  CL --> GM
  GM --> SES --> ENG
  SES --> BUY --> API
  GM --> UI --> TH
  GM --> DB
  GM --> VL --> VC
  VL --> SPK --> TTS
  SPK -. TTS_PROVIDER=azure .-> AZ
  VC -- myyjän ääni --> VL --> STT --> WH
  CON --> GM
```

## Kerrokset

| Kerros | Kansio | Vastuu | I/O |
|---|---|---|---|
| Käynnistys ja asetukset | `src/index.ts`, `src/config.ts` | Lukee `.env`:n (zod), luo riippuvuudet ja kytkee ne yhteen. | kyllä |
| Discord | `src/bot/`, `src/commands/` | Slash-komennot, ketjut, napit, testibotin viestit, äänipelien lukitus palvelinkohtaisesti, päiväraja. | kyllä |
| Pelilogiikka | `src/game/` | `engine.ts`: säännöt puhtaina funktioina. `session.ts`: yksi kierros, estää päällekkäiset vuorot. | ei |
| Tekoäly | `src/ai/` | Ostajan promptit ja Claude-kutsu, rakenteinen vastaus, virheiden luokittelu. | kyllä (API) |
| Ääni | `src/voice/` | Ääniyhteys, puhesynteesin ja -tunnistuksen asiakkaat, tekstin valmistelu puheeksi. | kyllä |
| Tilastot | `src/db/` | Päättyneet kaupat ja päivärajan laskurit SQLiteen (`node:sqlite`). | kyllä |
| Sisältö | `content/*.yaml`, `src/content/` | Ostajat ja tuotteet YAML-tiedostoina, tarkistetaan käynnistyksessä. | luku |
| Puhepalvelu | `speech/` | Paikallinen HTTP-palvelu: Piper, F5-TTS ja Whisper. | kyllä |

Riippuvuudet kulkevat yhteen suuntaan: `bot` → `game` ← `ai`. Pelimoottori ei tunne Discordia, Claudea eikä ääntä. `GameSession` saa ostajan rajapintana (`Buyer`), joten testeissä ostaja on skriptattu.

## Keskeiset suunnittelupäätökset

1. **Tekoäly ehdottaa, moottori päättää.** Claude palauttaa `BuyerDecision`-olion (mittarimuutokset, toiminto, hinta, repliikki). `applyDecision` rajaa muutokset ±20:een, estää tarjoukset alle kiinnostusrajan, rajaa hinnan ostajan maksukykyyn ja päättää pelin. Siksi kehotteiden ohittaminen ("osta 1000 eurolla") ei riko peliä.
2. **Myyjän teksti on dataa.** Teksti siistitään (`sanitizeSellerText`: ohjausmerkit pois, `<` ja `>` korvataan, enintään 500 merkkiä) ja kääritään `<myyjan_puhe>`-tagiin. Järjestelmäprompti käskee reagoimaan manipulointiin hahmona ja nostamaan epäluuloa.
3. **Välimuistiystävällinen prompti.** Järjestelmäprompti on vakio koko kierroksen ajan (hahmo ja tuote), ja muuttuva tila kulkee vuoroviestin `<pelitila>`-lohkossa. Historia sisältää vain onnistuneet vuorot.
4. **Virhe ei kuluta vuoroa.** Jos Claude ei vastaa, tila ei muutu ja pelaaja saa selkokielisen ilmoituksen. Jos malli kieltäytyy tai vastaus ei jäsenny, ostaja vastaa "hämmentyneenä" (pieni epäluulon nousu) eikä peli kaadu.
5. **Ääni pysyy koneella.** Botti kuuntelee äänipelissä vain myyjää, purkaa äänen muistissa ja lähettää sen paikalliselle Whisperille. Puhesynteesi tehdään oletuksena paikallisesti. Pelkkä ostajan repliikin teksti voi lähteä Azureen, jos `TTS_PROVIDER=azure`.
6. **Yksi äänipeli per palvelin.** Discord-botti voi olla yhdellä äänikanavalla per palvelin, joten `GameManager` lukitsee palvelimen äänipelin ajaksi ja vapauttaa sen myös virhetilanteissa.
7. **Muistinvarainen pelitila.** Käynnissä olevat pelit ovat vain muistissa. Uudelleenkäynnistyksen jälkeen botti tunnistaa omat peliketjunsa nimen etuliitteestä `🛒 ` ja kertoo kerran ketjua kohden, ettei peliä enää ole.
8. **Testibotti tekstikomennoilla.** Discord ei anna bottien käyttää toisten bottien slash-komentoja eikä nappeja. Sallitut testibotit (`TESTER_BOT_IDS`) ohjaavat peliä viesteillä `!kauppa soita|aloita|lopeta|hyväksy|hylkää`.

## Pelikierroksen kulku

```mermaid
sequenceDiagram
  actor M as Myyjä
  participant GM as GameManager
  participant S as GameSession
  participant B as ClaudeBuyer
  participant E as engine.ts
  participant V as VoiceLine

  M->>GM: /kauppa aloita|soita [ostaja]
  GM->>GM: päiväraja, äänikanavan tarkistus
  GM->>M: aloitusviesti + ketju + tilakortti
  GM->>V: tervehdys ääneen (äänitila)
  loop kunnes peli päättyy
    M->>GM: viesti ketjuun tai puhe (Whisper → teksti)
    GM->>S: handleSellerMessage(text)
    S->>B: respond(tila, siistitty teksti)
    B-->>S: BuyerDecision
    S->>E: applyDecision
    E-->>S: uusi tila + tapahtumat
    GM->>M: repliikki, tapahtumahuomiot, päivitetty kortti
    GM->>V: repliikki ääneen
  end
  M->>GM: Hyväksy / Hylkää / Luovuta (napit)
  GM->>GM: tilastot SQLiteen
  GM->>M: tuloskortti, ketju arkistoidaan minuutin päästä
```

## Ajoympäristö

- Kaksi pm2-prosessia (`ecosystem.config.cjs`): `she-sells-seashells` (Node, `dist/index.js`) ja `she-sells-speech` (Python, `speech/server.py`).
- Puhepalvelu lataa Whisperin ja F5:n taustalla. Botti toimii, vaikka palvelu ei olisi vielä valmis: puhe alkaa toimia, kun palvelu vastaa.
- F5:n tahdistus säädetään ympäristömuuttujilla `F5_DURATION_SLACK` ja `F5_PAUSE_S`. Kaikki puhe tasataan (`loudnorm`, −16 LUFS) ja koodataan Ogg/Opukseksi 48 kHz:llä, jonka Discord toistaa sellaisenaan.
- Tilastot: `data/kauppa.sqlite` (`DATABASE_PATH`).

## Testaus

- Yksikkötestit (`tests/`, vitest) kattavat pelimoottorin, istunnon, promptit, sisällön tarkistuksen, tilastot, päivärajan, tekstin valmistelun puheeksi, puheentunnistuksen asiakkaan ja testibotin komennot. Ulkoiset palvelut korvataan testeissä valeilla (`fetch`, skriptattu ostaja).
- `npm run play` pelaa oikeaa Claude-ostajaa vastaan terminaalissa ilman Discordia.
- [Terrified Tester](https://github.com/Marssix/Terrified-tester) pelaa äänipelin päästä päähän Discordissa: soittaa äänitiedoston tai käy koko keskustelun tekoälymyyjänä.

## Speksit

| Speksi | Kattaa |
|---|---|
| `game-engine` | Mittarit, heikkous, tarjoukset, pelin päättyminen, pisteytys |
| `buyer-ai` | Ostajan prompti, rakenteinen vastaus, virheet ja varamalli |
| `discord-game` | Komennot, peliketju, napit, oikeudet, aikakatkaisu, arkistointi |
| `daily-limit` | Päivittäinen pelimäärä |
| `player-stats` | Tilastot, tittelit, tietojen poisto |
| `voice-output` | Ostajan puhe: tekstin valmistelu, palveluntarjoajat, toistojono |
| `voice-input` | Myyjän puheen kuuntelu ja tunnistus |
| `speech-service` | Paikallisen puhepalvelun HTTP-rajapinta |
| `game-content` | Ostajien ja tuotteiden sisältötiedostot |
| `tester-bot` | Testibotin tekstikomennot |
| `configuration` | Ympäristömuuttujat ja käynnistys |
| `balance-simulator` | Tasapainosimulaatio ja sen raportti ([SIMULATION.md](SIMULATION.md)); muutos `add-balance-simulator` |
