# Proposal

## Why

Äänipelissä myyjän puhe ohitetaan kokonaan, jos se alkaa ostajan puhuessa. Oikeassa puhelussa ostajan voi keskeyttää: "Hetkinen, kuuntele nyt!". Nyt myyjän pitää odottaa ostajan repliikin loppuun, ja päälle puhuttu lause katoaa, mikä tuntuu kankealta ja hämmentää pelaajia. Tämä on README:n vaihe 2c.

## What Changes

- Kun myyjä puhuu ostajan päälle selvästi kuuluvalla äänellä vähintään 0,6 sekuntia, ostaja lopettaa puhumisen kesken lauseen ja jonossa odottavat repliikit perutaan.
- Keskeyttävä puheenvuoro tunnistetaan ja käsitellään myyjän vuorona (aiemmin se ohitettiin).
- Lyhyet tai hiljaiset äänet ostajan puhuessa (yskäisy, "mm", kaiku kaiuttimista) ohitetaan kuten ennenkin, eivätkä ne keskeytä ostajaa.
- Ostaja tietää tulleensa keskeytetyksi: vuoroviesti kertoo sen, ja ostaja voi reagoida hahmona.
- Ketjussa keskeyttävä puhe merkitään ✋-merkillä.
- Uusi asetus `VOICE_INTERRUPT` (`on` oletuksena, `off` palauttaa vanhan toiminnan).

## Capabilities

### New Capabilities

### Modified Capabilities
- `voice-input`: päälle puhuminen keskeyttää ostajan sen sijaan, että puhe ohitettaisiin
- `buyer-ai`: vuoroviesti kertoo, jos myyjä keskeytti ostajan

## Impact

- Koodi: `src/voice/interrupt.ts` (uusi, puhdas tunnistus), `src/voice/voice-line.ts`, `src/bot/games.ts`, `src/game/session.ts`, `src/ai/buyer.ts`, `src/ai/prompts.ts`, `src/config.ts`.
- Ympäristömuuttuja `VOICE_INTERRUPT` (`.env.example`).
- Tietosuoja ei muutu: ääni käsitellään edelleen vain muistissa, ja vain myyjän ääni vastaanotetaan.
- Riski: jos myyjän mikrofoni poimii ostajan äänen kaiuttimista eikä Discordin kaiunpoisto suodata sitä, ostaja voi keskeyttää itsensä. Äänenvoimakkuusraja ja 0,6 sekunnin kesto vähentävät tätä, ja asetus `VOICE_INTERRUPT=off` poistaa ominaisuuden.
- Vaatii testauksen oikealla äänikanavalla: yksikkötestit kattavat tunnistuksen ja ostajan viestin, mutta eivät Discordin ääntä.
