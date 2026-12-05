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
