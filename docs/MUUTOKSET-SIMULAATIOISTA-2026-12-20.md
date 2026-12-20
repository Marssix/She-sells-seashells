# Simulaatioiden perusteella tehdyt muutokset

Tähän on koottu kaikki muutokset, jotka on tehty tasapainosimulaation havaintojen perusteella (joulukuu 2026). Jokaisesta muutoksesta kerrotaan havainto, mitä muutettiin, mitattu vaikutus ja muutetut tiedostot.

- Simulaation käyttö ja ajohistoria: [SIMULATION.md](SIMULATION.md)
- 20 pelin analyysi, parannusehdotukset ja mittaukset: [ANALYYSI-2026-12-20.md](ANALYYSI-2026-12-20.md)
- Vaatimukset: OpenSpec-muutokset [tune-buyer-balance](../openspec/changes/tune-buyer-balance/proposal.md) ja [add-balance-simulator](../openspec/changes/add-balance-simulator/proposal.md)

Raportit (`reports/balance-*`) eivät ole gitissä, koska niissä näkyvät ostajien salaiset heikkoudet. Siksi heikkouksien aiheita ei kerrota tässäkään, vain pelaajalle näkyvät vihjeet.

## Yhteenveto

| Ajo | Myyty | Heikkous löytyi | Pisteet (ka.) |
|---|---|---|---|
| 05-12, lähtötaso | 88 % | 84 % | 166 |
| 12-20 19-17, kaikki ostajat ennen Jarmon ja Nikon säätöä | 80 % | 62 % | 220 |
| 12-20 19-24 ja 19-34, nykyinen Niko ja Jarmo | Niko 100 %, Jarmo 50 % | Niko 40 %, Jarmo 50 % | Niko 279, Jarmo 136 |

Ostajat nykyisin (10 peliä per ostaja):

| Ostaja | Vaikeus | Myyty | Pisteet (ka.) | Lähde |
|---|---|---|---|---|
| Pirkko | ★ | 100 % | 182 | ajo 19-17 |
| Niko | ★ | 100 % | 279 | ajo 19-24 |
| Veeti | ★★ | 70 % | 166 | ajo 19-17 |
| Raimo | ★★★ | 90 % | 281 | ajo 19-17 |
| Jarmo | ★★★ | 50 % | 136 | ajo 19-34 |

Kaikissa ajoissa ostaja ja myyjä ovat `claude-haiku-5-5`. Kymmenen pelin otoksella vaihtelu on suurta (sama Jarmo myi eri ajoissa 1–5 kertaa kymmenestä), joten pienet erot eivät ole merkitseviä.

## 1. Heikkouden tunnistus tiukemmaksi

- **Havainto (ajo 05-12):** heikkous löytyi 84 %:ssa peleistä, joten ×1,5-bonus tuli melkein aina eikä palkinnut oivalluksesta. Ostajan ohje laski osumaksi kaiken, mikä vain sivusi aihetta.
- **Muutos:** heikkouteen osuu vain, kun myyjän repliikin pääasiallinen myyntiperuste vetoaa suoraan heikkouden aiheeseen. Ohimennen mainittu sana tai yleinen kohteliaisuus ei riitä.
- **Vaikutus (ajo 05-19):** heikkous 84 % → 64 %.
- **Tiedostot:** `src/ai/prompts.ts`

## 2. Ostajien aloitusarvot, budjetit ja vihjeet

Ostajia on säädetty viidellä kierroksella. Tavoite on, että vaikeustaso näkyy tuloksissa ja että heikkous löytyy noin puolessa peleistä.

| Mittausajo | Havainto edellisestä ajosta | Muutos | Vaikutus |
|---|---|---|---|
| 05-19 | Raimo (★★★) osti joka pelissä 3,6 vuorossa, koska tavallinen kohteliaisuus osui heikkouteen | Raimon heikkouden aihe kapeammaksi, lähtökiinnostus 25 → 20, lähtöepäluulo 60 → 65 | Raimo myi 100 % → 60 %, heikkous 100 % → 60 % |
| 05-24 | Jarmo myi 10 %, Niko antoi 447 pistettä, Nikon ja Veetin heikkous löytyi aina | Jarmon kiinnostus 20 → 30, Nikon budjetti 800 → 400 €, Nikon ja Veetin vihjeet epäsuoremmiksi, Pirkon selvemmäksi | Jarmo romahti 0 %:iin, mutta syy oli simulaation myyjässä (kohta 3) |
| 05-39 | Nikon heikkous löytyi yhä aina, koska aihe kattoi kaiken kiireestä vähyyteen | Nikon heikkouden aihe kapeammaksi | Myyty 86 %, heikkous 56 % |
| 12-20 19-24 | Niko 10/10, 404 pistettä, heikkous 10/10 | Nikon budjetti 400 → 250 €, lähtökiinnostus 45 → 35, vihje "Hän ei koskaan halua olla se, joka myöhästyi." | Niko 279 pistettä, heikkous 4/10 |
| 12-20 19-34 | Jarmo 4/10, 65 pistettä, kiinnostus laski lähes joka vuorolla | Lähtökiinnostus 30 → 35, lähtöepäluulo 50 → 45, pehmeämpi puhetapa, arvostaa suoria vastauksia | Jarmo 5/10, 136 pistettä |

**Jarmon säätö vaati kolme yritystä.** Ensimmäisessä kokeilussa Jarmo sai selvemmän vihjeen ("Hän laskee tarkasti, paljonko valtio vie jokaisesta eurosta."), ja tulos huononi 3/10:een ja sitten 1/10:een. Vihje ohjasi myyjän lupailemaan säästöjä, jotka Jarmo vaati perustelemaan numeroilla. Lisäksi hänen vakiolauseensa "tuo ei ole vastaus kysymykseeni" sai ostajamallin antamaan miinusta lähes joka vuorolla. Alkuperäinen vihje palautettiin ja vakiolause poistettiin.

**Opit:**
- Lue pelit ennen kuin muutat ostajaa. Ajon 05-24 romahdus johtui myyjästä, ei ostajasta.
- Vihjeen pitää osoittaa heikkouteen epäsuorasti. Suora vihje tekee heikkoudesta varman, ja aiheeseen johdatteleva vihje voi ohjata myyjän väärään suuntaan.
- Ostajan puhetavan vakiolauseet ohjaavat mittareiden arviota voimakkaasti. Kirjoita ne neutraaleiksi.

- **Tiedostot:** `content/personas.yaml` (muutosten jälkeen `npm run bot:restart`)

## 3. Simulaation myyjä pelaa kuin ihminen

- **Havainto (ajo 05-24):** Jarmo ei ostanut kertaakaan, koska simulaation myyjä pyysi heti epäuskottavan hinnan ja sanoi itseään vastaan.
- **Muutos:** myyjä rakentaa ensin kiinnostusta, nimeää hinnan vasta kiinnostuneelle ostajalle, pysyy totuudessa eikä sano itseään vastaan. Myyjä tinkii paremmin ja näkee ostajan jäljellä olevan kärsivällisyyden, kuten pelaajakin tilakortista.
- **Vaikutus (ajo 05-39):** myyty 64 % → 86 %.
- **Tiedostot:** `src/ai/seller.ts`

## 4. Myyjä hinnoittelee ostajan mukaan

- **Havainto (siirtokirjaus, ajo 12-13 06-59):** myyjä ankkuroi hinnan tuotteen todelliseen arvoon. Tyhjä pullo myytiin Nikolle 0,07 €:lla (panttiarvo), vaikka hän olisi maksanut 287 €.
- **Muutos 1 (12-13):** todellinen arvo tai pantti ei ole hinnan peruste, ja myyjä näkee todellisen arvon tietääkseen, mitä ei pidä pyytää. Vaikutus: pullon hinta 0,07–0,14 € → 1,6–25 €, ylihinnan mediaani 0,8× → 9,2×.
- **Havainto (ajo 12-20 17-38):** myyty hinta oli mediaanina vain 7 % ostajan enimmäishinnasta.
- **Muutos 2 (12-20):** ostajan kiinnostus ja budjetti ratkaisevat hinnan, eivät tuotteen arvo. Liian matalaa hintaa ei lasketa, ja kerralla lasketaan enintään noin kolmannes.
- **Vaikutus (ajo 19-17, samat 4 tuotetta):** myyty hinta 7 % → 16 % enimmäishinnasta, pisteet 135 → 169.
- **Sivuvaikutus:** ensimmäinen pyyntö on joskus liian rohkea (pilvi-NFT:stä 4 990 €, kun ostajan enimmäishinta oli 38 €).
- **Tiedostot:** `src/ai/seller.ts`

## 5. Ostajan sanat vastaavat sitä, mitä moottori sallii

- **Havainto (siirtokirjaus, ajot 12-13 06-59 ja 07-04):** ostaja hyvästeli tai nimesi tarjouksen, vaikka moottori esti sen. Jarmo sanoi "Hyvää päivänjatkoa" ja jatkoi silti keskustelua kolme vuoroa, ja hän tarjosi 6, 7 ja 8 € ilman, että tarjous meni läpi. Pelaaja näkisi saman ristiriidan.
- **Muutos:** pelitila kertoo ostajalle, saako hän tehdä tarjouksen ja saako hän lähteä ("Voit lähteä: kyllä / ei"). Ohje kieltää lupaamasta estettyä siirtoa, ja viimeisen vuoron ohje vastaa sitä, mitä ostaja saa tehdä.
- **Vaikutus:** estettyjä ostajan siirtoja 8/66 → 2/76 (ajo 12-13 08-18), ja suurissa ajoissa 2/127 ja 2/145.
- **Tiedostot:** `src/ai/prompts.ts`

## 6. Myyjän repliikit lyhyemmiksi

- **Havainto (ajo 12-20 17-38):** myyjän repliikin mediaani oli 230 merkkiä. Äänipelissä pelaaja ei puhu niin pitkästi, joten simulaatio ei vastannut oikeaa peliä.
- **Muutos:** ohje rajaa repliikin 1–3 lauseeseen ja noin 150 merkkiin, ja `shortenSpeech` katkaisee liian pitkän repliikin 160 merkkiin lauseen rajalta. Lyhennys kirjataan raporttiin korjauksena.
- **Vaikutus (ajo 19-17):** mediaani 230 → 129 merkkiä. Myyjä kirjoittaa yhä noin 175 merkkiä, joten 60 % repliikeistä lyhennetään.
- **Tiedostot:** `src/ai/seller.ts`, `src/sim/balance.ts`, `src/sim/report.ts`

## 7. Tagit pois ostajan repliikistä

- **Havainto (ajo 12-20 19-24):** ostajan repliikin lopussa oli joskus `</reply>` (3 kertaa 150 vastauksesta, ja jokaisessa aiemmassakin ajossa). Oikeassa pelissä tagi näkyisi Discordissa ja luettaisiin ääneen.
- **Muutos:** `cleanReply` poistaa XML-tyyliset tagit ostajan repliikistä. Jos repliikki jää tyhjäksi, ostaja sanoo hämmentyneen oletusrepliikin.
- **Tiedostot:** `src/ai/buyer.ts`, testi `tests/claude-buyer.test.ts`

## 8. Simulaation työkalut

Havainnot vaativat myös parempia välineitä simulaation tarkasteluun:

| Muutos | Syy | Tiedostot |
|---|---|---|
| Siirtokirjaus: jokainen vuoro, mittarit ja moottorin korjaukset raporttiin | Ristiriidat (kohdat 4 ja 5) näkyivät vasta, kun pelit pystyi lukemaan vuoro vuorolta | `src/sim/balance.ts`, `src/sim/report.ts` |
| Kaaviot: mittarit, tapahtumat ja hinnat per peli, kiinnostus per ostaja | Keskustelun kehityksen näkee yhdellä silmäyksellä (issue #3) | `src/sim/chart.ts` |
| `--siemen` ja `--tuotteet` | 20 pelin ajo kattoi vain 4 tuotetta 32:sta, ja ajoja ei voinut verrata samoilla tuotteilla | `src/cli/balance.ts`, `src/sim/balance.ts` |

## Avoimet ehdotukset

Analyysin ehdotuksista toteuttamatta ovat:
- **Ehdotus 1:** tulosviestiin "ostaja olisi maksanut X €", jotta pelaaja oppii pyytämään enemmän.
- **Ehdotus 5:** tuotteen ja budjetin sopivuus: kallis tuote köyhälle ostajalle on lähes mahdoton.
- **Ehdotus 6:** tarjouslupa vuoron alun tilasta.
- **Ehdotus 7:** Raimon kapea epäluuloikkuna.
- **Ehdotus 9:** simulaatio analysoi omat tuloksensa (`src/sim/analyze.ts`, issue #4).

Lisäksi myyjän liian rohkeat ensimmäiset pyynnöt (kohta 4) ja se, että Niko ostaa edelleen joka pelissä, kannattaa seurata seuraavissa ajoissa.
