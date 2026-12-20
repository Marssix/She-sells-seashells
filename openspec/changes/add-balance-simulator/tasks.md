# Tasks

## 1. Tekoälymyyjä

- [x] 1.1 `src/ai/seller.ts`: Claude-myyjä, joka saa vain julkiset tiedot ja palauttaa siirron (puhu, hyväksy, hylkää)
- [x] 1.2 Siirron korjaus puhtaana funktiona (`correctSellerTurn`)

## 2. Simulaatio ja raportti

- [x] 2.1 `src/sim/balance.ts`: yhden pelin simulointi `GameSession`illa, tuotekierto, yhteenveto ostajittain, Markdown-raportti
- [x] 2.2 Tokenien laskenta käärimällä Anthropic-asiakas
- [x] 2.3 `src/cli/balance.ts`: valitsimet (`--pelit`, `--ostajat`, `--myyja-malli`, `--rinnakkain`, `--aja`), kuiva ajo oletuksena, raportit kansioon `reports/`
- [x] 2.4 `package.json`-skripti `balance`, `.gitignore`: `reports/`, README

## 3. Testit ja tarkistus

- [x] 3.1 `tests/balance.test.ts`: simuloitu peli skriptatuilla ostajalla ja myyjällä, siirron korjaus, tuotekierto, yhteenveto, myyjän pyynnön julkiset tiedot, virhepeli
- [x] 3.2 typecheck, lint, testit ja `openspec validate --all --strict`

## 4. Tarkastettava raportti

- [x] 4.1 Siirtojen kirjaus `simulateGame`issa: myyjän siirto ja korjaus, ostajan ehdotus, tapahtumat, tila ennen ja jälkeen
- [x] 4.2 `ClaudeSeller` palauttaa siirron korjaamatta, jotta korjaukset näkyvät raportissa
- [x] 4.3 `src/sim/report.ts`: README, pelikertomukset, `myyjan-repliikit.tsv`, `kasikirjoitus.md`, `tulokset.json`
- [x] 4.4 `--raportti <json>`: vanhan ajon raportti ilman API-kutsuja
- [x] 4.5 `tests/balance-report.test.ts`
- [x] 4.6 `docs/SIMULATION.md`: prosessi, raportti, tarkastuslista, vinoumat, ajohistoria

## 5. Myyjän hinnoittelu

- [x] 5.1 Myyjän ohje: ei todellista arvoa, panttia eikä ostohintaa hinnan perusteena, ei omaa hintaa ostajan tarjouksen tai todellisen arvon alle, korkea aloitus ja pienet laskut
- [x] 5.2 Myyjä näkee tuotteen todellisen arvon, kuten pelaaja tilakortista
- [x] 5.3 Varmista simulaatiolla (ajo 2026-12-13 07-04: pullo 1,6–25 €, ennen 0,07–0,14 €)

## 6. Keskustelun kehityksen kaaviot (issue #3)

- [x] 6.1 `src/sim/chart.ts`: pelikohtainen SVG (mittarit ja rajat, tapahtumat, hinnat, estetyt tarjoukset) ja yhteenveto ostajittain
- [x] 6.2 Kaaviot raporttiin (`pelit/<peli>.svg`, `kiinnostus.svg`) ja kuvat pelikertomukseen ja README:hen
- [x] 6.3 Vanhat ajot ilman siirtokirjausta: ei kaaviota
- [x] 6.4 Testit ja `docs/SIMULATION.md`

## 7. Simulaation laatu (docs/ANALYYSI-2026-12-20.md, ehdotukset 2–4)

- [x] 7.1 Myyjä hinnoittelee ostajan varallisuuden ja kiinnostuksen mukaan, ei laske hintaa helposti suostuvalle
- [x] 7.2 Repliikin raja 160 merkkiä: ohje, `shortenSpeech`, kirjaus raporttiin
- [x] 7.3 `--siemen` ja `--tuotteet`, siemen ja tuotteet raporttiin
- [x] 7.4 Testit ja dokumentaatio
- [x] 7.5 Mittaa vaikutus ajolla (2026-12-20 19-17: samoilla tuotteilla pisteet 135 → 169, myyty hinta 7 % → 16 % enimmäishinnasta, repliikki 230 → 129 merkkiä)
