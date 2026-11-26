"""Generate the sound effects from scratch, so there is nothing to license."""
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
out = Path(__file__).resolve().parent.parent / "public" / "sfx"
out.mkdir(parents=True, exist_ok=True)


def t(duration):
    return np.linspace(0, duration, int(SR * duration), endpoint=False)


x = t(0.12)
pop = np.sin(2 * np.pi * np.cumsum(np.linspace(700, 260, x.size)) / SR) * np.exp(-x * 38)
x = t(0.45)
noise = np.random.default_rng(1).standard_normal(x.size)
whoosh = np.convolve(noise, np.ones(24) / 24, mode="same") * np.sin(np.pi * x / x[-1]) ** 2
x = t(0.7)
ding = (np.sin(2 * np.pi * 880 * x) + 0.5 * np.sin(2 * np.pi * 1320 * x)) * np.exp(-x * 6) * np.minimum(1, x * 200)

for name, wave in (("pop", pop), ("whoosh", whoosh), ("ding", ding)):
    sf.write(out / f"{name}.wav", (wave / np.abs(wave).max() * 0.6).astype(np.float32), SR)
