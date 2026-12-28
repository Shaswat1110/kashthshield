"""Cut the two public satellite maps to the Saharanpur area.

Forest 2020 : JRC GFC2020 V4 (0 = not forest, 1 = forest)
Tree loss   : Hansen Global Forest Change v1.13, lossyear (0 = none, 1-25 = 2001-2025)

Only our area is read from the remote files. Pixel values are copied unchanged.
Usage: python scripts/prepare_maps.py     (needs: pip install rasterio numpy)
"""
import os
from pathlib import Path

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="60", GDAL_HTTP_MAX_RETRY="3")
import numpy as np
import rasterio
from rasterio.windows import from_bounds

W, S, E, N = 77.3, 29.8, 77.9, 30.4
OUT = Path(__file__).resolve().parent.parent / "public" / "rasters"
JRC = "https://data.source.coop/epoch/jrc-global-forest-cover-2020/v4/JRC_GFC2020_V4_COG.tif"
HANSEN = ("https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/"
          "Hansen_GFC-2025-v1.13_lossyear_{}_070E.tif")


def read(url, south, north):
    with rasterio.open("/vsicurl/" + url) as src:
        win = from_bounds(W, south, E, north, src.transform)
        whole = win.round_offsets().round_lengths()
        assert abs(win.col_off - whole.col_off) < 0.01 and abs(win.row_off - whole.row_off) < 0.01, "grid not aligned"
        return src.read(1, window=whole)


def save(name, data, pixels_per_degree):
    transform = rasterio.transform.from_origin(W, N, 1 / pixels_per_degree, 1 / pixels_per_degree)
    with rasterio.open(OUT / name, "w", driver="COG", height=data.shape[0], width=data.shape[1], count=1,
                       dtype="uint8", crs="EPSG:4326", transform=transform, compress="DEFLATE",
                       blocksize=256, overview_resampling="nearest") as dst:
        dst.write(data, 1)
    print(f"{name}: {data.shape}, {(OUT / name).stat().st_size / 1024:.0f} KB, values {np.unique(data).tolist()}")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    forest = read(JRC, S, N)
    loss = np.vstack([read(HANSEN.format("40N"), 30.0, N), read(HANSEN.format("30N"), S, 30.0)])
    assert forest.shape == (7200, 7200) and loss.shape == (2400, 2400), (forest.shape, loss.shape)
    save("forest_gfc2020_v4.tif", forest, 12000)
    save("loss_hansen_v1_13.tif", loss, 4000)
