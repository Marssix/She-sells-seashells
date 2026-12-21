# Tasks

## 1. Myyntipuun formaatti

- [x] 1.1 Skeema ja lukija: `src/content/playbook.ts` (ehdot, siirrot, hinnoittelu, ostajasäädöt, tarkistukset)
- [x] 1.2 Formaatin kuvaus: `content/myyntipuut/README.md`

## 2. Myyjä

- [x] 2.1 Päättely: ensimmäinen osuva sääntö, ostajasäätöjen yhdistäminen, ohitettavat säännöt
- [x] 2.2 Hinnoittelu: arvioitu maksukyky, pyydä / pidä / laske, alin hinta ja ostajan tarjous lattiana
- [x] 2.3 Kielimalli kirjoittaa vain repliikin, ja puuttuva hinta lisätään pituusrajan sisään
- [x] 2.4 Hyväksyntä ja hylkäys ilman API-kutsua

## 3. Sisältö

- [x] 3.1 Myyntipuu jokaiselle tuotteelle (30)
- [x] 3.2 Ostajasäädöt `_ostajat.yaml`

## 4. Simulaatio

- [x] 4.1 `--myyntipuu`, tiedostot tarkistetaan ennen API-kutsuja
- [x] 4.2 Raportissa sääntö jokaisen myyjän siirron kohdalla
- [x] 4.3 Testit `tests/playbook.test.ts`
- [x] 4.4 Mittaa (ajo 2026-12-21 07-34): versio 1 huonompi kuin vapaa myyjä (58 % / 131 p), heikkous osui harvoin
- [x] 4.5 Versio 2: heikkouden etsintä ennen tinkimistä ja tulkitseva ohje, `vastatarjous`, maltillisemmat kertoimet, kielto mainita pantti
- [x] 4.6 Mittaa versio 2 (ajo 2026-12-21 07-44): 50 % / 111 p, huonompi kuin vapaa myyjä (80 % / 220 p)
- [x] 4.7 Hybridi: puu päättää hyväksynnän, hylkäyksen ja hinnan katon, vapaa myyjä puhuu vinkkien kanssa
- [x] 4.8 Mittaa hybridi (ajo 2026-12-21 10-00): 76 % / 199 p, samalla tasolla kuin vapaa myyjä
- [x] 4.9 Versio 4, myy aina (ajo 2026-12-21 11-06): 80 % / 177 p, 5,1 vuoroa. Kaaviot `docs/kaaviot/myyntipuu-*.svg`
- [ ] 4.10 Nosta kiinnostus 40:een peleissä, joissa se jää alle (puheen ongelma, ei puun)
