"""Build the voice bank for the BanglaBox voice engine: one reference clip per actor and emotion.

Source: SUBESCO, the SUST Bangla Emotional Speech Corpus (CC BY 4.0): Bangladeshi actors (10 male, 9 female in this copy),
the same sentences in 7 emotions. Each reference joins two clean takes (about 6 to 8 seconds), which the
voice engine copies: the actor's voice and the emotion of the take.

Writes models/voicebank/<voice>/<emotion>.wav and models/voicebank/voices.json.
Run in .venv-chatterbox:  .venv-chatterbox\\Scripts\\python scripts\\voicebank.py
"""
import glob
import io
import json
import os
import shutil
import sys

import numpy as np
import pyarrow.parquet as pq
import soundfile as sf

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "models", "voicebank")
REPO = "sajid73/SUBESCO-audio-dataset"
EMOTIONS = {"ANGRY": "angry", "DISGUST": "disgust", "FEAR": "fear", "HAPPY": "happy", "NEUTRAL": "neutral", "SAD": "sad", "SURPRISE": "surprise"}
LABELS = ["ANGRY", "DISGUST", "FEAR", "HAPPY", "NEUTRAL", "SAD", "SURPRISE"]
SR = 24000


def source_files():
    from huggingface_hub import snapshot_download
    folder = snapshot_download(REPO, repo_type="dataset", allow_patterns=["data/*.parquet"])
    return sorted(glob.glob(os.path.join(folder, "data", "*.parquet")))


def resample(audio, sr):
    if sr == SR:
        return audio
    import librosa
    return librosa.resample(audio, orig_sr=sr, target_sr=SR)


def trim(audio, threshold=0.02, pad=0.05):
    loud = np.where(np.abs(audio) > threshold * (np.abs(audio).max() + 1e-9))[0]
    if not len(loud):
        return audio
    a, b = max(0, loud[0] - int(pad * SR)), min(len(audio), loud[-1] + int(pad * SR))
    return audio[a:b]


def pitch(audio):
    """Median voice pitch in Hz (librosa's pYIN), to describe and order the voices."""
    import librosa
    f0, voiced, _ = librosa.pyin(audio, fmin=60, fmax=400, sr=SR, frame_length=1024)
    f0 = f0[voiced & ~np.isnan(f0)]
    return float(np.median(f0)) if len(f0) else 0.0


def main():
    files = source_files()
    takes = {}  # ((gender, speaker number), emotion) -> [(score, audio)]
    names = {}
    for path in files:
        table = pq.read_table(path, columns=["audio", "speaker_id", "speaker_gender", "label"])
        for row in table.to_pylist():
            # Speaker numbers restart for each gender (male 1 and female 1 are different actors).
            gender = "female" if str(row["speaker_gender"]).strip().lower().startswith("f") else "male"
            speaker, emotion = (gender, int(row["speaker_id"])), EMOTIONS[LABELS[int(row["label"])]]
            names[speaker] = f"{gender} actor {speaker[1]}"
            data, sr = sf.read(io.BytesIO(row["audio"]["bytes"]), dtype="float32", always_2d=True)
            audio = trim(resample(data.mean(axis=1), sr))
            seconds = len(audio) / SR
            peak = float(np.abs(audio).max())
            if seconds < 1.5 or seconds > 7 or peak >= 0.985:
                continue  # too short, too long, or clipped
            rms = float(np.sqrt(np.mean(audio ** 2)))
            # Prefer clear, well-levelled takes of 2.5 to 4.5 seconds.
            score = abs(seconds - 3.5) + abs(20 * np.log10(rms + 1e-9) + 20) / 10
            takes.setdefault((speaker, emotion), []).append((score, audio))
        print(f"read {os.path.basename(path)}", flush=True)

    speakers = sorted(names)
    voices = []
    for speaker in speakers:
        refs = {}
        for emotion in EMOTIONS.values():
            best = sorted(takes.get((speaker, emotion), []), key=lambda t: t[0])[:2]
            if not best:
                continue
            gap = np.zeros(int(0.25 * SR), dtype=np.float32)
            joined = np.concatenate([best[0][1], gap] + ([best[1][1]] if len(best) > 1 else []))
            joined = joined / (np.abs(joined).max() + 1e-9) * 0.9
            refs[emotion] = joined
        if "neutral" not in refs:
            continue
        voices.append({"speaker": names[speaker], "gender": speaker[0],
                       "pitch": round(pitch(refs["neutral"]), 1), "refs": refs})

    # Name voices by gender, deepest first: m1 is the deepest male voice, f1 the deepest female voice.
    shutil.rmtree(OUT, ignore_errors=True)
    listing = []
    for gender, letter in (("male", "m"), ("female", "f")):
        group = sorted((v for v in voices if v["gender"] == gender), key=lambda v: v["pitch"])
        for n, v in enumerate(group, 1):
            key = f"{letter}{n}"
            folder = os.path.join(OUT, key)
            os.makedirs(folder, exist_ok=True)
            for emotion, audio in v["refs"].items():
                sf.write(os.path.join(folder, f"{emotion}.wav"), audio, SR)
            listing.append({"id": f"bb:bn:{key}", "key": key, "gender": gender, "pitch": v["pitch"],
                            "emotions": sorted(v["refs"]), "source": f"SUBESCO speaker {v['speaker']}"})
            print(f"{key}: {gender}, {v['pitch']} Hz, {len(v['refs'])} emotions", flush=True)

    with open(os.path.join(OUT, "voices.json"), "w", encoding="utf-8") as f:
        json.dump({"version": 1, "voices": listing}, f, indent=1)
    with open(os.path.join(OUT, "LICENSE.txt"), "w", encoding="utf-8") as f:
        f.write("Reference clips from SUBESCO, the SUST Bangla Emotional Speech Corpus, licensed CC BY 4.0.\n"
                "Sultana, S., Rahman, M. S., Selim, M. R., Iqbal, M. Z. (2021). SUST Bangla Emotional Speech Corpus (SUBESCO).\n"
                "https://huggingface.co/datasets/sajid73/SUBESCO-audio-dataset\n")
    print(f"{len(listing)} voices in {OUT}")


if __name__ == "__main__":
    sys.exit(main())
