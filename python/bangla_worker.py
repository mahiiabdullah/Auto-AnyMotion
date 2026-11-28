"""Bangladeshi Bengali voice: EMTIAZZ/bangladeshi-bangla-tts-vits (VITS, Apache 2.0), kept loaded.

Runs in its own environment (.venv-bangla, made by scripts/setup-indic.ps1). Same protocol as voice_worker.py:
  {"id": 1, "cmd": "scene", "narration": "...", "voice": "bd:bn:Dhaka", "speed": 1, "tail": 0.5, "fps": 30, "out": "x.wav"}
  {"id": 2, "cmd": "preview", "text": "...", "voice": "bd:bn:Dhaka", "speed": 1, "out": "x.wav"}
  {"id": 3, "cmd": "ping"}
"""
import json
import os
import re
import sys
import traceback

REPLY = sys.stdout
sys.stdout = sys.stderr
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

import voice  # noqa: E402  (shared helpers: markers, trimming, loudness, timing)

REPO = "EMTIAZZ/bangladeshi-bangla-tts-vits"
state = {}
ASCII_TO_BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def load():
    if "tts" not in state:
        from huggingface_hub import hf_hub_download
        from TTS.utils.synthesizer import Synthesizer
        state["tts"] = Synthesizer(tts_checkpoint=hf_hub_download(REPO, "pytorch_model.pth"),
                                   tts_config_path=hf_hub_download(REPO, "config.json"), use_cuda=False)
        state["sr"] = state["tts"].output_sample_rate
    return state


LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", ["এ", "বি", "সি", "ডি", "ই", "এফ", "জি", "এইচ", "আই", "জে", "কে", "এল", "এম",
                                                  "এন", "ও", "পি", "কিউ", "আর", "এস", "টি", "ইউ", "ভি", "ডাবলিউ", "এক্স", "ওয়াই", "জেড"]))


def spell(match):
    """The model reads Bengali letters only: say single letters and acronyms (x, AI, GPU) by their letter names."""
    word = match.group(0)
    if len(word) == 1 or (word.isupper() and len(word) <= 6):
        return "".join(LETTERS[c] for c in word.lower())
    return word


def normalize(text):
    """Numbers to Bengali words; Latin letters to letter names; tidy spaces."""
    from bnnumerizer import numerize
    text = re.sub(r"[A-Za-z]+", spell, text)
    text = re.sub(r"(?<=\d),(?=\d{3})", "", text).translate(ASCII_TO_BN)

    def words(match):
        try:
            said = numerize(match.group(0))
        except Exception:  # keep the digits rather than fail the whole scene
            return match.group(0)
        return " " + re.sub("লক্(?!ষ)", "লক্ষ", said) + " "

    text = re.sub(r"[০-৯]+(?:\.[০-৯]+)?", words, text)
    return re.sub(r"\s+", " ", text).strip()


def synth(text, speed):
    s = load()
    wav = np.asarray(s["tts"].tts(normalize(text)), dtype=np.float32)
    if abs(speed - 1) > 0.02:
        # Simple resample for speed (changes pitch slightly; fine for small steps).
        idx = np.arange(0, len(wav), speed)
        wav = np.interp(idx, np.arange(len(wav)), wav).astype(np.float32)
    return wav


def handle(req):
    cmd = req["cmd"]
    if cmd == "ping":
        return {"pong": True}
    if cmd == "scene":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        speed = float(req.get("speed", 1))
        return voice.scene_parts(lambda text: synth(text, speed), load()["sr"], req["narration"],
                                 float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"])
    if cmd == "preview":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        clean, _ = voice.parse(req["text"])
        audio = voice.trim(synth(clean or "নমস্কার", float(req.get("speed", 1))), load()["sr"])
        sf.write(req["out"], audio, load()["sr"])
        return {"seconds": len(audio) / load()["sr"]}
    raise ValueError(f"unknown command {cmd}")


def send(obj):
    REPLY.write(json.dumps(obj) + "\n")
    REPLY.flush()


send({"ready": True})
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        req = json.loads(line)
    except json.JSONDecodeError:
        continue
    try:
        send({"id": req.get("id"), "ok": True, "result": handle(req)})
    except Exception as exc:
        traceback.print_exc()
        send({"id": req.get("id"), "ok": False, "error": f"{type(exc).__name__}: {exc}"})
