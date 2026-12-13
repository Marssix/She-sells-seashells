# Tasks

## 1. Säädöt

- [x] 1.1 `src/ai/prompts.ts`: tiukempi heikkouden tunnistus
- [x] 1.2 `content/personas.yaml`: Raimon heikkouden aihe, lähtökiinnostus ja -epäluulo
- [x] 1.3 `src/ai/seller.ts`: simulaation myyjä tinkii paremmin ja näkee kärsivällisyyden

## 2. Toinen kierros

- [x] 2.1 Jarmon lähtökiinnostus, Nikon budjetti, Nikon, Veetin ja Pirkon vihjeet
- [x] 2.2 Uusi simulaatio ja vertailu

## 3. Kolmas kierros

- [x] 3.1 Simulaation myyjän taktiikka (kiinnostus ensin, uskottava hinta, ei ristiriitoja)
- [x] 3.2 Nikon heikkouden aihe
- [x] 3.3 Uusi simulaatio ja vertailu

## 4. Mittaus ja tarkistus

- [x] 4.1 Testit: prompti sisältää uuden ehdon, myyjän näkymä sisältää kärsivällisyyden
- [x] 4.2 Simulaatio 10 pelillä per ostaja ja vertailu ensimmäiseen ajoon
- [x] 4.3 typecheck, lint, testit ja `openspec validate --all --strict`

## 5. Sanat ja moottori

- [x] 5.1 Pelitila kertoo, saako ostaja lähteä; viimeinen vuoro ilman tarjousoikeutta ei pyydä tarjousta
- [x] 5.2 Ohje kieltää nimeämästä hintaa tai hyvästelemästä, kun moottori estäisi siirron
- [x] 5.3 Testit
- [x] 5.4 Varmista simulaatiolla (ajo 2026-12-13 08-18: estettyjä siirtoja 2/76, ennen 8/66)
