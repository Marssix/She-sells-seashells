# Tasks

## 1. Tunnistus ja toisto

- [x] 1.1 `src/voice/interrupt.ts`: `InterruptDetector` (RMS-raja ja 0,6 s kuuluvaa puhetta, ilmoittaa kerran)
- [x] 1.2 `VoiceLine`: `interrupt()` pysäyttää toiston ja perii jonon (sukupolvinumero); `listen` käyttää tunnistinta ja välittää `interrupted`-tiedon
- [x] 1.3 `VOICE_INTERRUPT` (`on` | `off`) asetuksiin ja `.env.example`:en

## 2. Peli ja ostaja

- [x] 2.1 `GameSession.handleSellerMessage(text, { interrupted })` ja `Buyer.respond(state, text, context)`
- [x] 2.2 `buildTurnMessage`: rivi keskeytyksestä `<pelitila>`-lohkoon
- [x] 2.3 `GameManager.onSpeech`: ✋-merkintä ja tiedon välitys

## 3. Testit ja tarkistus

- [x] 3.1 Testit: tunnistin (raja, kesto, kerran), vuoroviesti, istunto välittää tiedon, asetus
- [x] 3.2 typecheck, lint, testit ja `openspec validate --all --strict`
- [ ] 3.3 Testaus oikealla äänikanavalla: keskeytys kuulokkeilla ja kaiuttimilla (ylläpitäjä)
