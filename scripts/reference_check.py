"""Second, separate calculation of the farm check, used to test the browser code.

It uses a different method (1 m sample points instead of exact clipping) and writes
tests/reference.json. Needs: pip install rasterio numpy
"""
import json
from pathlib import Path
import numpy as np
import rasterio

ROOT = Path(__file__).resolve().parent.parent
forest = rasterio.open(ROOT / "public/rasters/forest_gfc2020_v4.tif").read(1)
loss = rasterio.open(ROOT / "public/rasters/loss_hansen_v1_13.tif").read(1)
R, D = 6371008.8, np.pi / 180


def inside(x, y, ring):
    hit = np.zeros(x.shape, bool)
    for (x1, y1), (x2, y2) in zip(ring[:-1], ring[1:]):
        if y1 != y2:
            hit ^= ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    return hit


def measure(ring, step=1.0):
    xs, ys = zip(*ring)
    lat0 = np.mean(ys)
    dy, dx = step / (R * D), step / (R * D * np.cos(lat0 * D))
    X, Y = np.meshgrid(np.arange(min(xs) + dx / 2, max(xs), dx), np.arange(min(ys) + dy / 2, max(ys), dy))
    keep = inside(X, Y, ring)
    X, Y = X[keep], Y[keep]
    ha = (R * D) ** 2 * dx * dy * np.cos(Y * D) / 1e4
    f = forest[np.floor((30.4 - Y) * 12000).astype(int), np.floor((X - 77.3) * 12000).astype(int)] == 1
    y = loss[np.floor((30.4 - Y) * 4000).astype(int), np.floor((X - 77.3) * 4000).astype(int)]
    late, early = (y >= 21) & (y <= 25), (y >= 1) & (y <= 20)
    s = lambda m: float(ha[m].sum())
    return dict(farmHa=float(ha.sum()), forestHa=s(f), lossHa=s(late), earlyLossHa=s(early), overlapHa=s(f & late))


rng = np.random.default_rng(2020)
rows, cols = np.nonzero((loss >= 21) & (forest[1::3, 1::3] == 1))
cases = []
for i in range(40):
    if i % 2:  # half the farms sit on later loss in 2020 forest, so the numbers are not all zero
        k = rng.integers(len(rows)); lat, lon = 30.4 - rows[k] / 4000, 77.3 + cols[k] / 4000
    else:
        lat, lon = rng.uniform(29.82, 30.38), rng.uniform(77.32, 77.88)
    lat, lon = np.clip(lat, 29.81, 30.39), np.clip(lon, 77.31, 77.89)
    n, size = rng.integers(3, 9), rng.uniform(40, 220)
    a = np.sort(rng.uniform(0, 2 * np.pi, n)); r = size * rng.uniform(0.5, 1, n)
    ring = [[float(lon + r_ * np.cos(a_) / (111195 * np.cos(lat * D))), float(lat + r_ * np.sin(a_) / 111195)] for a_, r_ in zip(a, r)]
    ring.append(ring[0])
    cases.append(dict(ring=ring, expected=measure(ring)))
(ROOT / "tests/reference.json").write_text(json.dumps(cases))
print(len(cases), "farms;", sum(c["expected"]["overlapHa"] > 0.05 for c in cases), "with real overlap")
