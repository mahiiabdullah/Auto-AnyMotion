"""Compute every number shown on screen here. Print one JSON object."""
import json

import numpy as np

words = ["cat", "milk", "it"]
query_it = np.array([2.0, 1.0])
keys = np.array([[2.0, 1.0], [0.0, 1.0], [1.0, 0.0]])
values = np.array([[1.0, 0.0], [0.0, 1.0], [0.2, 0.2]])  # columns: animal, drink

scores = keys @ query_it
scaled = scores / np.sqrt(keys.shape[1])
weights = np.exp(scaled) / np.exp(scaled).sum()
output = weights @ values
percent = np.round(weights * 100).astype(int)

# Matrix form: one query per word (the row for "it" is query_it).
queries = np.array([[2.0, 0.0], [0.0, 2.0], query_it])
all_scores = np.exp(queries @ keys.T / np.sqrt(keys.shape[1]))
attention = all_scores / all_scores.sum(axis=1, keepdims=True)
assert np.allclose(attention[2], weights)

# Longer made-up vectors, only to illustrate that real vectors are long.
illustration = np.round(np.random.default_rng(7).uniform(-1, 1, size=(3, 4)), 1)

# Every number the narration states.
assert query_it.tolist() == [2, 1]
assert scores.tolist() == [5, 1, 2]
assert percent.tolist() == [85, 5, 10]
assert np.round(output, 2).tolist() == [0.87, 0.07]

print(json.dumps({
    "words": words,
    "query": query_it.tolist(),
    "keys": keys.tolist(),
    "values": values.tolist(),
    "scores": scores.tolist(),
    "scaled": scaled.tolist(),
    "weights": weights.tolist(),
    "percent": percent.tolist(),
    "output": output.tolist(),
    "queries": queries.tolist(),
    "attention": attention.tolist(),
    "illustration": illustration.tolist(),
}))
