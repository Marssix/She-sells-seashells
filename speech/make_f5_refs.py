"""Luo varalle synteettiset F5-referenssiäänet Piperillä (ei kenenkään oikean ihmisen ääni).
Oletuksena ostajat käyttävät LibriVox-ääniä (speech/fetch_f5_refs.py); tämä täydentää vain puuttuvat.

Käyttö:  speech\\.venv\\Scripts\\python speech\\make_f5_refs.py
Tulos:   speech/voices/f5-refs/<ostaja>.wav (24 kHz mono) + <ostaja>.txt (näytteen teksti)

F5 kloonaa näytteen äänen ja puhetavan. Oman tai kaverin äänen (luvalla!) voi ottaa käyttöön korvaamalla
tiedoston <ostaja>.wav 6–12 s äänitteellä ja kirjoittamalla tiedostoon <ostaja>.txt täsmälleen, mitä siinä sanotaan.
"""

from __future__ import annotations

import io
import subprocess
import sys
import wave
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

from piper import PiperVoice, SynthesisConfig  # noqa: E402

HERE = Path(__file__).parent
OUT = HERE / "voices" / "f5-refs"
VOICE = HERE / "voices" / "fi_FI-harri-medium.onnx"
NO_WINDOW = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0

# ostaja: (length_scale, sävelkorkeus, hahmolle tyypillinen lause)
REFS = {
    "pirkko": (1.2, 1.35, "Voi hyvänen aika, kuulkaas. Mirri-kissa nukkuu taas sohvalla, ja minä keitin juuri kahvit. Istukaa hetkeksi."),
    "jarmo": (0.95, 0.95, "Käydään tämä asia läpi numeroina. Mikä on hinta, mikä on takaisinmaksuaika ja mitkä ovat takuuehdot?"),
    "niko": (0.85, 1.08, "Moi, tää on ihan järkyttävän hyvä juttu! Mä teen tästä podcastiin jakson, ja kaikki haluaa tän heti."),
    "veeti": (1.05, 1.18, "Okei, no joo. Ihan sama mulle oikeestaan, mut näytä nyt sitten, mikä se on."),
    "raimo": (1.1, 0.82, "Kuule kaveri, mä oon tehny kauppaa torilla kolkyt vuotta. Mä tiedän heti, onko tavara minkään arvosta."),
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    voice = PiperVoice.load(str(VOICE))
    rate = voice.config.sample_rate
    force = "--force" in sys.argv
    for name, (length_scale, pitch, text) in REFS.items():
        if (OUT / f"{name}.wav").exists() and not force:
            print(f"{name}: referenssi on jo olemassa, ohitetaan (--force korvaa)")
            continue
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=length_scale))
        af = f"asetrate={int(rate * pitch)},aresample=24000,atempo={1 / pitch:.4f}"
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "wav", "-i", "pipe:0", "-af", af, "-ac", "1", "-ar", "24000", str(OUT / f"{name}.wav")],
            input=buf.getvalue(),
            check=True,
            creationflags=NO_WINDOW,
        )
        (OUT / f"{name}.txt").write_text(text, encoding="utf-8")
        print(f"{name}: {OUT / (name + '.wav')}")


if __name__ == "__main__":
    main()
