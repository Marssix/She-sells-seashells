# Tasapainosimulaatio

Tasapainosimulaatiossa (`npm run balance`) tekoälymyyjä pelaa pelejä oikeaa Claude-ostajaa ja oikeaa pelimoottoria vastaan ilman Discordia. Tulosten avulla säädetään ostajia (`content/personas.yaml`), ostajan ohjeita (`src/ai/prompts.ts`) ja pelin sääntöjä (`RULES`, `src/game/engine.ts`).

Vaatimukset: [openspec/changes/add-balance-simulator](../openspec/changes/add-balance-simulator/). Koodi: `src/ai/seller.ts` (myyjä), `src/sim/balance.ts` (pelit ja yhteenveto), `src/sim/report.ts` (raportti) ja `src/cli/balance.ts` (komento).

## Käyttö

```powershell
npm run balance -- --pelit 10                         # suunnitelma ja API-kutsujen enimmäismäärä, ei kutsuja
npm run balance -- --pelit 10 --aja                   # pelaa 10 peliä jokaiselle ostajalle (maksaa)
npm run balance -- --ostajat jarmo,raimo --pelit 4 --aja
npm run balance -- --raportti reports/balance-2026-12-05-05-39.json   # vanha ajo tarkastettavaksi raportiksi, ei kutsuja
```

| Valitsin | Oletus | Merkitys |
|---|---|---|
| `--pelit` | 5 | Pelejä per ostaja |
| `--ostajat` | kaikki | Pilkuilla erotetut ostajien tunnisteet |
| `--myyja-malli` | `ANTHROPIC_MODEL` | Myyjän malli. Ostaja käyttää aina botin asetuksia. |
| `--rinnakkain` | 3 | Montako peliä pelataan yhtä aikaa |
| `--siemen` | 1 | Tuotekierron siemen. Sama siemen = samat tuotteet samassa järjestyksessä (vertailtavuus), eri siemen = eri tuotteet (kattavuus). |
| `--tuotteet` | kaikki | Pilkuilla erotetut tuotteiden tunnisteet, joista kierto arvotaan |
| `--myyntipuu` | ei | Myyjä seuraa myyntipuuta (yhteinen logiikka `content/myyntipuut/_myyntilogiikka.yaml`, tuotteen kulmat `<tuote>.yaml`, ks. [README](../content/myyntipuut/README.md)). Puu päättää hyväksynnän ja hinnan katon ja antaa vinkit, vapaa myyjä kirjoittaa repliikin. Raportissa näkyy jokaisen siirron sääntö |
| `--aja` | ei | Ilman tätä mitään ei pelata eikä API:a kutsuta |
| `--raportti <json>` | | Rakentaa raporttikansion aiemman ajon JSON-tiedostosta |

Simulaation myyjän repliikki lyhennetään 160 merkkiin viimeiseen kokonaiseen lauseeseen (`shortenSpeech`, `src/ai/seller.ts`), koska oikea pelaaja puhuu lyhyesti. Lyhennetyt repliikit on merkitty pelikertomukseen, ja README kertoo niiden määrän.

Kustannus Haikulla on noin 0,15–0,20 $ per 50 peliä, eli noin 600 API-kutsua.

## Miten yksi peli etenee

```mermaid
sequenceDiagram
    participant S as Myyjä (ClaudeSeller)
    participant Sim as simulateGame
    participant G as GameSession + moottori
    participant B as Ostaja (ClaudeBuyer)
    Sim->>S: sellerView(tila): julkiset tiedot ja keskustelu
    S-->>Sim: { toiminto, puhe }
    Sim->>Sim: correctSellerTurn: korjaa siirron, jota peli ei hyväksyisi
    alt puhu
        Sim->>G: handleSellerMessage(puhe)
        G->>B: järjestelmäprompti + <pelitila> + <myyjan_puhe>
        B-->>G: BuyerDecision (Clauden ehdotus)
        G->>G: applyDecision: rajaa muutokset, estää kielletyt toiminnot, laskee hinnan katon
    else hyväksy / hylkää
        Sim->>G: accept() / declineFinal()
    end
    Sim->>Sim: kirjaa siirron: myyjän siirto, ehdotus, tapahtumat, tila jälkeen
```

1. **Aloitus.** Peli luodaan samalla moottorilla kuin Discordissa. Ostaja sanoo tervehdyksensä, ja simulaattori tallentaa alkutilan: kiinnostus, epäluulo, kärsivällisyys ja enimmäishinta.
2. **Myyjän vuoro.** Myyjä saa saman tiedon kuin pelaaja: tuotteen, kuvauksen ja todellisen arvon, ostajan julkisen esittelyn, heikkousvihjeen, jäljellä olevan kärsivällisyyden, keskustelun ja voimassa olevan tarjouksen. Mittareita, salaista heikkoutta ja taustaa se ei näe.
3. **Korjaus.** Jos myyjä yrittää siirtoa, jota peli ei salli (esimerkiksi hylkää ennen viimeistä tarjousta), siirto korjataan. Korjaus kirjataan raporttiin.
4. **Ostajan vuoro.** Ostaja on täsmälleen sama `ClaudeBuyer` kuin oikeassa pelissä. Moottori päättää, mitä ehdotuksesta toteutuu: se rajaa mittarien muutokset, kertoo kiinnostuksen nousun 1,5:llä, antaa heikkousbonuksen, rajaa tarjouksen enimmäishintaan ja estää lähtemisen tai ostamisen väärässä tilassa.
5. **Loppu.** Peli päättyy kauppaan, ostajan lähtöön, suljettuun puheluun tai kärsivällisyyden loppumiseen. Viimeiseen tarjoukseen myyjä vastaa hyväksymällä tai hylkäämällä. Jos vuorot loppuvat kesken, simulaattori luovuttaa.
6. **Virhe.** API-virhe merkitsee pelin virheeksi siihen siirtoon, jossa se tapahtui, ja muut pelit jatkuvat.

Kaikki ostajat pelaavat samat tuotteet samassa järjestyksessä (kiinteä siemen), jotta ostajia voi verrata keskenään.

## Raportti

Jokainen ajo tallentuu kansioon `reports/balance-<aika>/`. Kansio ei ole gitissä, koska se sisältää ostajien salaiset heikkoudet.

| Tiedosto | Sisältö | Käyttö |
|---|---|---|
| `README.md` | Yhteenveto ostajittain, korjattujen siirtojen ja moottorin rajausten määrä, pelien hakemisto | Aloita tästä |
| `pelit/<ostaja>-<nro>-<tuote>.md` | Yksi peli siirto siirrolta | Pelin tarkastus |
| `myyjan-repliikit.tsv` | Jokainen myyjän siirto omalla rivillään, ostajan vastaus ja vaikutus | Haku ja suodatus |
| `kasikirjoitus.md` | Myyjän järjestelmäprompti ja asetukset, siirtojen korjaussäännöt ja jokaisen ostajan järjestelmäprompti | Mitä mallit oikeasti saivat |
| `tulokset.json` | Kaikki data | Omat analyysit, `--raportti` |
| `kiinnostus.svg` | Kaikkien pelien kiinnostuskäyrät ostajittain, myyty / ei kauppaa -merkit | Missä ostajissa keskustelu nousee ostorajalle |
| `pelit/<peli>.svg` | Yhden pelin kehitys: kiinnostus ja epäluulo moottorin rajoineen (40, 70, 80, 100), tapahtumat (heikkous, tarjous, estetty, viimeinen tarjous, loppu) ja hinnat (enimmäishinta, todellinen arvo, ostajan tarjous, myyjän pyynnöt, estetyt tarjoukset) | Missä vuorossa keskustelu kääntyi ja miksi |

Kaaviot piirtää `src/sim/chart.ts` siirtokirjauksesta, joten ne syntyvät myös vanhoista ajoista (`--raportti`). Ajoista ennen siirtokirjausta ei tule kaavioita. Pelikertomus ja README näyttävät kaaviot kuvina, ja ne aukeavat myös selaimessa.

### Pelikertomus

Jokaisessa siirrossa on myyjän repliikki, ostajan vastaus ja tunne sekä kaksi riviä tietoa:

```text
### Siirto 2

**Myyjä:** Se on ainutlaatuinen.

**Pirkko** *(kiinnostunut)*: Ostan.

> Claude: toiminto: tarjoaa 30 € · heikkoon kohtaan osui
> kiinnostus 56 → 91 (+35) (Claude ehdotti +50) · epäluulo 10 → 10 (±0)
> enimmäishinta 169 € · voimassa oleva tarjous 30 € · ostajan vuoro 2, jäljellä 1
> ⭐ heikkous löytyi
> 💶 tarjous 30 €
```

Merkintä "Claude ehdotti" näkyy, kun moottori toteutti eri luvun kuin Claude ehdotti. Merkinnät ✂️ (tarjous rajattu) ja 🚫 (toiminto estetty) näyttävät, missä moottori ohitti Clauden. Juuri tästä näkee, toimiiko periaate "tekoäly ehdottaa, moottori päättää" niin kuin pitää.

### Repliikkien haku

`myyjan-repliikit.tsv` aukeaa Excelissä (UTF-8 ja sarkaimet). Sarakkeet: peli, ostaja, tuote, siirto, ostajan vuoro, myyjän toiminto, korjattu, myyjän repliikki, ostajan vastaus, tunne, kiinnostuksen ja epäluulon ehdotus, muutos ja arvo jälkeen, heikkous, ostajan toiminto ja hinta, myyjän pyytämä hinta, tapahtumat ja lopputulos.

```powershell
# Repliikit, jotka löysivät heikkouden
Select-String -Path reports\balance-*\myyjan-repliikit.tsv -Pattern "`tlöytyi`t"
# Kaikki Raimon pelit
Select-String -Path reports\balance-*\myyjan-repliikit.tsv -Pattern "^raimo-"
# Taulukkona PowerShellissä
Import-Csv reports\balance-2026-12-05-05-39\myyjan-repliikit.tsv -Delimiter "`t" | Where-Object { [int]$_.'epäluulo muutos' -ge 10 } | Select-Object peli, 'myyjän repliikki', 'ostajan vastaus'
```

## Tarkastuslista

1. **Yhteenveto.** Onko jokin ostaja selvästi muita helpompi tai vaikeampi? Muista otoskoko (alla).
2. **Korjaukset ja rajaukset.** Jos myyjän siirtoja korjataan usein, vika on myyjän ohjeessa eikä pelissä. Jos moottori rajaa ostajaa usein, ostajan ohje ja säännöt vetävät eri suuntiin.
3. **Hävityt pelit.** Lue jokaisen ostajan hävityt pelit. Hävisikö myyjä pelaajan virheen vuoksi (järkevä vaikeus) vai siksi, että ostaja toimi vastoin ohjettaan (vika)?
4. **Heikkous.** Suodata TSV sarakkeen `heikkous` mukaan. Osuiko repliikki oikeasti heikkouteen, vai antoiko Claude heikkouden liian helposti tai liian tiukasti?
5. **Ostajan johdonmukaisuus.** Pysyykö ostaja hahmossa, ja vastaako hinta keskustelua? Vertaa sarakkeita `ostajan hinta` ja `enimmäishinta`.
6. **Myyjän laatu.** Onko myyjä uskottava pelaajan sijainen? Katso alla olevat vinoumat.

## Analyysi: mitä simulaatio mittaa ja mitä ei

### Mitä se mittaa hyvin

- **Ostajien keskinäistä vaikeutta.** Kaikilla on sama myyjä ja samat tuotteet, joten erot johtuvat ostajista.
- **Sääntöjen vaikutusta.** Samoilla asetuksilla tehdyt ajot ennen ja jälkeen muutoksen näyttävät, mitä muutos teki: esimerkiksi kiinnostuksen kertoimen tai heikkouden ehtojen vaikutuksen.
- **Regressioita.** Jos ostajan ohjeen muutos pudottaa jonkun ostajan myynnin nollaan (Jarmo kierroksella 3), se näkyy heti.

### Vinoumat

| Vinouma | Havainto | Vaikutus | Mitä tehdä |
|---|---|---|---|
| **Myyjän repliikit ovat pitkiä** | Mediaani on 220–245 merkkiä, ja 90 % repliikeistä on alle noin 290–325 merkkiä. Ohje sanoo 1–3 lyhyttä lausetta, mutta Claude kirjoittaa kappaleita. Ostajan repliikin mediaani on noin 100 merkkiä. | Yksi vuoro sisältää enemmän argumentteja kuin pelaajan tyypillinen viesti, joten simulaatio luultavasti yliarvioi myyntiä vuoroa kohden. | Rajoita myyjän repliikin pituutta ohjeessa tai koodissa, tai aja vertailu lyhyillä repliikeillä. |
| **Myyjä on rehellinen ja kohtelias** | Ohje käskee pysymään totuudessa. Oikeat pelaajat valehtelevat, trollaavat ja painostavat. | Epäluulon nousu, puhelun sulkeminen ja lähteminen jäävät vähälle testaukselle. | Lisää myyjälle tyylejä (esim. röyhkeä, valehteleva, lyhytsanainen) ja aja jokaisella. |
| **Myyjä kertoo tuotteen todellisen arvon** | 10 pelissä 50:stä myyjä mainitsee pantin tai todellisen arvon (esim. "panttiarvo kymmenen senttiä"). | Ostaja ankkuroi hinnan todelliseen arvoon, ja kaupat jäävät pieniksi tai syntymättä. | Rehellisyys on sallittua, mutta ohjeessa voi kieltää myymästä tuotetta todellisella arvolla. |
| **Sama malliperhe molemmin puolin** | Myyjä ja ostaja ovat molemmat Haikuja. | Malli voi pitää omaa tyyliään vakuuttavana. Mittaa ennemmin tekoäly–tekoäly-dynamiikkaa kuin pelaajia. | Vertaa välillä eri myyjän mallilla (`--myyja-malli`). |
| **Heikkous on Clauden oma arvio** | `weakness_triggered` tulee ostajalta, ja moottori vain toteuttaa sen. | Heikkousprosentti mittaa, miten tiukasti Claude tulkitsee ohjetta, ei sitä, miten hyvin pelaaja löytää heikkouden. | Tarkasta heikkouden löytäneet repliikit TSV:stä. |
| **Pieni otos** | 10 peliä per ostaja. Esimerkiksi 80 %:n myynnin 95 %:n luottamusväli on noin 49–94 %. | Alle noin 25 prosenttiyksikön erot ostajien välillä voivat olla sattumaa. Kierrosten 1–4 heilunta johtuu osin tästä. | Tee päätökset 20–30 pelin ajoista, tai toista sama ajo ja katso, säilyykö ero. |
| **Tuote ja ostaja sekoittuvat** | Kymmenen tuotetta ja kymmenen peliä tarkoittaa yhtä peliä per tuote ja ostaja. | Yksi vaikea tuote voi näyttää ostajan vaikeudelta. | Lue hävityt pelit, tai aja enemmän pelejä, jolloin tuotteet toistuvat. |
| **Mallit eivät ole deterministisiä** | Siementä ei ole. | Sama ajo antaa eri tuloksen. | Vertaa vain ajoja, joissa asetukset ovat samat, ja pidä otos riittävän suurena. |
| **Ei ääntä** | Simulaatio on tekstiä. | Puhepelin keskeytykset, puheentunnistuksen virheet ja tauot puuttuvat. | Äänipeli testataan käsin. |

### Ennen tätä versiota puuttuneet tiedot

Aiemmat raportit tallensivat vain keskustelun ja lopputuloksen. Niistä ei näkynyt, mitä Claude ehdotti, mitä moottori rajasi, milloin heikkous löytyi tai miten mittarit liikkuivat, joten hävityn pelin syytä joutui arvaamaan. Esimerkiksi Jarmon pullopelissä (`jarmo-01-tyhja-pullo`) ostaja sanoi tarjoavansa 10 senttiä, mutta keskustelusta ei näe, kirjasiko moottori tarjouksen. Nyt jokaisesta siirrosta tallennetaan:

- Clauden ehdotus sellaisenaan (`BuyerDecision`)
- moottorin tapahtumat (tarjous, rajaus, esto, heikkous, loppu)
- tila jälkeen, mukaan lukien enimmäishinta
- korjattu myyjän siirto.

Lisäksi myyjän ja ostajien ohjeet tallentuvat ajon mukana, joten myöhemmin tiedetään, millä ohjeilla tulos saatiin.

### Muuta huomioitavaa

- **Välimuisti:** Kutsuissa välimuistiin menee vain järjestelmäprompti. Myyjän vuoroviestissä on koko keskustelu yhtenä viestinä, joten sitä ei välimuistiteta, ja syötetokeneita kertyy pelin pituuden neliössä. Kustannus on silti pieni (alle 0,20 $ per ajo).
- **Myyjä näkee kärsivällisyyden:** pelaaja näkee sen tilakortista, joten tämä vastaa peliä.

## Ajohistoria

Yhteenveto havaintojen perusteella tehdyistä muutoksista ja niiden vaikutuksesta: [MUUTOKSET-SIMULAATIOISTA-2026-12-20.md](MUUTOKSET-SIMULAATIOISTA-2026-12-20.md).

Kaikki ajot: 10 peliä per ostaja (ensimmäinen 5), ostaja ja myyjä `claude-haiku-5-5`. Muutokset: [openspec/changes/tune-buyer-balance](../openspec/changes/tune-buyer-balance/proposal.md).

| Ajo | Muutos ennen ajoa | Myyty | Heikkous | Pisteet | Huomio |
|---|---|---|---|---|---|
| 05-12 | Lähtötaso | 88 % | 84 % | 166 | Heikkous löytyi liian helposti, Raimo osti joka pelissä |
| 05-19 | Heikkouteen osuu vain suora vetoomus. Raimon heikkous kapeammaksi, aloitusarvot vaikeammiksi | 70 % | 64 % | 207 | Jarmo 10 %, Niko liian helppo (447 pistettä), Nikon ja Veetin heikkous aina |
| 05-24 | Jarmon kiinnostus 20 → 30, Nikon budjetti 800 → 400 €, heikkousvihjeet epäsuoremmiksi (Pirkon selvemmäksi) | 64 % | 52 % | 172 | Jarmo 0 %: syy oli simulaation myyjä (epäuskottava aloitushinta, ristiriidat) |
| 05-39 | Myyjä: kiinnostus ensin, hinta myöhemmin, ei ristiriitoja. Nikon heikkous kapeammaksi | 86 % | 56 % | 183 | Nykyinen taso. Raimo vähän helppo, Pirkon heikkous löytyy harvoin |
| 12-13 06-59 | Ei muutoksia (2 peliä per ostaja, uuden raportin kokeilu) | 70 % | 50 % | 50 | Liian pieni otos tasapainoon, mutta siirtokirjaus paljasti kaksi ongelmaa (alla) |
| 12-13 07-04 | Myyjän hinnoittelu: ei todellista arvoa eikä panttia hinnan perusteena, myyjä näkee todellisen arvon | 80 % | 70 % | 177 | Pullo myytiin 1,6–25 €:lla (ennen 0,07–0,14 €). Ylihinnan mediaani 0,8× → 9,2× |
| 12-13 08-18 | Ostajan sanat vastaavat moottoria: pelitila kertoo, saako lähteä; ohje kieltää estetyn tarjouksen ja hyvästelyn | 70 % | 40 % | 138 | Estettyjä ostajan siirtoja 8/66 → 2/76. Ei estettyjä hyvästelyjä kesken pelin |
| 12-20 17-38 | Ei muutoksia (4 peliä per ostaja, uudet tuotteet kasetti ja kuulokkeet) | 75 % | 50 % | 135 | Estettyjä 2/127. Myyty hinta mediaanina 7 % ostajan enimmäishinnasta. Analyysi ja ehdotukset: [ANALYYSI-2026-12-20.md](ANALYYSI-2026-12-20.md) |
| 12-20 19-17 | Myyjä hinnoittelee ostajan mukaan, repliikki enintään 160 merkkiä (10 peliä per ostaja, 10 tuotetta) | 80 % | 62 % | 220 | Samoilla 4 tuotteella pisteet 135 → 169 ja myyty hinta 7 % → 16 % ostajan enimmäishinnasta. Niko 404 p, Jarmo 65 p. [ANALYYSI-2026-12-20.md](ANALYYSI-2026-12-20.md#mittaus-ehdotukset-24-ajo-2026-12-20-19-17) |
| 12-20 19-24 | Niko: budjetti 250 €, kiinnostus 35, epäsuorempi vihje. Jarmo: kiinnostus 35, epäluulo 45, selvempi vihje (vain Jarmo ja Niko, 10 peliä) | 65 % | 40 % | 185 | Niko 404 → 279 p (kohdallaan). Jarmo 3/10, 92 p: kiinnostus laskee joka vuorolla. [Analyysi](ANALYYSI-2026-12-20.md#jarmo-ja-niko-ajo-2026-12-20-19-24) |
| 12-20 19-30 | Jarmo: tausta arvostaa suoria vastauksia (vain Jarmo, 10 peliä) | 10 % | 30 % | 25 | Ei auttanut: kiinnostus laski 64/80 vuorolla. Todennäköinen syy uusi vihje. [Analyysi](ANALYYSI-2026-12-20.md#jarmo-kolmas-mittaus-ajo-2026-12-20-19-30) |
| 12-20 19-34 | Jarmo: vanha vihje takaisin, pehmeämpi puhetapa (vain Jarmo, 10 peliä) | 50 % | 50 % | 136 | Jarmo tavoitteessa (50–70 %). Vihje epäsuoraksi, vakiolauseet neutraaleiksi. [Analyysi](ANALYYSI-2026-12-20.md#jarmo-neljäs-mittaus-ajo-2026-12-20-19-34) |
| 12-21 07-34 | Myyntipuu ensimmäinen versio (`--myyntipuu`, 10 peliä per ostaja) | 58 % | 20 % | 131 | Huonompi kuin vapaa myyjä: heikkous osui 15/389 vuorolla (ennen 87/335), koska puu toisti vihjeen sanat. Hinnat liian kovat tarjouksiin. Puu korjattu, ks. [MUUTOKSET](MUUTOKSET-SIMULAATIOISTA-2026-12-20.md#9-myyntipuu) |
| 12-21 07-44 | Myyntipuu versio 2: heikkous ennen tinkimistä, tulkitseva ohje, `vastatarjous` | 50 % | 24 % | 111 | Vielä huonompi. Heikkous 14/366 vuorolla. Täysi puuohjaus vie mallilta tilannetajun, ks. [MUUTOKSET](MUUTOKSET-SIMULAATIOISTA-2026-12-20.md#9-myyntipuu) |
| 12-21 10-00 | Myyntipuu versio 3, hybridi: puu päättää hyväksynnän ja hinnan katon, vapaa myyjä puhuu | 76 % | 44 % | 199 | Samalla tasolla kuin vapaa myyjä (82 % / 209 p). Jarmo 191 p ja Niko 326 p paranivat, Pirkko ja Raimo heikkenivät. [MUUTOKSET](MUUTOKSET-SIMULAATIOISTA-2026-12-20.md#9-myyntipuu) |
| 12-21 11-06 | Myyntipuu versio 4, myy aina: jokainen tarjous hyväksytään, kauppa suljetaan 0,5 × maksukyvyllä kun kiinnostus on 40 | 80 % | 26 % | 177 | Myynti ennallaan, vuoroja 5,1 (ennen 7,4), hinnat matalammat. Menetetyissä peleissä kiinnostus ei noussut 40:een. [Kaaviot](MUUTOKSET-SIMULAATIOISTA-2026-12-20.md#9-myyntipuu) |

Ajon 05-24 opetus: kun jonkin ostajan tulos romahtaa, lue pelit ennen kuin muutat ostajaa. Vika voi olla myyjässä.

### Havainnot siirtokirjauksesta (ajo 2026-12-13 06-59)

- **Myyjä myy halvemmalla kuin ostaja maksaisi.** Pelissä `niko-01-tyhja-pullo` Nikon enimmäishinta oli 287 €, mutta myyjä pyysi pullon panttiarvon (0,10 €) ja myi 0,07 €:lla. Myyjä ei näe enimmäishintaa, mutta se ankkuroi hinnan tuotteen todelliseen arvoon. Tämä on sama vinouma kuin yllä, ja se painaa simulaation hintoja ja pisteitä alas. **Korjattu:** myyjän ohje kieltää käyttämästä todellista arvoa, panttia tai ostohintaa hinnan perusteena ja tarjoamasta itse hintaa ostajan tarjouksen tai todellisen arvon alle. Myyjä näkee nyt tuotteen todellisen arvon samoin kuin pelaaja tilakortista. Ajossa 07-04 kaikki myydyt pullot menivät 1,6–25 €:lla, ja myyjä mainitsi pantin enää tuotteen ominaisuutena eikä hinnan perusteena.
- **Ostaja hyvästelee, mutta peli jatkuu.** Pelissä `jarmo-02-kuntopyora` Jarmo sanoi "Hyvää päivänjatkoa" ja yritti lähteä, mutta moottori esti sen, koska epäluulo (69) oli alle lähtörajan 70 ja kiinnostus yli 10. Jarmo jatkoi hyvästelemistä vielä kolme vuoroa. Oikeassa pelissä pelaaja näkee saman ristiriidan. Vaihtoehdot: kerro ostajan ohjeessa, ettei hän sano lähtevänsä ennen kuin voi, tai salli lähteminen, kun ostaja on yrittänyt sitä kahdesti peräkkäin. **Korjattu:** pelitila kertoo nyt "Voit lähteä: kyllä/ei" moottorin ehdoilla, ja ohje kieltää hyvästelemästä, kun lähteminen ei ole sallittua.
- **Ostaja tarjoaa, mutta tarjous ei mene läpi.** Pelissä `jarmo-01-tyhja-pullo` (ajo 07-04) Jarmo sanoi tarjoavansa 6, 7 ja 8 €, mutta moottori esti jokaisen tarjouksen, koska kiinnostus oli alle ostorajan 40. Enimmäishinta olisi ollut 18–44 €. Claude laski kiinnostusta samaan aikaan kun nosti tarjoustaan, joten sanat ja mittarit menivät ristiin. Peli päättyi kärsivällisyyden loppumiseen. Oikeassa pelissä pelaaja kuulee tarjouksen mutta ei voi hyväksyä sitä. `<pelitila>` kertoi joka vuorolla "Voit tehdä tarjouksia: ei vielä", joten Claude ohitti ohjeen. Tämä on samaa luokkaa kuin hyvästelyongelma: ostajan repliikki lupaa jotain, mitä moottori ei toteuta. Ostajan ohjetta pitää tiukentaa tai muuttaa niin, että estetty tarjous näkyy pelaajalle, esimerkiksi ostaja sanoo, ettei ole vielä valmis. **Korjattu:** ohje kieltää nimeämästä omaa hintaa tai lupaamasta ostaa, kun tarjoukset eivät ole sallittuja, ja käskee kertomaan, mitä ostaja tarvitsisi vakuuttuakseen. Viimeinen vuoro ilman tarjousoikeutta pyytää kieltäytymään kaupasta, ei tekemään viimeistä tarjousta. Ajossa 08-18 estettyjä ostajan siirtoja oli 2/76 (ennen 8/66). Jäljelle jäi kaksi rajatapausta: `pirkko-01-tyhja-pullo` siirrossa 4 pelitila sanoi "kyllä" kiinnostuksella 40, mutta Pirkon oma −4 pudotti sen 36:een ennen tarjousta, koska pelitila näyttää tilan ennen vuoron muutosta. `veeti-01-kuntopyora` yritti lähteä viimeisellä vuorolla, mutta peli päättyi silti, joten pelaaja ei näe ristiriitaa.

