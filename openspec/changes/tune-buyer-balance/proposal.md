# Proposal

## Why

Ensimmäinen tasapainosimulaatio (`reports/balance-2026-12-05-05-12.md`, 25 peliä) näytti kaksi ongelmaa:
- Heikkous löytyi 84 %:ssa peleistä ja neljällä viidestä ostajasta lähes aina, joten ×1,5-bonus tulee melkein aina eikä palkitse oivalluksesta. Ostajan ohje laskee osumaksi kaiken, mikä vain sivuaa aihetta.
- Raimo (★★★) osti joka pelissä keskimäärin 3,6 vuorossa ja antoi toiseksi eniten pisteitä. Hänen heikkoutensa (imartelu) on niin laaja, että tavallinen kohteliaisuus osuu siihen.

## What Changes

- Ostajan ohje: heikkouteen osuu vain, kun myyjän repliikin pääasiallinen myyntiperuste vetoaa suoraan heikkouden aiheeseen. Ohimennen mainittu sana tai yleinen kohteliaisuus ei riitä.
- Raimo: kapeampi heikkouden aihe (liikevainun kehuminen sijoittajana, ei mikä tahansa kehu), lähtökiinnostus 25 → 20 ja lähtöepäluulo 60 → 65.
- Toinen kierros (simulaatio `reports/balance-2026-12-05-05-19.md`, 50 peliä):
  - Jarmo myi vain 10 %:ssa peleistä: lähtökiinnostus 20 → 30.
  - Niko antoi yli kaksinkertaiset pisteet muihin verrattuna: budjetti 800 → 400 €.
  - Nikon ja Veetin heikkous löytyi joka pelissä, koska vihje kertoi sen suoraan: vihjeet epäsuoremmiksi ("Hän seuraa tarkasti, mitä muut ostavat.", "Hänen puhelimensa on aina kädessä.").
  - Pirkon heikkous löytyi vain 10 %:ssa peleistä: vihje selvemmäksi ("Hän puhuu mielellään perheestään.").
- Kolmas kierros (simulaatio `reports/balance-2026-12-05-05-24.md`): Jarmo ei ostanut kertaakaan, koska simulaation myyjä pyysi heti epäuskottavan hinnan ja sanoi itseään vastaan. Nikon heikkous löytyi yhä aina, koska sen aihe kattoi kaiken kiireestä vähyyteen.
  - Simulaation myyjä rakentaa ensin kiinnostusta, nimeää hinnan vasta kiinnostuneelle ostajalle, pysyy totuudessa eikä sano itseään vastaan.
  - Nikon heikkouden aihe kapeni: vain muut ihmiset, jotka haluavat tuotteen tai ovat jo ostaneet sellaisen.
- Neljäs kierros (siirtokirjaus, ajot `reports/balance-2026-12-13-06-59` ja `-07-04`): ostaja hyvästeli tai nimesi tarjouksen, vaikka moottori esti sen. Pelitila kertoo nyt myös, saako ostaja lähteä, ja ohje kieltää lupaamasta estettyä siirtoa.
- Viides kierros (ajo `reports/balance-2026-12-20-19-17`, 10 peliä per ostaja, `docs/ANALYYSI-2026-12-20.md`): Niko myi 10/10 keskimäärin 404 pisteellä ja heikkous löytyi joka pelissä, Jarmo 4/10 ja 65 pistettä, ja viidessä Jarmon pelissä kiinnostus vain laski, kunnes hän sai lähteä.
  - Niko: budjetti 400 → 250 €, lähtökiinnostus 45 → 35 ja epäsuorempi vihje ("Hän ei koskaan halua olla se, joka myöhästyi.").
  - Jarmo: lähtökiinnostus 30 → 35, lähtöepäluulo 50 → 45 ja selvempi vihje ("Hän laskee tarkasti, paljonko valtio vie jokaisesta eurosta.").
  - Mittaus (ajo 19-24): Niko 404 → 279 pistettä. Jarmo myi yhä vain 3/10, koska kiinnostus laski joka vuorolla, kun absurdi tuote ei vastannut takuu- ja takaisinmaksukysymyksiin. Jarmon taustaan lisättiin, että suora tai rehellinen vastaus nostaa kiinnostusta, mutta se ei auttanut (1/10, ajo 19-30). Uusi vihje palautettiin alkuperäiseksi ja puhetapa pehmennettiin (ei vakiolausetta "tuo ei ole vastaus kysymykseeni"): Jarmo 5/10, 136 pistettä (ajo 19-34).
- Ostajan repliikistä poistetaan mallin jättämät tagit (esim. `</reply>`), jotka muuten näkyisivät ketjussa ja luettaisiin ääneen.
- Simulaation myyjä tinkii paremmin ja näkee ostajan jäljellä olevan kärsivällisyyden, kuten pelaajakin tilakortista (muutos `add-balance-simulator`-ehdotukseen).

## Capabilities

### New Capabilities

### Modified Capabilities
- `buyer-ai`: heikkouden tunnistuksen ehto tiukkenee, ostajan sanat vastaavat moottorin sallimia toimintoja, ja repliikistä poistetaan tagit

## Impact

- `src/ai/prompts.ts`, `content/personas.yaml` (Raimo), `src/ai/seller.ts`.
- Tilastot: vanhat pelit pelattiin löysemmällä heikkouden tunnistuksella, joten heikkousprosentit eivät ole täysin vertailukelpoisia.
- Tietosuoja ei muutu.
- Vaikutus mitataan uudella simulaatiolla (10 peliä per ostaja).
