"""Bengali and Hindi voices with AI4Bharat Indic Parler-TTS (Apache 2.0), kept loaded.

Runs in its own environment (.venv-indic, made by scripts/setup-indic.ps1) because Parler-TTS needs
different library versions than Kokoro. Same protocol as voice_worker.py:
  {"id": 1, "cmd": "scene", "narration": "...", "voice": "indic:bn:Arjun", "speed": 1, "tail": 0.5, "fps": 30, "out": "x.wav"}
  {"id": 2, "cmd": "preview", "text": "...", "voice": "indic:hi:Rohit", "speed": 1, "out": "x.wav"}
  {"id": 3, "cmd": "ping"}
The model is gated on Hugging Face: accept its terms once, and the app passes your token as HF_TOKEN.
"""
import json
import os
import sys
import traceback
import zlib

REPLY = sys.stdout
sys.stdout = sys.stderr
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

import voice  # noqa: E402  (shared helpers: markers, trimming, loudness, timing)

MODEL_ID = "ai4bharat/indic-parler-tts"
state = {}


def load():
    if "model" not in state:
        import torch
        from parler_tts import ParlerTTSForConditionalGeneration
        from transformers import AutoTokenizer
        torch.set_num_threads(max(1, (os.cpu_count() or 8) - 2))
        model = ParlerTTSForConditionalGeneration.from_pretrained(MODEL_ID).to("cpu").eval()
        state.update(
            torch=torch,
            model=model,
            prompt_tok=AutoTokenizer.from_pretrained(MODEL_ID),
            desc_tok=AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path),
            sr=model.config.sampling_rate,
        )
    return state


def describe(speaker, speed):
    pace = "a slightly slow" if speed < 0.95 else "a slightly fast" if speed > 1.05 else "a moderate"
    return (f"{speaker} speaks at {pace} pace with a clear, friendly and expressive tone. "
            "The recording is of very high quality, with the speaker's voice sounding clear and very close up.")


def synth(text, voice_id, speed):
    s = load()
    speaker = voice_id.split(":")[-1]
    torch = s["torch"]
    # Same text and voice -> same audio, so re-voicing a scene is stable.
    torch.manual_seed(zlib.crc32(f"{voice_id}|{text}".encode("utf-8")))
    desc = s["desc_tok"](describe(speaker, speed), return_tensors="pt")
    prompt = s["prompt_tok"](text, return_tensors="pt")
    with torch.inference_mode():
        out = s["model"].generate(input_ids=desc.input_ids, attention_mask=desc.attention_mask,
                                  prompt_input_ids=prompt.input_ids, prompt_attention_mask=prompt.attention_mask)
    return out.cpu().numpy().squeeze().astype(np.float32)


def handle(req):
    cmd = req["cmd"]
    if cmd == "ping":
        return {"pong": True}
    if cmd == "warm":
        load()
        return {"ready": True}
    if cmd == "scene":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        speed = float(req.get("speed", 1))
        return voice.scene_parts(lambda text: synth(text, req["voice"], speed), load()["sr"], req["narration"],
                                 float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"])
    if cmd == "preview":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        clean, _ = voice.parse(req["text"])
        audio = voice.trim(synth(clean or "নমস্কার", req["voice"], float(req.get("speed", 1))), load()["sr"])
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
        message = f"{type(exc).__name__}: {exc}"
        if "gated" in message.lower() or "401" in message or "403" in message:
            message = ("The Bengali/Hindi voice model needs access: accept its terms at "
                       "huggingface.co/ai4bharat/indic-parler-tts and add your Hugging Face token in Settings.")
        send({"id": req.get("id"), "ok": False, "error": message})
