"""Makes the skies out of the scans brought by fetch.py. python -I scripts/vatra/fetch_skies.py RAW
  public/textures/vatra/sky/<name>.webp   2048 x 576. x: once around. y: from the zenith down to 11.25 degrees under the horizon.
  light = value * value * TOP, where 1 is the middle of the whole sky. The sun is cut off at TOP: the game has its own."""
import pathlib
import sys

import cv2
import numpy as np

RAW = pathlib.Path(sys.argv[1]) / 'polyhaven'
OUT = pathlib.Path(__file__).resolve().parents[2] / 'public/textures/vatra/sky'
# name: scan, how much of its colour stays, how strong its clouds are.
SKIES = {
    'storm': ('overcast_soil_puresky', 1, 1.25),
    'dusk': ('belfast_sunset_puresky', 1, 1.1),
    'low': ('scythian_tombs_puresky', 0.9, 1.1),
    'pale': ('snow_field_2_puresky', 0.8, 1.5),
    'veil': ('kloofendal_overcast_puresky', 0.9, 1.25),
}
TOP = 6.0
OUT.mkdir(parents=True, exist_ok=True)
for name, (scan, keep, strong) in SKIES.items():
    a = cv2.imread(str(RAW / scan / f'{scan}_2k.hdr'), cv2.IMREAD_UNCHANGED).astype(np.float32)[..., ::-1]
    a = cv2.resize(a, (2048, 1024), interpolation=cv2.INTER_AREA)
    light = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # Where the sun is, so that it can be turned to where the sun of a land stands.
    y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(np.minimum(light, np.percentile(light, 99.7)), (0, 0), 24)[:512]), (512, 2048))
    middle = np.median(light[:500])
    a = light[..., None] + (a - light[..., None]) * keep
    a = np.maximum(a / middle, 0) * (np.maximum(light, 1e-4) / middle)[..., None] ** (strong - 1)
    a = np.sqrt(np.clip(a / TOP, 0, 1))[:576]
    # A breath of noise keeps the soft parts free of steps.
    a += (np.random.default_rng(3).random(a.shape, np.float32) - 0.5) / 255
    cv2.imwrite(str(OUT / f'{name}.webp'), np.clip(a[..., ::-1] * 255 + 0.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 95])
    print(name, round((OUT / f'{name}.webp').stat().st_size / 1024), 'KB, sun at x', round(float(x) / 2048, 3), 'up', round(90 - y * 180 / 1024, 1))
