"""F5-TTS-puhesynteesi (suomi) puhepalvelulle.

Malli: AsmoKoskinen/F5-TTS_Finnish_Model, versio v1 (2025-03-23), lisenssi CC BY-NC 4.0: EI kaupallista käyttöä.
F5 kloonaa äänen lyhyestä referenssinäytteestä: jokaisella ostajalla on oma näyte kansiossa
speech/voices/f5-refs/<nimi>.wav + <nimi>.txt (näytteen tarkka teksti).

Mallikortin mukaan malli ei ymmärrä numeroita: botti muuttaa numerot sanoiksi ennen kuin teksti tulee tänne.
"""

from __future__ import annotations

import contextlib
import io
import os
import sys
import threading
from pathlib import Path

HERE = Path(__file__).parent
MODEL_DIR = HERE / "voices" / "f5"
REFS_DIR = HERE / "voices" / "f5-refs"
CKPT = MODEL_DIR / "model_last_20250323.safetensors"
VOCAB = MODEL_DIR / "vocab.txt"
# Laskentavaiheet (env F5_NFE_STEPS): 16 on testeissä yhtä laadukas kuin 32 mutta ~2x nopeampi (~1,25 s per repliikki).
NFE_STEPS = int(os.environ.get("F5_NFE_STEPS", "16"))
# Kestoarvion väljyys: lyhyimmänkin repliikin puhe vähintään MIN_SPEECH_S, arvio x DURATION_SLACK
# ja jokaiselle välimerkille PAUSE_S taukoa.
MIN_SPEECH_S = 1.4
DURATION_SLACK = float(os.environ.get("F5_DURATION_SLACK", "1.05"))
PAUSE_S = float(os.environ.get("F5_PAUSE_S", "0.10"))


def _patch_torchaudio_load() -> None:
    """torchaudio 2.9+ lukee tiedostot torchcodecilla, joka vaatii FFmpegin jaetut DLL:t. Luetaan soundfilellä."""
    import soundfile as sf
    import torch
    import torchaudio

    def load(path, *args, **kwargs):  # noqa: ANN001, ANN002, ANN003
        data, sr = sf.read(str(path), dtype="float32", always_2d=True)
        return torch.from_numpy(data.T.copy()), sr

    torchaudio.load = load


def _quiet() -> contextlib.ExitStack:
    """F5-kirjasto tulostaa puhuttavan tekstin (gen_text ...). Tekstiä ei saa päätyä lokeihin, joten tuloste vaimennetaan."""
    stack = contextlib.ExitStack()
    stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
    return stack


class F5Engine:
    def __init__(self) -> None:
        self.state = "loading"
        self._tts = None
        self._lock = threading.Lock()
        self.refs: dict[str, tuple[Path, str]] = {}

    def available(self) -> bool:
        return CKPT.exists() and VOCAB.exists()

    def load_refs(self) -> None:
        refs: dict[str, tuple[Path, str]] = {}
        if REFS_DIR.is_dir():
            for wav in sorted(REFS_DIR.glob("*.wav")):
                txt = wav.with_suffix(".txt")
                if txt.exists():
                    refs[wav.stem] = (wav, txt.read_text(encoding="utf-8").strip())
        self.refs = refs

    def load(self) -> None:
        """Ladataan taustasäikeessä. Epäonnistuminen ei kaada palvelua: Piper toimii varalla."""
        if not self.available():
            self.state = "unavailable"
            print("F5 ei käytössä: mallia ei löydy kansiosta speech/voices/f5 (npm run speech:setup -- --f5).", flush=True)
            return
        try:
            _patch_torchaudio_load()
            from f5_tts.api import F5TTS

            self.load_refs()
            if not self.refs:
                raise RuntimeError("referenssiääniä ei löydy kansiosta speech/voices/f5-refs (python speech/make_f5_refs.py)")
            tts = F5TTS(model="F5TTS_v1_Base", ckpt_file=str(CKPT), vocab_file=str(VOCAB), device="cuda")
            wav, text = next(iter(self.refs.values()))
            with _quiet():
                tts.infer(str(wav), text, "Hei, tervetuloa.", nfe_step=NFE_STEPS, show_info=lambda *a: None, progress=None)
            self._tts = tts
            self.state = "ready"
            print(f"F5 valmis (cuda), äänet: {', '.join(self.refs)}", flush=True)
        except Exception as err:  # noqa: BLE001
            self.state = "unavailable"
            print(f"F5 ei käytettävissä: {type(err).__name__}: {err}", file=sys.stderr, flush=True)

    @staticmethod
    def _duration(ref_wav: Path, ref_text: str, text: str, speed: float) -> float:
        """Kokonaiskesto (referenssi + uusi puhe, sekunteina) F5:lle.

        F5 arvioi oletuksena keston pelkästä merkkimäärästä referenssin puhenopeudella. Välimerkkien tauot jäävät
        huomiotta, ja lyhyissä repliikeissä (esim. "ok. mitä." tai "Okei, no joo, kerro sitten.") kesto loppuu
        kesken: alun tai lopun sanat jäävät pois. Annetaan väljyyttä ja jokaiselle välimerkille oma tauko.
        """
        import soundfile as sf

        ref_s = sf.info(str(ref_wav)).duration
        estimate = ref_s / max(len(ref_text.encode("utf-8")), 1) * len(text.encode("utf-8")) / speed
        pauses = PAUSE_S * sum(text.count(c) for c in ".,!?;:")
        return ref_s + max(MIN_SPEECH_S, estimate * DURATION_SLACK + pauses)

    def synthesize_wav(self, text: str, ref: str, speed: float = 1.0) -> bytes:
        """Palauttaa WAV-tiedoston (24 kHz mono) tavuina."""
        import soundfile as sf

        if self.state != "ready" or self._tts is None:
            raise RuntimeError(f"F5 {self.state}")
        if ref not in self.refs:
            raise KeyError(f"tuntematon F5-ääni: {ref}")
        ref_wav, ref_text = self.refs[ref]
        # Suomimalli on koulutettu pienaakkosilla: iso alkukirjain jää ääntämättä ("Äiti" -> "iti", "Aion" -> "ion").
        ref_text, text = ref_text.lower(), text.lower()
        with self._lock, _quiet():
            wav, sr, _ = self._tts.infer(
                str(ref_wav),
                ref_text,
                text,
                nfe_step=NFE_STEPS,
                speed=speed,
                fix_duration=self._duration(ref_wav, ref_text, text, speed),
                show_info=lambda *a: None,
                progress=None,
            )
        buf = io.BytesIO()
        sf.write(buf, wav, sr, format="WAV")
        return buf.getvalue()
