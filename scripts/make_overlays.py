"""Draw the two satellite maps as see-through pictures for the overview map.

They are for looking only. The farm check always reads the original pixels in public/rasters.
Needs: pip install rasterio numpy pillow
"""
from pathlib import Path
import numpy as np
import rasterio
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
forest = rasterio.open(ROOT / "public/rasters/forest_gfc2020_v4.tif").read(1)
loss = rasterio.open(ROOT / "public/rasters/loss_hansen_v1_13.tif").read(1)

# Web maps stretch north-south (Mercator), so pick the right source row for every picture row.
SIZE = 2400
merc = lambda lat: np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))
y = np.linspace(merc(30.4), merc(29.8), SIZE + 1)
lat = np.degrees(2 * np.arctan(np.exp((y[:-1] + y[1:]) / 2)) - np.pi / 2)
frow = np.clip(((30.4 - lat) * 12000).astype(int), 0, 7199)
share = forest.reshape(2400, 3, 2400, 3).mean((1, 3))[frow // 3] >= 0.5
late = (loss[frow // 3] >= 21)


def save(name, mask, colour):
    image = Image.fromarray(mask.astype("uint8"), "P")
    image.putpalette([0, 0, 0, *colour])
    image.save(ROOT / "public/overlays" / name, transparency=0, optimize=True, bits=1)


(ROOT / "public/overlays").mkdir(exist_ok=True)
save("forest.png", share, (31, 122, 77))
save("loss.png", late, (214, 110, 10))
save("cleared.png", share & late, (194, 31, 57))  # forest in 2020 that lost its trees later
