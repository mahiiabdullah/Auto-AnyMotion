"""Make the story sounds: ambience loops and short effects, synthesized from noise and tones (no downloads, no licences).

Writes 22.05 kHz mono WAV files to public/sfx/story/. Same seed every run, so the files are repeatable.
Usage: .venv/Scripts/python scripts/sfx.py
"""
import os
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'sfx', 'story')
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(sec * SR)) / SR


def band(x, lo=None, hi=None, order=2):
    if lo and hi:
        sos = butter(order, [lo, hi], btype='band', fs=SR, output='sos')
    elif lo:
        sos = butter(order, lo, btype='high', fs=SR, output='sos')
    else:
        sos = butter(order, hi, btype='low', fs=SR, output='sos')
    return sosfilt(sos, x)


def white(sec):
    return rng.standard_normal(int(sec * SR))


def pink(sec):
    n = int(sec * SR)
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = (rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))) / np.maximum(f, 20) ** 0.5
    return np.fft.irfft(spec, n)


def brown(sec):
    x = np.cumsum(white(sec))
    return band(x - np.convolve(x, np.ones(2000) / 2000, mode='same'), lo=20)


def env(n, attack, decay):
    """Attack (s) then exponential decay (time constant, s) over n samples."""
    tt = np.arange(n) / SR
    a = np.clip(tt / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(tt - attack, 0) / decay)


def place(buf, sound, at):
    i = int(at * SR)
    j = min(len(buf), i + len(sound))
    if i < len(buf):
        buf[i:j] += sound[: j - i]


def norm(x, peak=0.8):
    m = np.max(np.abs(x)) or 1
    return x / m * peak


def loop(x, fade=1.0):
    """Make a seamless loop: crossfade the tail into the head."""
    n = int(fade * SR)
    head, body, tail = x[:n], x[n:-n], x[-n:]
    w = np.linspace(0, 1, n)
    return np.concatenate([tail * (1 - w) + head * w, body])


def save(name, x, peak=0.8):
    os.makedirs(OUT, exist_ok=True)
    data = (norm(x, peak) * 32767).astype(np.int16)
    with wave.open(os.path.join(OUT, f'{name}.wav'), 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(data.tobytes())
    print(f'{name}.wav {len(data) / SR:.1f}s')


def tone(freq, sec, kind='sine'):
    ph = 2 * np.pi * np.cumsum(np.broadcast_to(freq, int(sec * SR)) if np.ndim(freq) == 0 else freq) / SR
    if kind == 'saw':
        return 2 * ((ph / (2 * np.pi)) % 1) - 1
    if kind == 'square':
        return np.sign(np.sin(ph))
    return np.sin(ph)


L = 14  # ambience loop length in seconds (+1 for the crossfade)

# ---------- ambience ----------

def rain():
    x = band(pink(L + 1), 400, 7000) * 0.6 + band(white(L + 1), 2500, 9000) * 0.25
    drops = np.zeros(len(x))
    for _ in range(int((L + 1) * 60)):
        d = band(white(0.03), 1500, 6000) * env(int(0.03 * SR), 0.001, 0.006) * rng.uniform(0.3, 1.5)
        place(drops, d, rng.uniform(0, L + 1))
    return loop(x + drops)


def night():
    x = band(pink(L + 1), 80, 1200) * 0.12
    for c, (f0, rate) in enumerate([(4300, 16), (5100, 19), (3800, 14)]):
        start = rng.uniform(0, 0.6)
        while start < L + 1:
            n = rng.integers(3, 6)
            for k in range(n):
                s = tone(f0 + rng.uniform(-60, 60), 0.035) * env(int(0.035 * SR), 0.003, 0.012) * (0.35 - c * 0.08)
                place(x, s, start + k / rate)
            start += rng.uniform(0.5, 1.3)
    return loop(x)


def wind():
    x = brown(L + 1)
    tt = t(L + 1)
    swell = 0.55 + 0.45 * np.sin(2 * np.pi * tt / 7.0) * np.sin(2 * np.pi * tt / 3.1 + 1)
    whistle = band(white(L + 1), 500, 900, order=4) * (0.3 + 0.3 * np.sin(2 * np.pi * tt / 5.3))
    return loop(band(x, hi=900) * swell + whistle * 0.4)


def city():
    x = band(brown(L + 1), hi=400) * 1.0 + band(pink(L + 1), 200, 3000) * 0.25
    for at in [2.2, 8.7, 12.1]:
        h = (tone(392, 0.45, 'saw') + tone(494, 0.45, 'saw')) * env(int(0.45 * SR), 0.02, 0.4)
        place(x, band(h, 300, 2500) * 0.25, at)
    for at in [0.5, 5.5, 10.4]:
        tt = t(3)
        car = band(white(3), 60, 600) * np.exp(-((tt - 1.5) ** 2) / 0.5) * 1.2
        place(x, car, at)
    return loop(x)


def birds():
    x = band(pink(L + 1), 200, 3000) * 0.08
    for _ in range(int(L * 2.2)):
        at = rng.uniform(0, L + 1)
        f0 = rng.uniform(2500, 4200)
        for k in range(rng.integers(1, 4)):
            d = rng.uniform(0.06, 0.14)
            tt = t(d)
            f = f0 + np.sin(2 * np.pi * tt / d) * rng.uniform(300, 900)
            s = tone(f, d) * np.sin(np.pi * tt / d) * rng.uniform(0.2, 0.5)
            place(x, s, at + k * (d + 0.04))
    return loop(x)


def crowd():
    x = np.zeros(int((L + 1) * SR))
    tt = t(L + 1)
    for v in range(14):
        voice = band(white(L + 1), rng.uniform(250, 450), rng.uniform(1200, 2200))
        syll = 0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(3, 5.5) * tt + rng.uniform(0, 6))
        x += voice * syll ** 2 * rng.uniform(0.4, 1)
    return loop(x)


def war():
    x = band(brown(L + 1), hi=300) * 0.6
    for _ in range(9):
        b = band(white(2.5), hi=rng.uniform(150, 400)) * env(int(2.5 * SR), 0.01, 0.6) * rng.uniform(1.5, 3.5)
        place(x, b, rng.uniform(0, L))
    for _ in range(6):
        at = rng.uniform(0, L)
        for k in range(rng.integers(4, 12)):
            s = band(white(0.08), 600, 4000) * env(int(0.08 * SR), 0.001, 0.02) * 0.9
            place(x, s, at + k * rng.uniform(0.07, 0.12))
    return loop(x)


def sea():
    tt = t(L + 1)
    x = band(pink(L + 1), 100, 4000)
    swell = 0.25 + 0.75 * (0.5 + 0.5 * np.sin(2 * np.pi * tt / 7.0)) ** 2
    gulls = np.zeros(len(x))
    for at in [3.0, 10.0]:
        d = 0.5
        g = tone(1400 - 500 * t(d) / d, d) * np.sin(np.pi * t(d) / d) * 0.15
        place(gulls, g, at)
    return loop(x * swell + gulls)


def room():
    tt = t(L + 1)
    return loop(band(pink(L + 1), 60, 1500) * 0.5 + np.sin(2 * np.pi * 50 * tt) * 0.03 + np.sin(2 * np.pi * 100 * tt) * 0.015)


def drone():
    tt = t(L + 1)
    x = sum(np.sin(2 * np.pi * f * tt + p) * a for f, p, a in [(55, 0, 0.5), (55.4, 1, 0.5), (82.4, 2, 0.3), (110.7, 0.5, 0.15), (164.8, 3, 0.06)])
    x *= 0.7 + 0.3 * np.sin(2 * np.pi * tt / 6.5)
    x += band(white(L + 1), 300, 900, order=4) * 0.12 * (0.5 + 0.5 * np.sin(2 * np.pi * tt / 4.7))
    return loop(x)


def heartbeat():
    x = np.zeros(int((L + 1) * SR))
    beat = 60 / 72
    for k in range(int((L + 1) / beat)):
        for off, a in [(0, 1.0), (0.18, 0.7)]:
            d = 0.16
            s = tone(np.linspace(70, 40, int(d * SR)), d) * env(int(d * SR), 0.005, 0.05) * a
            place(x, s, k * beat + off)
    return loop(band(x, hi=200), fade=0.05)


def clock():
    x = band(pink(L + 1), 100, 1000) * 0.02
    for k in range(L + 1):
        f = 3200 if k % 2 else 2600
        s = band(white(0.03), f - 600, f + 600) * env(int(0.03 * SR), 0.0005, 0.006)
        place(x, s, k + 0.0)
    return x[: L * SR]  # ticks are already periodic


# ---------- effects ----------

def ring():
    x = np.zeros(int(3.0 * SR))
    for k in range(8):
        f = [1318, 1046, 1318, 1568][k % 4]
        s = (tone(f, 0.12) + 0.3 * tone(f * 2, 0.12)) * env(int(0.12 * SR), 0.004, 0.06)
        place(x, s, k * 0.13)
    return x


def notify():
    x = np.zeros(int(0.8 * SR))
    for at, f in [(0, 988), (0.11, 1480)]:
        s = (tone(f, 0.5) + 0.2 * tone(f * 3, 0.5)) * env(int(0.5 * SR), 0.003, 0.12)
        place(x, s, at)
    return x


def stamp():
    d = 0.5
    body = tone(np.linspace(140, 45, int(d * SR)), d) * env(int(d * SR), 0.002, 0.09)
    slap = band(white(d), 300, 3000) * env(int(d * SR), 0.001, 0.02) * 0.6
    return body + slap


def riser():
    d = 1.6
    tt = t(d)
    sweep = band(white(d), 300, 6000) * (tt / d) ** 2
    pitch = tone(200 + 900 * (tt / d) ** 2, d, 'saw') * (tt / d) ** 2 * 0.15
    return band(sweep + pitch, hi=7000) * np.minimum(1, (d - tt) / 0.05)


def impact():
    d = 1.6
    boom = tone(np.linspace(70, 30, int(d * SR)), d) * env(int(d * SR), 0.003, 0.35)
    hit = band(white(d), hi=1500) * env(int(d * SR), 0.001, 0.08) * 0.7
    tail = band(white(d), hi=300) * env(int(d * SR), 0.01, 0.5) * 0.4
    return boom + hit + tail


def paper():
    d = 0.9
    tt = t(d)
    jitter = np.abs(band(white(d), hi=30)) * 6
    return band(white(d), 1500, 8000) * np.clip(jitter, 0, 1) * np.sin(np.pi * tt / d)


def typing():
    x = np.zeros(int(1.6 * SR))
    at = 0.0
    while at < 1.5:
        s = band(white(0.025), 1500, 6000) * env(int(0.025 * SR), 0.0005, 0.005) * rng.uniform(0.5, 1)
        place(x, s, at)
        at += rng.uniform(0.07, 0.16)
    return x


def thunder():
    d = 3.0
    crack = band(white(d), 800, 6000) * env(int(d * SR), 0.002, 0.08) * 0.8
    rumble = band(brown(d), hi=180) * env(int(d * SR), 0.15, 0.9) * 2.5
    return crack + rumble


if __name__ == '__main__':
    for fn, peak in [(rain, 0.7), (night, 0.6), (wind, 0.7), (city, 0.7), (birds, 0.6), (crowd, 0.7), (war, 0.85), (sea, 0.7), (room, 0.5),
                     (drone, 0.7), (heartbeat, 0.9), (clock, 0.6)]:
        save(fn.__name__, fn(), peak)
    for fn in [ring, notify, stamp, riser, impact, paper, typing, thunder]:
        save(fn.__name__, fn(), 0.9)
