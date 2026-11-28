"""Narration -> audio, word timings, cue frames and a mouth envelope (Kokoro, offline).

Markers: `|` is a reveal point (named c1, c2, ... in order); `{{name}}` is a named cue.
Both fire on the next spoken word. Must match src/project/timing.ts.
"""
import difflib
import re
import warnings

import numpy as np
import pyloudnorm as pyln
import soundfile as sf

warnings.filterwarnings("ignore")
SR = 24000
LEAD = 0.3
CUE = re.compile(r"\{\{\s*([\w-]+)\s*\}\}|\|")


def is_word_char(c):
    return c.isalnum()


def parse(narration):
    """Return (clean_text, [(cue, position counted in letters/digits)])."""
    clean, cues, last, pipes = "", [], 0, 0
    for m in CUE.finditer(narration):
        clean += narration[last:m.start()]
        last = m.end()
        if m.group(1):
            name = m.group(1)
        else:
            pipes += 1
            name = f"c{pipes}"
        cues.append((name, sum(is_word_char(c) for c in clean)))
    clean += narration[last:]
    return re.sub(r"\s+", " ", clean).strip(), cues


def synth(pipe, text, voice, speed):
    audio, tokens, offset = [], [], 0.0
    for result in pipe(text, voice=voice, speed=speed):
        if result.audio is None:
            continue
        chunk = np.asarray(result.audio, dtype=np.float32)
        for t in result.tokens or []:
            tokens.append({
                "text": t.text,
                "space": bool(t.whitespace),
                "start": None if t.start_ts is None else offset + t.start_ts,
                "end": None if t.end_ts is None else offset + t.end_ts,
            })
        audio.append(chunk)
        offset += len(chunk) / SR
    if not audio:
        return np.zeros(int(0.2 * SR), dtype=np.float32), []
    return np.concatenate(audio), tokens


def words_from(tokens):
    words, buf = [], []
    for i, token in enumerate(tokens):
        buf.append(token)
        if token["space"] or i == len(tokens) - 1:
            starts = [b["start"] for b in buf if b["start"] is not None]
            ends = [b["end"] for b in buf if b["end"] is not None]
            text = "".join(b["text"] for b in buf)
            if starts and ends:
                words.append({"text": text, "start": min(starts), "end": max(ends)})
            elif words:
                words[-1]["text"] += " " + text
            buf = []
    return words


def cue_times(clean, cues, tokens, speech_end):
    """Map each cue to the start time of the next spoken word."""
    source = "".join(c.lower() for c in clean if is_word_char(c))
    spoken, times = "", []
    for token in tokens:
        for c in token["text"]:
            if is_word_char(c):
                spoken += c.lower()
                times.append(token["start"])
    mapping = {}
    for a, b, n in difflib.SequenceMatcher(None, source, spoken, autojunk=False).get_matching_blocks():
        for k in range(n):
            mapping[a + k] = b + k
    out = {}
    for name, index in cues:
        hit = next((mapping[i] for i in range(index, len(source))
                    if i in mapping and times[mapping[i]] is not None), None)
        out[name] = speech_end if hit is None else times[hit]
    return out


def level(audio, meter, target=-16.0, ceiling=0.89, knee=0.6):
    """Bring speech to the target loudness, softly limiting peaks so loud syllables don't hold it down."""
    for _ in range(3):
        loudness = meter.integrated_loudness(audio)
        if not np.isfinite(loudness):
            break
        audio = audio * 10 ** ((target - loudness) / 20)
        size = np.abs(audio)
        room = ceiling - knee
        limited = knee + room * np.tanh(np.maximum(size - knee, 0) / room)
        audio = np.where(size > knee, np.sign(audio) * limited, audio).astype(np.float32)
    return audio


def scene(pipe, narration, voice, speed, tail, fps, out_path):
    """Synthesize one scene to `out_path`; return its timing in frames."""
    clean, cues = parse(narration)
    speech, tokens = synth(pipe, clean or ".", voice, speed)
    speech_end = len(speech) / SR
    times = cue_times(clean, cues, tokens, speech_end)
    frames = max(fps, int(np.ceil((LEAD + speech_end + tail) * fps)))
    full = np.zeros(int(round(frames / fps * SR)), dtype=np.float32)
    start = int(LEAD * SR)
    full[start:start + len(speech)] = speech[: len(full) - start]
    full = level(full, pyln.Meter(SR))
    sf.write(out_path, full, SR)
    step = SR / fps
    env = np.array([np.sqrt(np.mean(full[int(i * step):int((i + 1) * step)] ** 2) + 1e-12) for i in range(frames)])
    env = np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)

    def to_frame(seconds):
        return int(round((seconds + LEAD) * fps))

    return {
        "durationInFrames": frames,
        "cues": {k: to_frame(v) for k, v in times.items()},
        "words": [{"text": w["text"], "start": to_frame(w["start"]), "end": to_frame(w["end"])} for w in words_from(tokens)],
        "mouth": [round(float(v), 2) for v in env],
    }


# ---------- other languages: voice each part between markers separately ----------

SENTENCE = re.compile(r"(?<=[.!?।॥])\s+")


def split_parts(narration):
    """[(cue names that fire at this part, text)] split at the markers."""
    parts, names, last, pipes = [], [], 0, 0
    for m in CUE.finditer(narration):
        text = re.sub(r"\s+", " ", narration[last:m.start()]).strip()
        if text:
            parts.append((names, text))
            names = []
        if m.group(1):
            names.append(m.group(1))
        else:
            pipes += 1
            names.append(f"c{pipes}")
        last = m.end()
    text = re.sub(r"\s+", " ", narration[last:]).strip()
    if text or names:
        parts.append((names, text))
    return parts


def trim(audio, sr, pad=0.04):
    """Remove silence at both ends."""
    if not len(audio):
        return audio
    loud = np.where(np.abs(audio) > 0.02 * (np.max(np.abs(audio)) + 1e-9))[0]
    if not len(loud):
        return audio[:0]
    a = max(0, loud[0] - int(pad * sr))
    b = min(len(audio), loud[-1] + int(pad * sr))
    return audio[a:b]


def scene_parts(synth_text, sr, narration, tail, fps, out_path, synth_many=None):
    """Like scene(), for engines without word timings: each marker part is voiced on its own,
    so reveal points land exactly where a part starts. Word times inside a part are spread by length.
    `synth_many(list of sentences) -> list of audio` lets an engine voice all sentences in batches (much faster)."""
    parts = [(names, [x for x in SENTENCE.split(text) if x.strip()]) for names, text in split_parts(narration)]
    every = [sentence for _, sentences in parts for sentence in sentences]
    voiced = iter(synth_many(every) if synth_many and every else [synth_text(x) for x in every])
    chunks, cues, words = [], {}, []
    t = 0.0
    for names, sentences in parts:
        for name in names:
            cues[name] = t
        for k, sentence in enumerate(sentences):
            audio = trim(np.asarray(next(voiced), dtype=np.float32), sr)
            length = len(audio) / sr
            tokens = sentence.split()
            weights = [sum(c.isalnum() for c in w) + 1 for w in tokens]
            total = float(sum(weights)) or 1.0
            at = t
            for w, weight in zip(tokens, weights):
                span = length * weight / total
                words.append({"text": w, "start": at, "end": at + span * 0.9})
                at += span
            chunks.append(audio)
            t += length
            gap = 0.32 if re.search(r"[.!?।॥]$", sentence) or k < len(sentences) - 1 else 0.12
            chunks.append(np.zeros(int(gap * sr), dtype=np.float32))
            t += gap
    speech = np.concatenate(chunks) if chunks else np.zeros(int(0.2 * sr), dtype=np.float32)
    speech_end = len(speech) / sr
    frames = max(fps, int(np.ceil((LEAD + speech_end + tail) * fps)))
    full = np.zeros(int(round(frames / fps * sr)), dtype=np.float32)
    start = int(LEAD * sr)
    full[start:start + len(speech)] = speech[: len(full) - start]
    full = level(full, pyln.Meter(sr))
    sf.write(out_path, full, sr)
    step = sr / fps
    env = np.array([np.sqrt(np.mean(full[int(i * step):int((i + 1) * step)] ** 2) + 1e-12) for i in range(frames)])
    env = np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)

    def to_frame(seconds):
        return int(round((seconds + LEAD) * fps))

    return {
        "durationInFrames": frames,
        "cues": {k: to_frame(v) for k, v in cues.items()},
        "words": [{"text": w["text"], "start": to_frame(w["start"]), "end": to_frame(w["end"])} for w in words],
        "mouth": [round(float(v), 2) for v in env],
    }
