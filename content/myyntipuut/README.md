# Myyntipuut

Myyntipuu ohjaa simulaation myyjää (`npm run balance -- --myyntipuu`).

## Myyntilogiikka lyhyesti

Tavoite: tuote myydään aina, koska myymätön peli antaa 0 pistettä. Joka vuorolla myyjä tekee ensimmäisen kohdan, joka pitää paikkansa:

1. **Ostajan viimeinen tarjous** → hyväksy.
2. **Ostaja tarjoaa jotain** → hyväksy heti.
3. **Ostaja voi ostaa** (kiinnostus ≥ 40, epäluulo < 80) → pyydä puolet arvioidusta maksukyvystä ja ehdota kauppaa.
4. **Epäluulo ≥ 70** → myönnä tuotteen puute rehellisesti, ei hintaa.
5. **Kiinnostus < 40** → kytke tuote ostajan vihjeeseen, ei hintaa.
6. **Muuten** → kerro tuotteen hyödyt.

Hinta ei koskaan nouse yli arvioidun maksukyvyn eikä laske alle tuotteen alimman hinnan.

## Tiedostot

| Tiedosto | Sisältö |
|---|---|
| [`_myyntilogiikka.yaml`](_myyntilogiikka.yaml) | **Koko myyntilogiikka:** yllä olevat säännöt ja hinnoittelu, kommentoituna. Muutos koskee kaikkia tuotteita. |
| `<tuote-id>.yaml` | Tuotteen myyntikulmat (mitä tuotteesta sanotaan) ja tarvittaessa alin hinta. Oma `puu` korvaisi yhteisen. |
| [`_ostajat.yaml`](_ostajat.yaml) | Ostajakohtaiset poikkeukset: budjettiarvio, puhetyyli ja ohitettavat säännöt. |

Myyntipuu on hybridi:
- **Puu päättää** hyväksynnän ja hylkäyksen (ilman API-kutsua) sekä hinnan ylärajan. Jos repliikissä pyydetään enemmän kuin katto, hinta korvataan katolla.
- **Vapaa myyjä puhuu** (`SELLER_SYSTEM_PROMPT`, `src/ai/seller.ts`). Osuvan säännön taktiikka, kulma ja hintavinkki sekä ostajaohje annetaan sille vinkkeinä, joista se saa poiketa.

Miksi hybridi: ensimmäiset versiot, joissa puu ohjasi jokaista repliikkiä, myivät selvästi huonommin kuin vapaa myyjä (50–58 % vs. 80 %), koska puu pilkkoi heikkouden, tuotteen ja hinnan eri vuoroille. Ks. `docs/MUUTOKSET-SIMULAATIOISTA-2026-12-20.md`, kohta 9.

Puu käyttää vain tietoja, jotka pelaajakin näkee: tilakortin mittarit, kärsivällisyys, tarjous, heikkousvihje, budjettiluokka ja keskustelu.

Koodi: `src/content/playbook.ts` (lukeminen ja tarkistus) ja `src/ai/playbook-seller.ts` (päättely ja myyjä).

## Puu kaaviona

Sama logiikka kuin yllä (`_myyntilogiikka.yaml`).

```mermaid
flowchart TD
    A([Myyjän vuoro]) --> B{Kärsivällisyys loppui<br/>ja tarjous odottaa?}
    B -- kyllä --> ACC1[Hyväksy<br/><i>Viimeinen tarjous</i>]
    B -- ei --> C{Ostajalla on<br/>tarjous?}
    C -- kyllä --> ACC2[Hyväksy heti<br/><i>Tarjous pöydällä</i>]
    C -- ei --> D{Kiinnostus ≥ 40 ja<br/>epäluulo < 80?}
    D -- kyllä --> CLOSE[Pyydä 0,5 × maksukyky<br/>ja ehdota kauppaa<br/><i>Sulje kauppa</i>]
    D -- ei --> E{Epäluulo ≥ 70?}
    E -- kyllä --> HON[Myönnä puute nauraen,<br/>ei painostusta<br/><i>Epäluulo korkea</i>]
    E -- ei --> F{Kiinnostus < 40?}
    F -- kyllä --> HINT[Vihjeen aihe, ei hintaa<br/><i>Kiinnostus matala</i>]
    F -- ei --> BUILD[Hyöty-kulma<br/><i>Rakenna kiinnostusta</i>]

    CLOSE --> CAP[/Katto: hinta ≤ 1,0 × maksukyky/]
    HON --> FREE([Vapaa myyjä kirjoittaa repliikin vinkkien kanssa])
    HINT --> FREE
    BUILD --> FREE
    CAP --> FREE

    classDef accept fill:#d4f4dd,stroke:#2e7d32
    classDef talk fill:#e3ecfa,stroke:#3b5bdb
    class ACC1,ACC2 accept
    class CLOSE,HON,HINT,BUILD talk
```

Vihreät solmut tehdään ilman kielimallia. Siniset ovat vinkkejä vapaalle myyjälle. Raimolla sääntö "Epäluulo korkea" ohitetaan, koska hänen epäluulonsa on alusta asti 65 (`_ostajat.yaml`).

## Tiedoston osat

| Osa | Missä | Mitä se on |
|---|---|---|
| `tuote` | tuote | Tuotteen id. Sama kuin tiedoston nimi. |
| `kulmat` | tuote | Myyntikulmat nimettyinä teksteinä. Säännöt viittaavat näihin (`kulma: hyöty`). Kulma `vihje` on ostajan heikkousvihje. |
| `hinnoittelu` | yhteinen, tuote voi korvata kenttiä | `budjetti` (arvio budjettiluokittain), `pyyntö` (kerroin), `laske` (pudotus), `alin_eur` (alin pyyntö) ja `katto` (yläraja). |
| `ostajat` | tuote | Tuote- ja ostajakohtaiset säädöt, samat kentät kuin `_ostajat.yaml`:ssa. |
| `puu` | yhteinen, tuote voi korvata kokonaan | Säännöt. Ylhäältä alas, ensimmäinen osuva valitaan. Viimeisellä säännöllä ei saa olla ehtoja. |

## Hinta

Myyntipuu arvioi, paljonko ostaja maksaisi nyt:

```
arvioitu maksukyky = budjettiarvio × kiinnostuskerroin × luottamuskerroin
kiinnostuskerroin = (kiinnostus − 20) / 80, rajattuna 0…1
luottamuskerroin  = 1 − epäluulo / 200
```

Budjettiarvio tulee ostajasäädöistä (`budjetti`) tai budjettiluokasta.

**Katto** (pakollinen): `katto` × arvioitu maksukyky, kuitenkin vähintään `katto` × puolet budjettiarviosta ja vähintään `alin_eur`. Repliikin kattoa suuremmat hinnat korvataan katolla.

**Hintavinkki** (säännön `hinta`), jonka vapaa myyjä saa ohjeeksi:

| `hinta` | Pyyntö |
|---|---|
| `ei` | Ei hintaa repliikissä |
| `pyydä` | arvioitu maksukyky × (`kerroin` tai `pyyntö`) |
| `pidä` | Edellinen pyyntö keskustelusta |
| `laske` | Edellinen pyyntö × (1 − `laske`) |
| `vastatarjous` | Puolivälissä ostajan tarjouksen ja tavoitteen (arvioitu maksukyky × `kerroin`) välillä |

Vinkki ei koskaan ole alle `alin_eur`:n eikä alle ostajan oman tarjouksen.

## Ehdot (`kun`)

Kaikkien annettujen ehtojen pitää täyttyä. Puuttuva ehto ei rajaa.

| Ehto | Täyttyy, kun |
|---|---|
| `tila: aktiivinen` / `viimeinen_tarjous` | Peli on käynnissä / ostajan kärsivällisyys loppui ja tarjous odottaa |
| `tarjous: true/false` | Ostajalla on / ei ole voimassa olevaa tarjousta |
| `tarjous_vähintään_arviosta: 0.85` | Tarjous ≥ 0,85 × arvioitu maksukyky |
| `tarjous_yli_alimman: true` | Tarjous ≥ `alin_eur` |
| `kiinnostus_vähintään`, `kiinnostus_alle` | Kiinnostus (0–100) |
| `epäluulo_vähintään`, `epäluulo_alle` | Epäluulo (0–100) |
| `heikkous_löydetty: true/false` | Heikkous on löydetty / ei ole löydetty |
| `hinta_pyydetty: true/false` | Myyjä on jo sanonut hinnan |
| `vuoro_enintään`, `vuoro_vähintään` | Monesko vuoro (0 = ensimmäinen) |
| `vuoroja_enintään` | Kärsivällisyyttä jäljellä enintään N vuoroa |

## Siirto (`tee`)

| Kenttä | Arvo |
|---|---|
| `toiminto` | `puhu` (oletus), `hyväksy` (voimassa oleva tarjous) tai `hylkää` (vain viimeinen tarjous) |
| `kulma` | Kulman nimi tai `vihje` |
| `hinta` | `ei` (oletus), `pyydä`, `pidä`, `laske` tai `vastatarjous` |
| `kerroin` | Pyynnön kerroin, korvaa `hinnoittelu.pyyntö`:n |
| `taktiikka` | Vinkki vapaalle myyjälle tälle vuorolle |

## Muokkaaminen

1. Muokkaa logiikkaa tiedostossa `_myyntilogiikka.yaml` tai tuotteen omia tietoja sen tiedostossa. Tiedostot tarkistetaan, kun simulaatio käynnistyy: virheellinen kenttä tai tuntematon kulma pysäyttää ajon ennen API-kutsuja.
2. Aja `npx vitest run tests/playbook.test.ts`.
3. Mittaa: `npm run balance -- --tuotteet <id> --pelit 5 --myyntipuu --aja`. Pelikertomuksissa näkyy, mikä sääntö valitsi kunkin siirron.
