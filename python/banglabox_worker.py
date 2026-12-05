"""BanglaBox voices: Bangladeshi Bengali that copies an actor's voice and emotion from a short reference clip.

Model: Banglabox/chatterbox-bangla-tts (Chatterbox + a Bangla LoRA adapter, MIT), kept loaded, CPU.
Voices: models/voicebank (scripts/voicebank.py), one reference clip per actor and emotion.
Runs in .venv-chatterbox. Same protocol as voice_worker.py:
  {"id": 1, "cmd": "scene", "narration": "...", "voice": "bb:bn:m1", "emotion": "angry", "speed": 1, "tail": 0.5, "fps": 30, "out": "x.wav"}
  {"id": 2, "cmd": "preview", "text": "...", "voice": "bb:bn:f2", "emotion": "neutral", "speed": 1, "out": "x.wav"}
  {"id": 3, "cmd": "ping"}

Each sentence is voiced on its own (long text drifts). A Bengali speech recogniser checks the words; a sentence
that comes out wrong is voiced again (up to three takes, the closest one wins).
"""
import difflib
import json
import os
import re
import sys
import traceback

REPLY = sys.stdout
sys.stdout = sys.stderr
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("TQDM_DISABLE", "1")  # no sampling progress bars in the log

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402

import voice  # noqa: E402  (shared helpers: markers, trimming, loudness, timing)

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.path.join(HERE, "..", "models", "voicebank")
MINE = os.path.join(HERE, "..", "models", "myvoices")  # your own voices (scripts/myvoice.py)
ASR_DIR = os.path.join(HERE, "..", "models", "bengaliai-whisper-medium-ct2")
REPO = "Banglabox/chatterbox-bangla-tts"
TAKES = 3
GOOD_ENOUGH = 0.12  # character error rate at which a take is accepted at once
# How strongly the delivery follows the reference's emotion (Chatterbox "exaggeration").
STRENGTH = {"neutral": 0.5, "happy": 0.6, "sad": 0.6, "angry": 0.7, "fear": 0.65, "surprise": 0.65, "disgust": 0.6}
state = {}
torch.set_num_threads(max(1, min(12, (os.cpu_count() or 8) // 2)))


def model_dir():
    from huggingface_hub import snapshot_download
    return snapshot_download(REPO)


def load():
    if "tts" in state:
        return state["tts"]
    root = model_dir()
    sys.path.insert(0, os.path.join(root, "inference"))
    import infer  # the authors' module: Chatterbox, normalisation, grapheme fix
    from peft import PeftModel
    mdir = os.path.join(root, "pretrained_models")
    vocab = int(open(os.path.join(root, "checkpoint", "NEW_VOCAB_SIZE.txt")).read().strip())
    base = infer.ChatterboxTTS.from_local(mdir, device="cpu")
    weights = base.t3.state_dict()
    cfg = base.t3.hp
    cfg.text_tokens_dict_size = vocab
    t3 = infer.resize_and_load_t3_weights(infer.T3(hp=cfg), weights)
    base.t3 = PeftModel.from_pretrained(t3, os.path.join(root, "checkpoint", "adapter"), is_trainable=False)
    infer.BanglaTTS._patch_graphemes(base.t3, os.path.join(mdir, "tokenizer.json"))
    base.t3.eval()
    base.s3gen.eval()
    base.ve.eval()
    base.device = "cpu"
    tts = infer.BanglaTTS.__new__(infer.BanglaTTS)
    tts.m, tts.sr, tts.root = base, base.sr, root
    import bn_norm
    state["tts"], state["infer"], state["bn_norm"] = tts, infer, bn_norm
    return tts


def asr():
    """Bengali speech recogniser for checking takes, or None when it is not there (then the first take is kept)."""
    if "asr" not in state:
        state["asr"] = None
        if os.path.exists(os.path.join(ASR_DIR, "model.bin")):
            from faster_whisper import WhisperModel
            state["asr"] = WhisperModel(ASR_DIR, device="cpu", compute_type="int8", cpu_threads=torch.get_num_threads())
    return state["asr"]


def bank():
    """The actor voices and your own voices, by id (read again when a new voice was added)."""
    listings = [(BANK, os.path.join(BANK, "voices.json")), (MINE, os.path.join(MINE, "voices.json"))]
    stamp = tuple(os.path.getmtime(p) if os.path.exists(p) else 0 for _, p in listings)
    if state.get("bank_stamp") != stamp:
        voices = {}
        for root, path in listings:
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    voices.update({v["id"]: {**v, "dir": os.path.join(root, v["key"])} for v in json.load(f)["voices"]})
        state["bank"], state["bank_stamp"] = voices, stamp
    return state["bank"]


def reference(voice_id, emotion):
    v = bank().get(voice_id) or next(iter(bank().values()))
    pick = emotion if emotion in v["emotions"] else "neutral"
    return os.path.join(v["dir"], f"{pick}.wav"), pick


from bn_text import prepare  # noqa: E402  (acronyms, digits, years)


def letters(text):
    """What a sentence sounds like, as Bengali letters only: numbers in words, no punctuation or spaces."""
    for_cer = getattr(state.get("bn_norm"), "for_cer", None)
    text = prepare(text)
    return for_cer(text) if for_cer else re.sub(r"[^ঀ-৿]", "", text)


def error_rate(expected, heard):
    a, b = letters(expected), letters(heard)
    if not a:
        return 0.0
    return 1 - difflib.SequenceMatcher(None, a, b).ratio()


def take(text, ref, emotion, seed):
    tts = load()
    torch.manual_seed(seed)
    gen = dict(state["infer"].GEN)
    gen["exaggeration"] = STRENGTH.get(emotion, 0.5)
    norm = state["infer"]._stage2_norm
    spoken = norm(text) if norm else text
    with torch.no_grad():
        wav = tts.m.generate(text="[bn]" + spoken, audio_prompt_path=ref, **gen)
    wav = (wav[0] if isinstance(wav, tuple) else wav).squeeze().cpu().numpy().astype(np.float32)
    return voice.trim(wav, tts.sr)


def transcribe(wav, sr):
    """What the Bengali recogniser hears."""
    import librosa
    audio = librosa.resample(wav, orig_sr=sr, target_sr=16000) if sr != 16000 else wav
    # This fine-tune was trained without timestamps: with them it drops the first syllable it hears.
    segments, _ = asr().transcribe(audio, language="bn", beam_size=3, vad_filter=False, without_timestamps=True)
    return "".join(s.text for s in segments)


def synth(text, voice_id, emotion, speed):
    text = prepare(text)
    sr = load().sr
    if not re.search(r"[ঀ-৿]", text):
        return np.zeros(int(0.2 * sr), dtype=np.float32)
    ref, emotion = reference(voice_id, emotion)
    best, best_err, errors = None, 2.0, []
    for n in range(TAKES):
        wav = take(text, ref, emotion, seed=1000 + n * 17 + len(text))
        if asr() is None:
            best = wav
            break
        err = error_rate(text, transcribe(wav, sr))
        print(f"take {n + 1}: error {err:.2f} for {text[:40]}", flush=True)
        if err < best_err:
            best, best_err = wav, err
        # Good, or the same score as an earlier take: then the checker hears dialect its own way, not a mistake.
        if err <= GOOD_ENOUGH or any(abs(err - e) < 0.03 for e in errors):
            break
        errors.append(err)
    if abs(speed - 1) > 0.03:
        import librosa
        best = librosa.effects.time_stretch(best, rate=speed)
    return best


def handle(req):
    cmd = req["cmd"]
    if cmd == "ping":
        return {"pong": True}
    emotion = str(req.get("emotion") or "neutral")
    speed = float(req.get("speed", 1))
    if cmd == "scene":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        return voice.scene_parts(lambda text: synth(text, req["voice"], emotion, speed), load().sr, req["narration"],
                                 float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"])
    if cmd == "preview":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        clean, _ = voice.parse(req["text"])
        sr = load().sr
        audio = synth(clean or "আসসালামু আলাইকুম।", req["voice"], emotion, speed)
        sf.write(req["out"], audio, sr)
        return {"seconds": len(audio) / sr}
    raise ValueError(f"unknown command {cmd}")


def send(obj):
    REPLY.write(json.dumps(obj) + "\n")
    REPLY.flush()


if __name__ == "__main__":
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
