"""Asentaa paikallisen puhepalvelun: virtuaaliympäristö speech/.venv, Piper, Whisper ja suomenkielinen Piper-ääni.

Käyttö:  npm run speech:setup             (Piper + Whisper)
         npm run speech:setup -- --f5     (lisäksi F5-TTS: PyTorch CUDA 12.8, malli ~1,35 GB, ostajien referenssiäänet)

Piper-ääni: fi_FI-harri-medium (rhasspy/piper-voices, Hugging Face). Äänen koulutusdata: CC0.
F5-malli: AsmoKoskinen/F5-TTS_Finnish_Model v1 (2025-03-23), lisenssi CC BY-NC 4.0 (ei kaupallista käyttöä).
"""

from __future__ import annotations

import subprocess
import sys
import urllib.request
import venv
from pathlib import Path

# Windows-konsoli ja pm2-lokit: tulosteet aina UTF-8:na (ääkköset).
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

HERE = Path(__file__).parent
VENV = HERE / ".venv"
VOICES = HERE / "voices"
VOICE_BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/fi/fi_FI/harri/medium/"
VOICE_FILES = ["fi_FI-harri-medium.onnx", "fi_FI-harri-medium.onnx.json"]

F5_REPO = "AsmoKoskinen/F5-TTS_Finnish_Model"
F5_DIR = "model_commonvoice_fi_librivox_fi_vox_populi_fi_20250323/"
F5_FILES = ["model_last_20250323.safetensors", "vocab.txt"]
TORCH = ["torch==2.11.0+cu128", "torchaudio==2.11.0+cu128"]
TORCH_INDEX = "https://download.pytorch.org/whl/cu128"


def pip(python: Path, *args: str) -> None:
    subprocess.run([str(python), "-m", "pip", "install", "-q", *args], check=True)


def setup_f5(python: Path) -> None:
    print("F5: asennetaan PyTorch (CUDA 12.8) ja f5-tts ...")
    pip(python, *TORCH, "--index-url", TORCH_INDEX)
    constraints = HERE / "constraints-f5.txt"
    constraints.write_text("\n".join(TORCH) + "\n", encoding="utf-8")
    pip(python, "-c", str(constraints), "--extra-index-url", TORCH_INDEX, "f5-tts==1.1.22")

    target = VOICES / "f5"
    target.mkdir(parents=True, exist_ok=True)
    missing = [f for f in F5_FILES if not (target / f).exists()]
    if missing:
        print(f"F5: ladataan malli ({', '.join(missing)}) Hugging Facesta ...")
        code = (
            "import shutil,sys\n"
            "from huggingface_hub import hf_hub_download\n"
            f"for f in {missing!r}:\n"
            f"    p = hf_hub_download({F5_REPO!r}, {F5_DIR!r} + f)\n"
            f"    shutil.copy(p, {str(target)!r})\n"
            "    print('  ok', f)\n"
        )
        subprocess.run([str(python), "-c", code], check=True)
    else:
        print("F5: malli löytyy jo.")

    print("F5: haetaan ostajien referenssiäänet LibriVoxista (public domain) ...")
    if subprocess.run([str(python), str(HERE / "fetch_f5_refs.py")]).returncode != 0:
        print("F5: LibriVox-haku epäonnistui, puuttuvat äänet tehdään Piperillä.")
    subprocess.run([str(python), str(HERE / "make_f5_refs.py")], check=True)
    print("F5 valmis. Ota käyttöön: TTS_PROVIDER=f5 tiedostoon .env ja npm run bot:restart")


def main() -> None:
    python = VENV / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not python.exists():
        print(f"Luodaan virtuaaliympäristö {VENV} ...")
        venv.create(VENV, with_pip=True)
    print("Asennetaan riippuvuudet ...")
    subprocess.run([str(python), "-m", "pip", "install", "-q", "--upgrade", "pip"], check=True)
    pip(python, "-r", str(HERE / "requirements.txt"))

    VOICES.mkdir(exist_ok=True)
    for name in VOICE_FILES:
        target = VOICES / name
        if target.exists():
            print(f"Ääni löytyy jo: {name}")
            continue
        print(f"Ladataan {name} ...")
        urllib.request.urlretrieve(VOICE_BASE + name, target)

    if "--f5" in sys.argv:
        setup_f5(python)

    print("Valmis. Käynnistä palvelu: npm run bot:start (pm2) tai speech\\.venv\\Scripts\\python speech\\server.py")


if __name__ == "__main__":
    main()
