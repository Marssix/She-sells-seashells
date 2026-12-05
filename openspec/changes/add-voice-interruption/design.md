# Design

## Tunnistus

`InterruptDetector` (puhdas luokka) saa Discordin puretut PCM-palat (48 kHz, stereo, s16le). Se laskee jokaisen palan RMS-äänenvoimakkuuden ja summaa vain palat, joiden voimakkuus ylittää rajan (oletus 600 / 32768, noin −35 dBFS). Kun kuuluvaa puhetta on kertynyt 0,6 s, tunnistin ilmoittaa keskeytyksestä kerran.

- Raja suodattaa kaiun ja taustakohinan, jotka ovat tyypillisesti hiljaisempia kuin suoraan mikrofoniin puhuttu ääni.
- 0,6 s on pidempi kuin yskäisy tai "mm" (`MIN_UTTERANCE_S` on 0,4 s), mutta lyhyt verrattuna ostajan repliikkiin (2–6 s).

## Toisto

`VoiceLine` saa sukupolvinumeron: `say()` tallentaa nykyisen numeron, ja `interrupt()` kasvattaa sitä ja pysäyttää soittimen. Jonossa odottavat repliikit näkevät eri numeron ja ohitetaan, joten keskeytetty ostaja ei jatka seuraavaa lausettaan.

## Puheenvuoron käsittely

| Alkoi ostajan puhuessa | Keskeytys tunnistettu | Toiminta |
|---|---|---|
| ei | – | käsitellään normaalisti (ennallaan) |
| kyllä | kyllä | ostaja vaikenee, puhe käsitellään vuorona (`interrupted: true`) |
| kyllä | ei | ohitetaan (ennallaan: kaiku tai lyhyt ääni) |

Kun `VOICE_INTERRUPT=off`, tunnistinta ei käytetä, eli toiminta on täsmälleen sama kuin ennen.

## Ostajan tieto keskeytyksestä

`GameSession.handleSellerMessage(text, { interrupted })` välittää tiedon ostajalle (`Buyer.respond(state, text, context)`), ja `buildTurnMessage` lisää `<pelitila>`-lohkoon rivin "Myyjä keskeytti puheesi kesken lauseen." Järjestelmäprompti ei muutu (välimuisti säilyy).
