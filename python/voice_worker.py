"""Long-running helper for the app: keeps Kokoro (and Whisper, when used) loaded.

Protocol: one JSON request per line on stdin, one JSON reply per line on stdout.
  {"id": 1, "cmd": "scene", "narration": "...", "voice": "am_michael", "speed": 1, "tail": 0.5, "fps": 30, "out": "x.wav"}
  {"id": 2, "cmd": "preview", "text": "...", "voice": "am_michael", "speed": 1, "out": "x.wav"}
  {"id": 3, "cmd": "transcribe", "path": "x.wav"}
  {"id": 4, "cmd": "ping"}
Replies: {"id": 1, "ok": true, "result": {...}} or {"id": 1, "ok": false, "error": "..."}.
"""
import json
import os
import sys
import traceback

# Libraries print to stdout; keep stdout for replies only.
REPLY = sys.stdout
sys.stdout = sys.stderr
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

import voice  # noqa: E402

pipes = {}
whisper = None


def pipeline(voice_id):
    from kokoro import KPipeline
    lang = voice_id[0]
    if lang not in pipes:
        pipes[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    return pipes[lang]


def handle(req):
    cmd = req["cmd"]
    if cmd == "ping":
        return {"pong": True}
    if cmd == "scene":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        return voice.scene(pipeline(req["voice"]), req["narration"], req["voice"], float(req.get("speed", 1)),
                           float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"])
    if cmd == "preview":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        clean, _ = voice.parse(req["text"])
        audio, _ = voice.synth(pipeline(req["voice"]), clean or "Hello.", req["voice"], float(req.get("speed", 1)))
        sf.write(req["out"], audio, voice.SR)
        return {"seconds": len(audio) / voice.SR}
    if cmd == "transcribe":
        global whisper
        if whisper is None:
            from faster_whisper import WhisperModel
            whisper = WhisperModel("base.en", device="cpu", compute_type="int8")
        segments, _ = whisper.transcribe(req["path"], word_timestamps=True, beam_size=5, language="en")
        words = [{"text": w.word.strip(), "start": w.start, "end": w.end, "p": w.probability}
                 for seg in segments for w in (seg.words or [])]
        return {"words": words}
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
    except Exception as exc:  # report every failure to the app instead of dying
        traceback.print_exc()
        send({"id": req.get("id"), "ok": False, "error": f"{type(exc).__name__}: {exc}"})
