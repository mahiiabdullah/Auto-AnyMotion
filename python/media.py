"""Talking-video helpers: where the speaker's face is, and a cleaned-up voice track.

Used by voice_worker.py (commands "faces" and "enhance").
"""
import os
import urllib.request

import numpy as np

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "models")
YUNET = "face_detection_yunet_2023mar.onnx"
YUNET_URL = f"https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/{YUNET}"


def _detector():
    import cv2
    path = os.path.abspath(os.path.join(MODELS, YUNET))
    if not os.path.exists(path):  # OpenCV's YuNet face detector (MIT, 230 KB), fetched once
        os.makedirs(os.path.dirname(path), exist_ok=True)
        urllib.request.urlretrieve(YUNET_URL, path)
    return cv2.FaceDetectorYN.create(path, "", (320, 320), 0.7)


def faces(path, step=1.0, log=None):
    """The main face every `step` seconds: centre x, y and height, as fractions of the frame."""
    import av
    detector = _detector()
    out = []
    with av.open(path) as box:
        duration = float(box.duration / av.time_base) if box.duration else 0
        for t in np.arange(0, max(duration, step), step):
            box.seek(int(t * 1_000_000))
            try:
                frame = next(box.decode(video=0)).to_ndarray(format="bgr24")
            except StopIteration:
                break
            h, w = frame.shape[:2]
            scale = 640 / max(w, h) if max(w, h) > 640 else 1
            if scale != 1:
                import cv2
                frame = cv2.resize(frame, (int(w * scale), int(h * scale)))
                h, w = frame.shape[:2]
            detector.setInputSize((w, h))
            _, found = detector.detect(frame)
            if found is not None and len(found):
                x, y, fw, fh = max(found, key=lambda f: f[2] * f[3])[:4]  # the biggest face is the speaker
                out.append({"t": round(float(t), 2), "x": round(float((x + fw / 2) / w), 3),
                            "y": round(float((y + fh / 2) / h), 3), "h": round(float(fh / h), 3)})
            if log and int(t) % 10 == 0:
                log(f"progress {t:.1f} {duration:.1f}")
    return {"faces": out}


def _envelope(x, sr, ms):
    n = max(1, int(sr * ms / 1000))
    return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, mode="same") + 1e-12)


def enhance(path, out, log=None):
    """A clean, even voice: remove rumble and steady noise, compress gently, then loudness -16 LUFS."""
    import av
    import noisereduce
    import pyloudnorm
    import soundfile as sf
    from scipy.signal import butter, sosfilt

    from voice import level

    sr = 48000
    chunks = []
    with av.open(path) as box:
        resampler = av.AudioResampler(format="flt", layout="mono", rate=sr)
        for frame in box.decode(audio=0):
            for f in resampler.resample(frame):
                chunks.append(f.to_ndarray().reshape(-1))
        for f in resampler.resample(None):
            chunks.append(f.to_ndarray().reshape(-1))
    audio = np.concatenate(chunks).astype(np.float32) if chunks else np.zeros(sr, dtype=np.float32)
    if log:
        log("progress 1 4")
    audio = sosfilt(butter(2, 80, "highpass", fs=sr, output="sos"), audio).astype(np.float32)
    audio = noisereduce.reduce_noise(y=audio, sr=sr, stationary=True, prop_decrease=0.75).astype(np.float32)
    if log:
        log("progress 2 4")
    # Gentle compression: above -26 dBFS, 3:1, smoothed so it never pumps.
    env = _envelope(audio, sr, 30)
    threshold = 10 ** (-26 / 20)
    gain = np.where(env > threshold, (env / threshold) ** (1 / 3 - 1), 1.0)
    gain = np.convolve(gain, np.ones(int(sr * 0.05)) / int(sr * 0.05), mode="same")
    audio = (audio * gain).astype(np.float32)
    if log:
        log("progress 3 4")
    audio = level(audio, pyloudnorm.Meter(sr), target=-16.0)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    sf.write(out, audio, sr, subtype="PCM_16")
    return {"seconds": len(audio) / sr}


def pauses(path, min_len=0.15):
    """Silences in the voice (start, end in seconds), from the loudness every 10 ms.
    Used to snap word times to where speech really starts and stops."""
    import av
    sr = 16000
    chunks = []
    with av.open(path) as box:
        resampler = av.AudioResampler(format="flt", layout="mono", rate=sr)
        for frame in box.decode(audio=0):
            for f in resampler.resample(frame):
                chunks.append(f.to_ndarray().reshape(-1))
    audio = np.concatenate(chunks) if chunks else np.zeros(sr, dtype=np.float32)
    hop = sr // 100
    n = len(audio) // hop
    rms = np.sqrt(np.mean(audio[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms)
    quiet = db < np.percentile(db, 20) + 10
    out, i = [], 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) / 100 >= min_len:
                out.append([round(i / 100, 2), round(j / 100, 2)])
            i = j
        else:
            i += 1
    return {"pauses": out}
