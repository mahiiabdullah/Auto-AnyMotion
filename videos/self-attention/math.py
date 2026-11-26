"""Scoring and softmax scenes. The host stands at the right, so content stays left of x = 4.8."""
from manim import (DOWN, LEFT, RIGHT, UP, Create, FadeIn, GrowFromEdge, Indicate, Line, Rectangle,
                   SurroundingRectangle, Text, VGroup, Write)
from manim import MathTex
from manim_kit import BLUE_, GREEN_, INK, PINK_, YELLOW_, CueScene

DIM = "#8D93C7"
ROWS = [1.0, -0.4, -1.8]


def vector(values, color):
    return MathTex(r"\begin{bmatrix}" + r" & ".join(f"{v:g}" for v in values) + r"\end{bmatrix}",
                   font_size=52, color=color)


def word(text, color=INK):
    return Text(text, font="Consolas", font_size=40, color=color)


class Score(CueScene):
    def construct(self):
        d = self.data
        title = MathTex(r"\text{score} = \text{query} \cdot \text{key}", font_size=64, color=INK).move_to([-0.5, 3.1, 0])
        note = Text("toy numbers, picked for this example", font_size=24, color=DIM).next_to(title, DOWN, buff=0.15)
        names = VGroup(*[word(w).move_to([-5.4, y, 0]) for w, y in zip(d["words"], ROWS)])
        keys = VGroup(*[vector(k, BLUE_).move_to([-3.4, y, 0]) for k, y in zip(d["keys"], ROWS)])
        head = Text("key", font_size=30, color=BLUE_).move_to([-3.4, 1.8, 0])
        self.play(Write(title), FadeIn(note), run_time=1.2)
        self.play(FadeIn(names), FadeIn(keys), FadeIn(head), run_time=1)

        self.at("query")
        query = VGroup(Text("query of “it”", font_size=30, color=YELLOW_),
                       vector(d["query"], YELLOW_)).arrange(DOWN, buff=0.25).move_to([3.9, 1.45, 0])
        self.play(FadeIn(query, shift=DOWN * 0.3), run_time=0.8)

        self.at("dot")
        self.play(Indicate(query[1], color=YELLOW_), Indicate(keys, color=BLUE_), run_time=1.2)

        results = []
        for cue, i in (("cat", 0), ("milk", 1), ("it", 2)):
            self.at(cue)
            q, k = d["query"], d["keys"][i]
            terms = MathTex(
                rf"{q[0]:g}", r"\times", rf"{k[0]:g}", "+", rf"{q[1]:g}", r"\times", rf"{k[1]:g}", "=",
                rf"{d['scores'][i]:g}", font_size=52, color=INK)
            for j in (0, 4):
                terms[j].set_color(YELLOW_)
            for j in (2, 6):
                terms[j].set_color(BLUE_)
            terms[8].set_color(GREEN_).scale(1.3)
            terms.move_to([0.3, ROWS[i], 0])
            self.play(FadeIn(terms, shift=RIGHT * 0.3), run_time=0.8)
            results.append(terms[8])

        self.at("better")
        box = SurroundingRectangle(VGroup(names[0], results[0]), color=GREEN_, buff=0.2, corner_radius=0.15)
        self.play(Create(box), run_time=0.8)
        self.finish()


class Softmax(CueScene):
    def construct(self):
        d = self.data
        names = VGroup(*[word(w).move_to([-5.8, y, 0]) for w, y in zip(d["words"], ROWS)])
        raw = VGroup(*[MathTex(f"{v:g}", font_size=56, color=GREEN_).move_to([-4.2, y, 0])
                       for v, y in zip(d["scores"], ROWS)])
        raw_head = Text("score", font_size=28, color=DIM).move_to([-4.2, 1.9, 0])
        self.play(FadeIn(names), FadeIn(raw), FadeIn(raw_head), run_time=0.8)

        self.at("scale")
        scale_head = MathTex(r"\div \sqrt{d_k} = \sqrt{2}", font_size=44, color=YELLOW_).move_to([-2.0, 1.95, 0])
        scaled = VGroup(*[MathTex(f"{v:.2f}", font_size=56, color=YELLOW_).move_to([-2.0, y, 0])
                          for v, y in zip(d["scaled"], ROWS)])
        self.play(Write(scale_head), run_time=0.8)
        self.play(*[FadeIn(s, shift=RIGHT * 0.5) for s in scaled], run_time=1)

        self.at("softmax")
        formula = MathTex(r"\text{softmax}(z_i) = \frac{e^{z_i}}{\sum_j e^{z_j}}", font_size=48, color=INK)
        formula.move_to([0.2, 3.15, 0])
        axis = Line([-0.6, 1.6, 0], [-0.6, -2.4, 0], color=DIM)
        self.play(Write(formula), Create(axis), run_time=1.5)

        self.at("sum")
        total = Text(f"weights add up to {sum(d['percent'])}%", font_size=30, color=GREEN_).move_to([2.0, 1.95, 0])
        self.play(FadeIn(total, shift=UP * 0.2), run_time=0.8)

        for cue, i, color in (("cat", 0, PINK_), ("milk", 1, BLUE_), ("it", 2, BLUE_)):
            self.at(cue)
            width = 4.2 * d["weights"][i]
            bar = Rectangle(width=width, height=0.75, fill_color=color, fill_opacity=1, stroke_width=0)
            bar.move_to([-0.6 + width / 2, ROWS[i], 0])
            label = Text(f"{d['percent'][i]}%", font_size=40, color=INK).next_to(bar, RIGHT, buff=0.2)
            self.play(GrowFromEdge(bar, LEFT), FadeIn(label), run_time=0.8)
        self.finish()
