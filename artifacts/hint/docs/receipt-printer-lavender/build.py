"""Builds the share printer pictures from Jack's lavender printer (Dec 9 copy, 514 x 335 JPEG on white).

Both pictures sit on the same canvas the share screen already measures in (1434 x 1097 units), with the
paper slot where the paper window expects it, and are saved at phone size (1032 px wide).
"""
import sys
import numpy as np, cv2
from PIL import Image

SRC = sys.argv[1]; OUT = sys.argv[2]
UNIT_W, UNIT_H = 1434, 1097           # the canvas the CSS measures in
S = 3.03                               # source px -> canvas units (slot 322 px -> 976 units, paper is 952)
OFF_X, OFF_Y = -62.2, 33.7             # slot centre x -> 715, slot top -> 773 (paper line is 790)
OUT_W = 1032; K = OUT_W / UNIT_W; OUT_H = round(UNIT_H * K)

src = cv2.cvtColor(cv2.imread(SRC), cv2.COLOR_BGR2RGB)
h, w = src.shape[:2]
scale = S * K
big = cv2.resize(src, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
# A light unsharp pass gives the enlarged gold lines back a little edge without ringing.
blur = cv2.GaussianBlur(big, (0, 0), 1.2)
big = np.clip(big + 0.35 * (big - blur), 0, 255)

# Cut the white page away: only white that is connected to the border is background.
d = 255 - big.min(axis=2)                      # 0 on pure white
near_white = (d < 12).astype(np.uint8)
ff = near_white.copy(); mask = np.zeros((ff.shape[0] + 2, ff.shape[1] + 2), np.uint8)
for seed in [(0, 0), (ff.shape[1] - 1, 0), (0, ff.shape[0] - 1), (ff.shape[1] - 1, ff.shape[0] - 1)]:
    cv2.floodFill(ff, mask, seed, 2)
bg = (ff == 2)
band = cv2.dilate(bg.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)   # the anti-aliased rim
alpha = np.ones(d.shape, np.float32)
alpha[band] = np.clip((d[band] - 6) / 46.0, 0, 1)
alpha[bg] = 0
alpha = cv2.GaussianBlur(alpha, (0, 0), 0.6)
alpha[bg & (cv2.erode(bg.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)] = 0
# Take the white page back out of the rim colours.
a3 = np.clip(alpha, 1e-3, 1)[..., None]
rgb = np.clip((big - (1 - a3) * 255) / a3, 0, 255)
rgb[alpha < 0.02] = 0

def place(rgb, alpha):
    canvas = np.zeros((OUT_H, OUT_W, 4), np.float32)
    ox, oy = round(OFF_X * K), round(OFF_Y * K)
    x0, y0 = max(ox, 0), max(oy, 0)
    sx0, sy0 = x0 - ox, y0 - oy
    ww = min(rgb.shape[1] - sx0, OUT_W - x0); hh = min(rgb.shape[0] - sy0, OUT_H - y0)
    canvas[y0:y0 + hh, x0:x0 + ww, :3] = rgb[sy0:sy0 + hh, sx0:sx0 + ww]
    canvas[y0:y0 + hh, x0:x0 + ww, 3] = alpha[sy0:sy0 + hh, sx0:sx0 + ww] * 255
    return canvas

light = place(rgb, alpha)
Image.fromarray(np.clip(light, 0, 255).astype(np.uint8), "RGBA").save(f"{OUT}/hint-printer-lavender.png", optimize=True)

# Night: the same printer in the app's plum, keeping its gold and its lilac button.
r, g, b = [rgb[..., i] / 255 for i in range(3)]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
lab = cv2.cvtColor((rgb / 255).astype(np.float32), cv2.COLOR_RGB2Lab)
def smooth(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
# Gold is whatever leans yellow: the stars, their glow, the thin frame lines and the constellation.
# Cream (b* about 5) and the shell's peach shading (about 10) stay with the body.
gold = smooth(cv2.GaussianBlur(lab[..., 2], (0, 0), 1.3), 9.5, 19.0)
# A star's core is almost white, so it carries little yellow: keep it lit where it sits inside gold.
near_gold = cv2.GaussianBlur(cv2.dilate((gold > 0.35).astype(np.float32), np.ones((13, 13), np.uint8)), (0, 0), 2)
gold = np.maximum(gold, smooth(lab[..., 0], 93.5, 97.0) * near_gold)
stops = np.array([0.0, 0.40, 0.66, 0.90, 1.0])
ramp = np.array([[10, 6, 13], [38, 25, 47], [58, 41, 71], [78, 59, 96], [98, 78, 118]], np.float32)
t = np.clip((lum - 0.14) / (0.97 - 0.14), 0, 1)
night = np.stack([np.interp(t, stops, ramp[:, i]) for i in range(3)], axis=-1)
# A trace of the artwork's own warmth keeps the cream panel and lavender shell distinct at night.
night = night * 0.9 + (rgb * (night.mean(axis=-1, keepdims=True) / np.maximum(rgb.mean(axis=-1, keepdims=True), 1))) * 0.1
gold_colour = np.clip(rgb * np.array([0.95, 0.84, 0.64], np.float32), 0, 255)
# Laid over the plum as light (a screen blend), so a star's halo stays a soft glow and its core stays bright.
light_gold = gold_colour * (gold[..., None] ** 1.25)
night = 255 - (255 - night) * (255 - light_gold) / 255
# The round button stays a small lilac light.
yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]].astype(np.float32)
bx, by = 428 * scale, 197 * scale
orb = np.clip(1 - np.hypot(xx - bx, yy - by) / (27 * scale), 0, 1) ** 1.4
lilac = np.clip(rgb * np.array([0.80, 0.70, 0.98], np.float32), 0, 255)
night = night * (1 - orb[..., None] * 0.85) + lilac * orb[..., None] * 0.85
dark = place(np.clip(night, 0, 255), alpha)
Image.fromarray(np.clip(dark, 0, 255).astype(np.uint8), "RGBA").save(f"{OUT}/hint-printer-lavender-night.png", optimize=True)

# Report where things landed, in canvas units, for the stylesheet.
al = light[..., 3]; ys, xs = np.where(al > 20)
print("canvas", OUT_W, OUT_H, "opaque bbox units x", round(xs.min() / K), round(xs.max() / K), "y", round(ys.min() / K), round(ys.max() / K))
print("slot units x", round(OFF_X + 96 * S), round(OFF_X + 417 * S), "y", round(OFF_Y + 244 * S), round(OFF_Y + 260 * S))
print("button units", round(OFF_X + 428 * S), round(OFF_Y + 197 * S))
