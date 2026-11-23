"""F5-TTS-puhesynteesi (suomi) puhepalvelulle.

Malli: AsmoKoskinen/F5-TTS_Finnish_Model, versio v1 (2025-03-23), lisenssi CC BY-NC 4.0: EI kaupallista käyttöä.
F5 kloonaa äänen lyhyestä referenssinäytteestä: jokaisella ostajalla on oma näyte kansiossa
speech/voices/f5-refs/<nimi>.wav + <nimi>.txt (näytteen tarkka teksti).

Mallikortin mukaan malli ei ymmärrä numeroita: botti muuttaa numerot sanoiksi ennen kuin teksti tulee tänne.
"""

from __future__ import annotations

import contextlib
import io
import sys
import threading
from pathlib import Path

HERE = Path(__file__).parent
MODEL_DIR = HERE / "voices" / "f5"
REFS_DIR = HERE / "voices" / "f5-refs"
CKPT = MODEL_DIR / "model_last_20250323.safetensors"
VOCAB = MODEL_DIR / "vocab.txt"
# Laskentavaiheet: 16 on testeissä yhtä laadukas kuin oletus 32 mutta ~1,8x nopeampi (~1,25 s per repliikki).
NFE_STEPS = 16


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

    def synthesize_wav(self, text: str, ref: str, speed: float = 1.0) -> bytes:
        """Palauttaa WAV-tiedoston (24 kHz mono) tavuina."""
        import soundfile as sf

        if self.state != "ready" or self._tts is None:
            raise RuntimeError(f"F5 {self.state}")
        if ref not in self.refs:
            raise KeyError(f"tuntematon F5-ääni: {ref}")
        ref_wav, ref_text = self.refs[ref]
        with self._lock, _quiet():
            wav, sr, _ = self._tts.infer(
                str(ref_wav), ref_text, text, nfe_step=NFE_STEPS, speed=speed, show_info=lambda *a: None, progress=None
            )
        buf = io.BytesIO()
        sf.write(buf, wav, sr, format="WAV")
        return buf.getvalue()
