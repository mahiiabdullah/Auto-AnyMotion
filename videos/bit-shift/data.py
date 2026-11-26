"""Compute every number shown on screen here. Print one JSON object."""
import json


def bits(x):
    return [int(c) for c in format(x, "08b")]


start, big = 5, 200
steps = [{"value": start << n, "bits": bits((start << n) & 0xFF)} for n in range(3)]
wrapped = (big << 1) & 0xFF
assert [s["value"] for s in steps] == [5, 10, 20] and wrapped == 144  # matches the narration

print(json.dumps({
    "steps": steps,
    "overflow": {"input": big, "ideal": big << 1, "result": wrapped, "before": bits(big), "after": bits(wrapped)},
}))
