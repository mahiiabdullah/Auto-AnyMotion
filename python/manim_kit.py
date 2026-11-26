"""Base class for Manim scenes that follow the narration cues."""
import json
import os

from manim import Scene, config

INK, BLUE_, YELLOW_, PINK_, GREEN_ = "#F4F7FF", "#4CC9F0", "#FFD166", "#F72585", "#80ED99"


class CueScene(Scene):
    def setup(self):
        with open(os.environ["STUDIO_TIMINGS"], encoding="utf-8") as f:
            self.info = json.load(f)[os.environ["STUDIO_SCENE"]]
        data = os.environ.get("STUDIO_DATA", "")
        self.data = json.load(open(data, encoding="utf-8")) if data and os.path.exists(data) else {}

    def at(self, cue):
        """Wait until the narrator says the word after {{cue}}."""
        self._wait_until(self.info["cues"][cue] / config.frame_rate)

    def finish(self):
        """Hold until the scene's audio ends. Call last."""
        self._wait_until(self.info["durationInFrames"] / config.frame_rate)

    def _wait_until(self, seconds):
        gap = seconds - self.renderer.time
        if gap >= 1 / config.frame_rate:
            self.wait(gap)
        elif gap < -0.25:
            print(f"WARNING: animation is {-gap:.2f}s late at t={seconds:.2f}s")
