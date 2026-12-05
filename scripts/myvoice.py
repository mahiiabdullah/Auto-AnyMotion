"""Add your own voice (or a friend's, with their permission) as a BanglaBox voice.

    .venv-chatterbox\\Scripts\\python.exe scripts\\myvoice.py "<recording.mp3|wav|mp4>" --name "Friend" [--key friend] [--gender male]

Takes any recording of one person speaking Bengali, 30 seconds or more (music under the voice is fine):
  1. separates the voice from music and noise (Demucs),
  2. finds the cleanest 8-12 second stretches of continuous speech,
  3. keeps three as references: the normal one (neutral), the calmest (sad) and the most energetic (angry, surprise),
  4. writes models/myvoices/<key>/<emotion>.wav and models/myvoices/voices.json.
The voice id is bb:bn:my-<key>. scripts/voicebank.py does not touch this folder.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "models", "myvoices")
SR = 24000


def separate(path, work):
    """The voice alone (Demucs two-stem separation), as mono float at SR."""
    import librosa
    import av
    wav = os.path.join(work, "input.wav")
    chunks = []
    with av.open(path) as box:
        resampler = av.AudioResampler(format="flt", layout="stereo", rate=44100)
        for frame in box.decode(audio=0):
            for f in resampler.resample(frame):
                chunks.append(f.to_ndarray().reshape(-1, 2))  # packed float: L R L R …
    audio = np.concatenate(chunks).astype(np.float32)
    sf.write(wav, audio, 44100)
    print("separating the voice from music and noise…", flush=True)
    subprocess.run([sys.executable, "-m", "demucs", "--two-stems=vocals", "-n", "htdemucs", "-o", work, wav], check=True,
                   stdout=subprocess.DEVNULL)
    vocals, sr = sf.read(os.path.join(work, "htdemucs", "input", "vocals.wav"), dtype="float32")
    return librosa.resample(vocals.mean(axis=1), orig_sr=sr, target_sr=SR)


def windows(y):
    """Stretches of 8-12 s cut inside pauses, with how much of them is speech, their pitch and pitch range."""
    import librosa
    iv = librosa.effects.split(y, top_db=32, frame_length=1024, hop_length=256)
    cuts = [0] + [int((iv[i][1] + iv[i + 1][0]) / 2) for i in range(len(iv) - 1) if (iv[i + 1][0] - iv[i][1]) / SR >= 0.2] + [len(y)]
    found = []
    for a in range(len(cuts)):
        for b in range(a + 1, len(cuts)):
            length = (cuts[b] - cuts[a]) / SR
            if length < 8:
                continue
            if length > 12:
                break
            seg = y[cuts[a]:cuts[b]]
            f0, voiced, _ = librosa.pyin(seg, fmin=60, fmax=400, sr=SR, frame_length=1024)
            v = f0[voiced]
            if len(v) < 40:
                continue
            speech = sum(min(e, cuts[b]) - max(s, cuts[a]) for s, e in iv if e > cuts[a] and s < cuts[b]) / SR
            found.append({"start": cuts[a] / SR, "end": cuts[b] / SR, "speech": speech / length, "pitch": float(np.median(v)),
                          "range": float(12 * np.log2(np.percentile(v, 90) / np.percentile(v, 10))), "loud": float(np.sqrt(np.mean(seg ** 2)))})
    return found


def overlaps(a, b):
    return a["start"] < b["end"] and b["start"] < a["end"]


def level(audio, target=0.1):
    rms = float(np.sqrt(np.mean(audio ** 2))) or 1.0
    return np.clip(audio * (target / rms), -0.99, 0.99).astype(np.float32)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("audio")
    ap.add_argument("--name", required=True, help="Name shown in the voice picker")
    ap.add_argument("--key", help="Short id (letters, digits, -). Default: from the name")
    ap.add_argument("--gender", choices=["male", "female"], help="Default: guessed from the pitch")
    args = ap.parse_args()
    key = re.sub(r"[^a-z0-9-]+", "-", (args.key or args.name).lower()).strip("-") or "voice"

    with tempfile.TemporaryDirectory() as work:
        y = separate(args.audio, work)
    print(f"{len(y) / SR:.0f} s of audio; looking for clean stretches…", flush=True)
    found = [w for w in windows(y) if w["speech"] >= 0.8]
    if not found:
        sys.exit("No 8-12 second stretch of continuous speech found. Use a recording with at least 30 s of one person talking.")
    pitch = float(np.median([w["pitch"] for w in found]))
    # Normal: close to the speaker's usual pitch and range, mostly speech. Calm: lowest range. Energetic: widest range, loud.
    median_range = float(np.median([w["range"] for w in found]))
    normal = max(found, key=lambda w: w["speech"] - abs(w["pitch"] - pitch) / 60 - abs(w["range"] - median_range) / 20)
    rest = [w for w in found if not overlaps(w, normal)] or found
    calm = min(rest, key=lambda w: w["range"] - w["speech"] * 4)
    rest2 = [w for w in rest if not overlaps(w, calm)] or rest
    energetic = max(rest2, key=lambda w: w["range"] + w["loud"] * 20 + w["speech"] * 4)
    refs = {"neutral": normal, "sad": calm, "angry": energetic, "surprise": energetic}

    folder = os.path.join(OUT, key)
    os.makedirs(folder, exist_ok=True)
    for emotion, w in refs.items():
        clip = level(y[int(w["start"] * SR):int(w["end"] * SR)])
        sf.write(os.path.join(folder, f"{emotion}.wav"), clip, SR)
        print(f"{emotion:8s} {w['start']:6.1f}-{w['end']:6.1f} s  pitch {w['pitch']:.0f} Hz  range {w['range']:.1f} st", flush=True)

    listing_path = os.path.join(OUT, "voices.json")
    listing = {"version": 1, "voices": []}
    if os.path.exists(listing_path):
        with open(listing_path, encoding="utf-8") as f:
            listing = json.load(f)
    gender = args.gender or ("male" if pitch < 165 else "female")
    entry = {"id": f"bb:bn:my-{key}", "key": key, "name": args.name, "gender": gender, "pitch": round(pitch, 1),
             "emotions": sorted(refs), "source": os.path.basename(args.audio)}
    listing["voices"] = [v for v in listing["voices"] if v["key"] != key] + [entry]
    with open(listing_path, "w", encoding="utf-8") as f:
        json.dump(listing, f, indent=1, ensure_ascii=False)
    print(f"Added {entry['id']} ({args.name}, {gender}, {pitch:.0f} Hz).")


if __name__ == "__main__":
    main()
