from manim import DOWN, UP, FadeIn, GrowFromEdge, LaggedStart, MathTex, Rectangle, Text, VGroup, Write
from manim_kit import BLUE_, INK, YELLOW_, CueScene


class Rule(CueScene):
    def construct(self):
        bars = VGroup()
        for i in range(8):
            value = 2 ** (7 - i)
            height = 0.25 + 3.0 * value / 128
            bar = Rectangle(width=0.9, height=height, fill_color=BLUE_, fill_opacity=1, stroke_width=0)
            bar.move_to([(i - 3.5) * 1.3, -1.8 + height / 2, 0])
            label = Text(str(value), font_size=30, color=INK).next_to(bar, UP, buff=0.15)
            place = MathTex(f"2^{{{7 - i}}}", font_size=34, color=INK).next_to(bar, DOWN, buff=0.15)
            bars.add(VGroup(bar, label, place))

        self.at("powers")
        self.play(LaggedStart(*[
            LaggedStart(GrowFromEdge(g[0], DOWN), FadeIn(g[1]), FadeIn(g[2]), lag_ratio=0.2)
            for g in reversed(bars)
        ], lag_ratio=0.2), run_time=2)
        self.at("rule")
        rule = MathTex(r"x \ll n \;=\; x \cdot 2^{n}", font_size=80, color=YELLOW_).to_edge(UP, buff=0.5)
        self.play(Write(rule), run_time=1.2)
        self.finish()
