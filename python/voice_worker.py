"""Long-running helper for the app: keeps Kokoro (and Whisper, when used) loaded.

Protocol: one JSON request per line on stdin, one JSON reply per line on stdout.
  {"id": 1, "cmd": "scene", "narration": "...", "voice": "am_michael", "speed": 1, "tail": 0.5, "fps": 30, "out": "x.wav"}
  {"id": 2, "cmd": "preview", "text": "...", "voice": "am_michael", "speed": 1, "out": "x.wav"}
  {"id": 3, "cmd": "transcribe", "path": "x.wav", "model": "base.en", "language": "en", "prompt": ""}
  {"id": 5, "cmd": "probe", "path": "talk.mp4"}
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
whispers = {}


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
        pipe, speed = pipeline(req["voice"]), float(req.get("speed", 1))
        if req["voice"][0] != "a" and req["voice"][0] != "b":
            # Kokoro gives no word timings outside English: voice each marker part on its own.
            return voice.scene_parts(lambda text: voice.synth(pipe, text, req["voice"], speed)[0], voice.SR, req["narration"],
                                     float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"])
        return voice.scene(pipe, req["narration"], req["voice"], speed,
                           float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"])
    if cmd == "preview":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        clean, _ = voice.parse(req["text"])
        audio, _ = voice.synth(pipeline(req["voice"]), clean or "Hello.", req["voice"], float(req.get("speed", 1)))
        sf.write(req["out"], audio, voice.SR)
        return {"seconds": len(audio) / voice.SR}
    if cmd == "transcribe":
        name = req.get("model") or "base.en"
        if name not in whispers:
            from faster_whisper import WhisperModel
            whispers[name] = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 8)
        long = name != "base.en"
        segments, info = whispers[name].transcribe(
            req["path"], word_timestamps=True, beam_size=5, language=req.get("language") or "en",
            initial_prompt=req.get("prompt") or None, vad_filter=long, condition_on_previous_text=not long)
        words, sentences = [], []
        for seg in segments:
            # Whisper invents words ("you", "Thanks.") over silence or music; skip segments it is unsure of.
            if long and (seg.no_speech_prob > 0.5 and seg.avg_logprob < -0.7 or seg.compression_ratio > 2.6):
                continue
            seg_words =[{"text": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3), "p": round(w.probability, 3)}
                         for w in (seg.words or []) if w.word.strip()]
            words += seg_words
            if seg_words:
                sentences.append({"start": seg_words[0]["start"], "end": seg_words[-1]["end"], "text": seg.text.strip()})
            if long:
                log(f"progress {seg.end:.1f} {info.duration:.1f}")
        return {"words": words, "segments": sentences, "duration": info.duration}
    if cmd == "probe":
        import av
        with av.open(req["path"]) as box:
            stream = next((s for s in box.streams if s.type == "video"), None)
            if stream is None:
                raise ValueError("This file has no video picture")
            duration = float(box.duration / av.time_base) if box.duration else float(stream.duration * stream.time_base)
            return {"duration": duration, "width": stream.codec_context.width, "height": stream.codec_context.height,
                    "codec": stream.codec_context.name, "audio": any(s.type == "audio" for s in box.streams)}
    raise ValueError(f"unknown command {cmd}")


def log(text):
    sys.stderr.write(text + "\n")
    sys.stderr.flush()


def handle_online(req):
    """Models load offline for a quick start; when one is missing, go online once and fetch it."""
    try:
        return handle(req)
    except Exception as exc:
        if os.environ.get("HF_HUB_OFFLINE") != "1" or "offline" not in f"{type(exc).__name__} {exc}".lower() and "LocalEntryNotFound" not in type(exc).__name__:
            raise
        import huggingface_hub.constants as hub
        os.environ.pop("HF_HUB_OFFLINE", None)
        hub.HF_HUB_OFFLINE = False
        log("A model is missing locally; downloading it")
        return handle(req)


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
        send({"id": req.get("id"), "ok": True, "result": handle_online(req)})
    except Exception as exc:  # report every failure to the app instead of dying
        traceback.print_exc()
        send({"id": req.get("id"), "ok": False, "error": f"{type(exc).__name__}: {exc}"})
