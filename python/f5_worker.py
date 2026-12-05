"""F5 voices: Bangladeshi Bengali that copies a speaker's voice, rhythm and accent from a reference clip.

Model: actorcritic/IndicF5_Bangladeshi (IndicF5, an F5-TTS model, trained further on Bangladeshi speech; MIT), CPU.
Voices: the BanglaBox voice bank (models/voicebank, 20 SUBESCO actors) and your own voices (models/myvoices,
scripts/myvoice.py). Ids f5:bn:<key>, e.g. f5:bn:m5 or f5:bn:my-friend. Runs in .venv-f5. Same protocol as voice_worker.py:
  {"id": 1, "cmd": "scene", "narration": "...", "voice": "f5:bn:m1", "emotion": "angry", "speed": 1, "tail": 0.5, "fps": 30, "out": "x.wav"}
  {"id": 2, "cmd": "preview", "text": "...", "voice": "f5:bn:my-friend", "speed": 1, "out": "x.wav"}
  {"id": 3, "cmd": "ping"}

Pronunciation: every word's final vowel is written out (bn_pron: মিছিল্ silent, ছিলো spoken), so the model does not
add the Kolkata "o" (মিছিলো). Each sentence is checked by a Bengali speech recogniser; words still heard with an extra
vowel are forced silent and the sentence is voiced again (up to three takes, the closest wins).
"""
import difflib
import glob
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
import torch  # noqa: E402

import bn_pron  # noqa: E402
import voice  # noqa: E402  (shared helpers: markers, trimming, loudness, timing)
from bn_text import prepare  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.path.join(HERE, "..", "models", "voicebank")
MINE = os.path.join(HERE, "..", "models", "myvoices")
ASR_DIR = os.path.join(HERE, "..", "models", "bengaliai-whisper-medium-ct2")
REPO = "actorcritic/IndicF5_Bangladeshi"
NORM_REPO = "Banglabox/chatterbox-bangla-tts"  # its inference/bn_norm.py says numbers, titles and honorifics
TAKES = 3
GOOD_ENOUGH = 0.08
NFE = int(os.environ.get("F5_STEPS", "24"))  # flow steps: 32 is the model's default, 24 is near it and faster
SR = 24000
state = {}
torch.set_num_threads(max(1, min(12, (os.cpu_count() or 8) // 2)))


def load():
    if "model" in state:
        return state["model"]
    from huggingface_hub import snapshot_download
    from f5_tts.infer.utils_infer import load_model, load_vocoder
    from f5_tts.model import DiT
    root = snapshot_download(REPO)
    cfg = dict(dim=1024, depth=22, heads=16, ff_mult=2, text_dim=512, conv_layers=4, text_mask_padding=False, pe_attn_head=1)
    state["model"] = load_model(DiT, cfg, glob.glob(os.path.join(root, "*.pt"))[0], mel_spec_type="vocos",
                                vocab_file=os.path.join(root, "vocab.txt"), device="cpu")
    state["vocoder"] = load_vocoder("vocos", device="cpu")
    sys.path.insert(0, os.path.join(snapshot_download(NORM_REPO, allow_patterns=["inference/bn_norm.py"]), "inference"))
    import bn_norm
    state["bn_norm"] = bn_norm
    return state["model"]


def asr():
    if "asr" not in state:
        state["asr"] = None
        if os.path.exists(os.path.join(ASR_DIR, "model.bin")):
            from faster_whisper import WhisperModel
            state["asr"] = WhisperModel(ASR_DIR, device="cpu", compute_type="int8", cpu_threads=torch.get_num_threads())
    return state["asr"]


def transcribe(wav, sr):
    import librosa
    audio = librosa.resample(wav, orig_sr=sr, target_sr=16000) if sr != 16000 else wav
    # This fine-tune was trained without timestamps: with them it drops the first syllable it hears.
    segments, _ = asr().transcribe(audio, language="bn", beam_size=3, vad_filter=False, without_timestamps=True)
    return "".join(s.text for s in segments).strip()


def bank():
    """Actor voices and your own voices by key (read again when a listing changes)."""
    listings = [(BANK, os.path.join(BANK, "voices.json")), (MINE, os.path.join(MINE, "voices.json"))]
    stamp = tuple(os.path.getmtime(p) if os.path.exists(p) else 0 for _, p in listings)
    if state.get("bank_stamp") != stamp:
        voices = {}
        for root, path in listings:
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    for v in json.load(f)["voices"]:
                        key = v["id"].split(":", 2)[2]  # m5, or my-friend
                        voices[key] = {**v, "dir": os.path.join(root, v["key"])}
        state["bank"], state["bank_stamp"] = voices, stamp
    return state["bank"]


def reference(voice_id, emotion):
    """The reference clip for a voice and emotion, and what is said in it (transcribed once, kept next to the clip)."""
    voices = bank()
    v = voices.get(voice_id.split(":", 2)[-1]) or next(iter(voices.values()))
    pick = emotion if emotion in v["emotions"] else "neutral"
    wav = os.path.join(v["dir"], f"{pick}.wav")
    txt = wav[:-4] + ".txt"
    if not os.path.exists(txt):
        audio, sr = sf.read(wav, dtype="float32")
        text = transcribe(audio if audio.ndim == 1 else audio.mean(axis=1), sr) if asr() else ""
        text = text if re.search(r"[।.!?]$", text) else text + "।"
        with open(txt, "w", encoding="utf-8") as f:
            f.write(text)
    with open(txt, encoding="utf-8") as f:
        return wav, f.read().strip(), pick


def spoken(text):
    """What the model reads: digits, years and acronyms as words, then every final vowel written out."""
    text = prepare(text)
    text = re.sub(r"(?<=[০-৯]),(?=[০-৯])", "", text)  # ১,২৫০ is one number
    norm = state["bn_norm"].for_tts
    # for_tts drops commas, which the model uses for phrasing: normalise between them.
    text = ", ".join(norm(part) for part in text.split(","))
    # The reader writes hundreds formally (এক শত চুয়াল্লিশ, দুই শ); people say একশো চুয়াল্লিশ, দুইশো.
    text = re.sub(rf"(?<![ঀ-৿])({'|'.join(UNITS)}) শত?(?![ঀ-৿])", r"\1শো", bn_pron.canon(text))
    return bn_pron.explicit(re.sub(r"\s+,", ",", text))


UNITS = [bn_pron.canon(u) for u in ["এক", "দুই", "তিন", "চার", "পাঁচ", "ছয়", "সাত", "আট", "নয়"]]


def letters(text):
    t = prepare(bn_pron.canon(text)).replace("্ ", " ").rstrip("্")
    t = re.sub("্(?=[^ঀ-৿]|$)", "", t)
    return state["bn_norm"].for_cer(t)


def error_rate(expected, heard):
    a, b = letters(expected), letters(heard)
    return 0.0 if not a else 1 - difflib.SequenceMatcher(None, a, b).ratio()


SYLLABLE = re.compile("[অ-ঔক-হড়-য়]")  # consonants and vowel letters: a length measure
CHUNK_SECONDS = 14  # speech per call: the reference clip is processed once per call, so longer calls are faster
GAP = 0.3  # expected pause between sentences inside a call


def ref_audio(ref, ref_text):
    """The reference clip as the model wants it, its length, and the speaker's pace (letters per second of speech)."""
    key = (ref, ref_text)
    if state.get("ref_key") != key:
        import librosa
        import torchaudio
        from f5_tts.infer.utils_infer import preprocess_ref_audio_text
        path, text = preprocess_ref_audio_text(ref, ref_text, show_info=lambda *a, **k: None)
        audio, sr = torchaudio.load(path)
        mono = audio.mean(dim=0).numpy()
        speech = sum(e - s_ for s_, e in librosa.effects.split(mono, top_db=35)) / sr
        pace = max(8.0, min(20.0, len(SYLLABLE.findall(text)) / max(1.0, speech)))
        state["ref_key"], state["ref"] = key, ((audio, sr), text, audio.shape[-1] / sr, pace)
    return state["ref"]


def seconds_for(text, pace, speed):
    """How long a sentence should take at this speaker's pace (commas get a short breath)."""
    return (len(SYLLABLE.findall(text)) / pace + 0.18 * text.count(",") + 0.25) / max(0.5, speed)


def generate(texts, ref, ref_text, speed, seed):
    """Voice several sentences in one call; returns the audio and each sentence's expected length."""
    from f5_tts.infer.utils_infer import infer_batch_process
    (audio, sr), rtext, ref_len, pace = ref_audio(ref, ref_text)
    lengths = [seconds_for(t, pace, speed) for t in texts]
    total = sum(lengths) + GAP * (len(texts) - 1)
    torch.manual_seed(seed)
    wav, _, _ = next(infer_batch_process((audio, sr), rtext, [" ".join(texts)], load(), state["vocoder"], mel_spec_type="vocos",
                                         nfe_step=NFE, speed=1.0, fix_duration=ref_len + total, device="cpu",
                                         progress=None))
    return np.asarray(wav, dtype=np.float32), lengths


def split(wav, lengths):
    """Cut one call's audio into its sentences at the pauses nearest to where each sentence should end."""
    if len(lengths) == 1:
        return [voice.trim(wav, SR)]
    import librosa
    voiced = librosa.effects.split(wav, top_db=35, frame_length=1024, hop_length=256)
    gaps = [((a + b) / 2, b - a) for (_, a), (b, _) in zip(voiced[:-1], voiced[1:]) if (b - a) / SR >= 0.08]
    scale = len(wav) / (sum(lengths) + GAP * (len(lengths) - 1)) / SR
    cuts, at, last = [], 0.0, 0
    for n in lengths[:-1]:
        at += n + GAP / 2
        want = at * scale * SR
        near = [g for g in gaps if g[0] > last and abs(g[0] - want) < 1.2 * SR]
        cut = int(max(near, key=lambda g: g[1] - abs(g[0] - want) * 0.25)[0]) if near else int(want)
        cuts.append(cut)
        last = cut
        at += GAP / 2
    edges = [0, *cuts, len(wav)]
    return [voice.trim(wav[a:b], SR) for a, b in zip(edges[:-1], edges[1:])]


def check(text, said, wav):
    """Error rate against the text, and words heard with an extra final vowel."""
    if asr() is None:
        return 0.0, []
    heard = transcribe(wav, SR)
    return error_rate(text, heard), bn_pron.extra_vowels(said, heard)


def chunks(sentences, pace, speed):
    group, length = [], 0.0
    for i, text in enumerate(sentences):
        n = seconds_for(text, pace, speed)
        if group and (length + n > CHUNK_SECONDS or len(group) >= 4):
            yield group
            group, length = [], 0.0
        group.append(i)
        length += n + GAP
    if group:
        yield group


def synth_many(sentences, voice_id, emotion, speed):
    """All sentences of a scene: voiced a few at a time, then each is checked and re-voiced on its own if it came out wrong."""
    load()
    ref, ref_text, emotion = reference(voice_id, emotion)
    pace = ref_audio(ref, ref_text)[3]
    said = [spoken(t) if re.search(r"[ঀ-৿]", prepare(t)) else "" for t in sentences]
    out = [np.zeros(int(0.2 * SR), dtype=np.float32) for _ in sentences]
    for group in chunks([s or "." for s in said], pace, speed):
        todo = [i for i in group if said[i]]
        if not todo:
            continue
        wav, lengths = generate([said[i] for i in todo], ref, ref_text, speed, seed=1000 + todo[0])
        for i, piece in zip(todo, split(wav, lengths)):
            out[i] = fix(sentences[i], said[i], piece, ref, ref_text, speed)
    return out


def fix(text, said, wav, ref, ref_text, speed):
    """Keep a sentence if it sounds right; otherwise voice it on its own again (up to TAKES in all), keeping the best."""
    best, best_score = wav, 9.0
    for n in range(TAKES):
        err, extra = check(text, said, wav)
        print(f"take {n + 1}: error {err:.2f}{' extra o: ' + ' '.join(extra) if extra else ''} for {text[:40]}", flush=True)
        score = err + 0.1 * len(extra)  # a wrong word ending counts about as much as a 10% error
        if score < best_score:
            best, best_score = wav, score
        if err <= GOOD_ENOUGH and not extra:
            return wav
        if n == TAKES - 1:
            break
        if extra:
            said = bn_pron.silence(said, extra)
        wav, lengths = generate([said], ref, ref_text, speed, seed=2000 + n * 31 + len(text))
        wav = voice.trim(wav, SR)
    return best


def synth(text, voice_id, emotion, speed):
    return synth_many([text], voice_id, emotion, speed)[0]


def handle(req):
    cmd = req["cmd"]
    if cmd == "ping":
        return {"pong": True}
    emotion = str(req.get("emotion") or "neutral")
    speed = float(req.get("speed", 1))
    if cmd == "scene":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        return voice.scene_parts(lambda text: synth(text, req["voice"], emotion, speed), SR, req["narration"],
                                 float(req.get("tail", 0.5)), int(req.get("fps", 30)), req["out"],
                                 synth_many=lambda texts: synth_many(texts, req["voice"], emotion, speed))
    if cmd == "preview":
        os.makedirs(os.path.dirname(req["out"]), exist_ok=True)
        clean, _ = voice.parse(req["text"])
        audio = synth(clean or "আসসালামু আলাইকুম।", req["voice"], emotion, speed)
        sf.write(req["out"], audio, SR)
        return {"seconds": len(audio) / SR}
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
