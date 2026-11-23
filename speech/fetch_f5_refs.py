"""Hakee ostajien F5-referenssiäänet luettelon speech/f5_voices.json mukaan.

Käyttö:  speech\\.venv\\Scripts\\python speech\\fetch_f5_refs.py [--force]

Lähteet:
- LibriVox (public domain, kenttä "url"): luvusta ladataan vain tarvittava alku (HTTP Range) ja leikataan kohta start + duration.
- F5-mallin oma esimerkkiääni (source "f5-model", kentät "hf_repo" ja "hf_file") Hugging Facesta.
Valinnainen "pitch" muuttaa sävelkorkeutta säilyttäen tempon (> 1 = kimeämpi, < 1 = matalampi).

Tulos: speech/voices/f5-refs/<ostaja>.wav (24 kHz mono) + <ostaja>.txt. Olemassa olevia ei korvata ilman
--forcea (esim. itse nauhoitettu ääni säilyy).
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

HERE = Path(__file__).parent
MANIFEST = HERE / "f5_voices.json"
OUT = HERE / "voices" / "f5-refs"
NO_WINDOW = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
BYTES_PER_SECOND = 64_000 // 8  # LibriVoxin 64 kbps MP3


def sample_rate(path: Path) -> int:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate", "-of", "csv=p=0", str(path)],
        capture_output=True,
        text=True,
        check=True,
        creationflags=NO_WINDOW,
    ).stdout
    return int(out.strip())


def convert(src: Path, dst: Path, start: float | None, duration: float | None, pitch: float) -> None:
    cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    if start is not None:
        cmd += ["-ss", str(start)]
    if duration is not None:
        cmd += ["-t", str(duration)]
    cmd += ["-i", str(src)]
    if pitch != 1.0:
        sr = sample_rate(src)
        cmd += ["-af", f"asetrate={int(sr * pitch)},aresample=24000,atempo={1 / pitch:.4f}"]
    cmd += ["-ac", "1", "-ar", "24000", str(dst)]
    subprocess.run(cmd, check=True, creationflags=NO_WINDOW)


def download_hf(repo: str, file: str, tmp: Path) -> Path:
    from huggingface_hub import hf_hub_download

    return Path(hf_hub_download(repo, file, local_dir=str(tmp)))


def main() -> None:
    force = "--force" in sys.argv
    voices = json.loads(MANIFEST.read_text(encoding="utf-8"))["voices"]
    OUT.mkdir(parents=True, exist_ok=True)
    for persona, v in voices.items():
        wav, txt = OUT / f"{persona}.wav", OUT / f"{persona}.txt"
        if wav.exists() and not force:
            print(f"{persona}: on jo olemassa, ohitetaan (--force korvaa)")
            continue
        pitch = float(v.get("pitch", 1.0))
        with tempfile.TemporaryDirectory() as tmp:
            if v.get("source") == "f5-model":
                src = download_hf(v["hf_repo"], v["hf_file"], Path(tmp))
                convert(src, wav, None, None, pitch)
                label = v["description"]
            else:
                src = Path(tmp) / "luku.mp3"
                end_byte = int((v["start"] + v["duration"] + 10) * BYTES_PER_SECOND)
                subprocess.run(["curl", "-sSL", "-f", "-r", f"0-{end_byte}", "-o", str(src), v["url"]], check=True, creationflags=NO_WINDOW)
                convert(src, wav, v["start"], v["duration"], pitch)
                label = f"{v['reader']} ({v['book']}, luku {v['section']})"
        txt.write_text(v["text"], encoding="utf-8")
        print(f"{persona}: {label}{f', sävelkorkeus x{pitch}' if pitch != 1.0 else ''}")


if __name__ == "__main__":
    main()
