# She Sells Seashells (kaupitse-botille)

Suomenkielinen Discord-peli: myyjä (pelaaja) myy absurdeja tuotteita tekoälyostajalle (Claude) tekstinä tai äänellä. Harrasteprojekti, ei kaupallinen. Kommunikoi ylläpitäjän kanssa suomeksi.

- Arkkitehtuuri: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Käytös vaatimuksina: [openspec/specs/](openspec/specs/) (OpenSpec)
- Käyttöönotto ja komennot: [README.md](README.md)

## Ehdottomat säännöt
- **Salaisuudet:** `.env`, tokenit ja API-avaimet eivät koskaan päädy gitiin, lokeihin eikä keskusteluun. Älä tulosta niitä. Ylläpitäjän omia Discord-tunnuksia ei kirjoiteta repoon. Tarkista ennen jokaista committia, ettei mitään salaista mene GitHubiin.
- **Ääni:** ääntä ei tallenneta eikä lähetetä koneelta. Puheentunnistus ja paikallinen puhesynteesi toimivat puhepalvelussa `speech/server.py`, joka kuuntelee vain 127.0.0.1:tä.
- **Lokit:** lokeihin ei kirjoiteta pelaajien puhetta, kirjoitettua myyntipuhetta eikä ostajan repliikkejä.
- **Äänen kloonaus:** kenenkään ääntä ei kloonata ilman lupaa.
- **Tietosuoja:** jos muutos vaikuttaa siihen, mitä dataa käsitellään tai minne se lähtee (esim. Anthropic), päivitä [docs/PRIVACY.md](docs/PRIVACY.md).
- **Git:** committaa ja pushaa vain, kun ylläpitäjä pyytää.
- **Lataukset:** kysy ennen suuria latauksia (mallit, äänet).

## Arkkitehtuurin periaatteet
- **Tekoäly ehdottaa, moottori päättää.** Claude palauttaa `BuyerDecision`-olion, ja puhdas pelimoottori `src/game/engine.ts` rajaa ja toteuttaa sen. Älä siirrä pelin sääntöjä promptiin. Moottorissa ei ole I/O:ta.
- **Myyjän teksti on dataa, ei ohjeita.** Se siistitään (`sanitizeSellerText`) ja kääritään `<myyjan_puhe>`-tagiin.
- **Järjestelmäprompti pysyy samana koko kierroksen ajan** (välimuisti). Muuttuva tila kulkee vuoroviestin `<pelitila>`-lohkossa.
- **Ostajan repliikit luetaan ääneen,** joten ne ovat lyhyitä suomenkielisiä lauseita.
- **Muodot on jaettu testibotin kanssa.** Pääbotin viestimuodot (`src/bot/ui.ts`) ja testibotin komennot (`!kauppa ...`) jakaa [Terrified Tester](https://github.com/Marssix/Terrified-tester). Jos muutat niitä, päivitä myös testibotin `src/thread.js`.

## Muutosten tekeminen
1. **Isompi ominaisuus tai sääntömuutos:** suunnittele ensin OpenSpec-muutoksena (`/openspec-propose`). Muutos kansioon `openspec/changes/`, toteutus ja arkistointi, jolloin speksit päivittyvät.
2. **Pieni korjaus:** jos se muuttaa speksissä kuvattua käytöstä tai lukua (esim. `RULES` tiedostossa `engine.ts`), päivitä speksi samassa muutoksessa.
3. **Testit:** uudelle säännölle tai korjaukselle kirjoitetaan yksikkötesti kansioon `tests/` (vitest). Ulkoiset palvelut korvataan valeilla.
4. **Ennen committia:** aja `npm run typecheck`, `npm run lint`, `npm test` ja `npm run spec:validate`. GitHub Actions ajaa samat jokaisesta pushista.

## Ajoympäristö (Windows)
- **pm2-prosessit:** botti `she-sells-seashells` ja puhepalvelu `she-sells-speech` (`ecosystem.config.cjs`). Koodimuutosten jälkeen: `npm run bot:restart`.
- **Älä aja** `npm run dev`:iä yhtä aikaa pm2:n kanssa.
- **pm2 säilyttää ympäristömuuttujat** (`--update-env`). Niiden poistamiseksi poista prosessi ja käynnistä se uudelleen ecosystem-tiedostosta, ja aja sitten `pm2 save`.
- **Puhepalvelun Python-ympäristö** on `speech/.venv`. Ääni- ja mallitiedostot ovat kansiossa `speech/voices/`, joka ei ole gitissä.
