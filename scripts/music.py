"""Generate the built-in background music (seamless loops), so there is nothing to license.

Writes public/library/music/builtin-*.wav. Run: python scripts/music.py
"""
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "library" / "music"
rng = np.random.default_rng(7)


def note(name):
    names = {"C": 0, "C#": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}
    pitch, octave = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[pitch] + 12 * (octave + 1) - 69) / 12)


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):  # one-pole filter; fine for a one-off render
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def pad(freqs, seconds):
    t = np.arange(int(seconds * SR)) / SR
    out = np.zeros_like(t)
    for f in freqs:
        for detune in (-0.12, 0.0, 0.13):
            ff = f * 2 ** (detune / 12)
            for h in range(1, 7):
                out += np.sin(2 * np.pi * ff * h * t + rng.uniform(0, 6.28)) / (h ** 1.6)
    env = np.minimum(1, t / 1.2) * np.minimum(1, (seconds - t) / 1.2)
    return out * env / (len(freqs) * 6)


def pluck(f, seconds, bright=1.0):
    t = np.arange(int(seconds * SR)) / SR
    tone = np.sin(2 * np.pi * f * t) + 0.35 * bright * np.sin(4 * np.pi * f * t) + 0.12 * bright * np.sin(6 * np.pi * f * t)
    return tone * np.exp(-t * 5.5) * np.minimum(1, t * 400)


def kick(seconds=0.35):
    t = np.arange(int(seconds * SR)) / SR
    return np.sin(2 * np.pi * np.cumsum(np.linspace(110, 45, t.size)) / SR) * np.exp(-t * 11)


def hat(seconds=0.06):
    noise = rng.standard_normal(int(seconds * SR))
    noise = noise - lowpass(noise, 6000)
    return noise * np.exp(-np.arange(noise.size) / SR * 70)


def reverb(x, seconds=2.2, mix=0.28):
    n = int(seconds * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 3.2)
    ir = lowpass(ir, 5000)
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x) + n]
    wet /= np.abs(wet).max() + 1e-9
    # Wrap the tail to the start so the loop has no gap.
    out = np.concatenate([x, np.zeros(n)]) * (1 - mix) + wet * mix * np.abs(x).max()
    looped = out[: len(x)].copy()
    looped[:n] += out[len(x):]
    return looped


def place(track, sound, at):
    i = int(at * SR)
    end = min(len(track), i + len(sound))
    track[i:end] += sound[: end - i]


def finish(x, name):
    x = x / (np.abs(x).max() + 1e-9) * 0.8
    stereo = np.stack([x, np.roll(x, int(0.012 * SR))], axis=1)  # slight width
    OUT.mkdir(parents=True, exist_ok=True)
    sf.write(OUT / f"builtin-{name}.wav", stereo.astype(np.float32), SR)
    print(f"builtin-{name}.wav  {len(x) / SR:.1f}s")


def calm():
    bpm, beats = 72, 4
    bar = 60 / bpm * beats
    chords = [["C3", "E3", "G3", "B3"], ["A2", "C3", "E3", "G3"], ["F2", "A2", "C3", "E3"], ["G2", "B2", "D3", "E3"]]
    total = bar * 2 * len(chords) * 2
    track = np.zeros(int(total * SR))
    step = 60 / bpm / 2
    for rep in range(2):
        for ci, chord in enumerate(chords):
            start = (rep * len(chords) + ci) * bar * 2
            place(track, pad([note(n) for n in chord], bar * 2 + 0.6) * 0.9, start)
            arp = [note(n) * 2 for n in chord] + [note(chord[2]) * 4]
            for k in range(16):
                f = arp[(k * (2 if rep else 1)) % len(arp)]
                place(track, pluck(f, 1.6, 0.6) * (0.22 if k % 2 else 0.3), start + k * step)
            place(track, pluck(note(chord[0]) / 2, 3.0, 0.2) * 0.5, start)
    finish(reverb(lowpass(track, 7000), 2.6, 0.35), "calm-pads")


def bright():
    bpm, beats = 100, 4
    bar = 60 / bpm * beats
    chords = [["F3", "A3", "C4"], ["C3", "E3", "G3"], ["D3", "F3", "A3"], ["Bb2", "D3", "F3"]]
    total = bar * len(chords) * 4
    track = np.zeros(int(total * SR))
    six = 60 / bpm / 4
    pattern = [0, 1, 2, 1, 0, 2, 1, 2]
    for rep in range(4):
        for ci, chord in enumerate(chords):
            start = (rep * len(chords) + ci) * bar
            freqs = [note(n) * 2 for n in chord]
            for k in range(16):
                if k % 2 == 0 or rep >= 1:
                    place(track, pluck(freqs[pattern[k % 8]] * (2 if k % 8 == 7 else 1), 0.9, 1.0) * 0.2, start + k * six)
            place(track, pluck(note(chord[0]) / 2, bar, 0.3) * 0.45, start)
            place(track, pad([note(n) for n in chord], bar + 0.3) * 0.35, start)
            if rep >= 1:
                for b in range(4):
                    place(track, kick() * 0.5, start + b * bar / 4)
                    place(track, hat() * 0.12, start + b * bar / 4 + bar / 8)
    finish(reverb(track, 1.6, 0.22), "bright-steps")


if __name__ == "__main__":
    calm()
    bright()
