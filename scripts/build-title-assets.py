# /// script
# dependencies = ["pillow"]
# ///
"""トップ画面のドット絵素材を作る。

使い方: uv run scripts/build-title-assets.py <背景256x455.png> <題字256x455.png> <雪片アトラス(6x6).webp>
出力は assets/images/landing/。座標はすべて 256 ドット幅の論理格子。
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets/images/landing"
W, H = 256, 455

bg = Image.open(sys.argv[1]).convert("RGB")
logo = Image.open(sys.argv[2]).convert("RGBA")
atlas = Image.open(sys.argv[3]).getchannel("A")
assert bg.size == (W, H) and logo.size == (W, H)


# --- 灯と海の反射 -----------------------------------------------------------
RAMP = [(33, 41, 41), (66, 82, 66), (82, 99, 90), (107, 123, 107), (148, 165, 156), (206, 239, 181)]
LIT = set(RAMP[1:])
WATER = RAMP[0]
SKY = [(41, 49, 58), (49, 58, 66)]
GLOW_X, GLOW_Y, GLOW_W, GLOW_H = 32, 78, 108, 342
STEPS = [0, 1, 2, 3, 4, 3, 2, 1]  # 5 段階の明るさを往復。3 が元の絵。
SHIFT = [-3, -2, -1, 0, 1]
BAND_PHASE = [0, 1, 0, -1]
BAND_DX = [0, 1, 0, -1, 0, -1, 0, 1]


def snow_covered(x, y):
    """雪をかぶった岩は光らせない。"""
    rocks = [(94, 298, 44, 17), (58, 385, 34, 30)]
    return any(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 for cx, cy, rx, ry in rocks)


def reflective(x, y):
    return 34 <= x < 138 and 188 <= y < 418 and not snow_covered(x, y) and bg.getpixel((x, y)) in LIT


def reflection(frame, step):
    for y in range(188, 418):
        band = (y - 188) // 5
        phase = step + BAND_PHASE[band % 4]
        level = STEPS[phase % len(STEPS)]
        dx = 0 if level == 3 else BAND_DX[(step + band) % len(BAND_DX)]
        for x in range(34, 138):
            if snow_covered(x, y):
                continue
            original = bg.getpixel((x, y))
            if reflective(x - dx, y):
                index = RAMP.index(bg.getpixel((x - dx, y))) + SHIFT[level]
                color = RAMP[max(0, min(len(RAMP) - 1, index))]
            elif reflective(x, y):
                color = WATER
            else:
                continue
            if color != original:
                frame.putpixel((x - GLOW_X, y - GLOW_Y), color + (255,))


def lamp(frame, step):
    level = STEPS[step]
    if level == 3:
        return
    scale = [0.68, 0.8, 0.9, 1, 1.22][level]
    core = [RAMP[3], RAMP[4], RAMP[5], RAMP[5], RAMP[5]][level]
    for y in range(80, 116):
        for x in range(66, 107):
            original = bg.getpixel((x, y))
            d = math.hypot(x - 85.6, y - 99)
            pole = y >= 104 and abs(x - 86) <= 3
            wire = y >= 103 and x >= 93
            if pole or wire or d > 18 or original not in LIT | set(SKY):
                continue
            if d <= 5.6 * scale:
                color = core
            elif d <= 7.4 * scale:
                color = RAMP[3] if level else RAMP[2]
            elif d <= 9.4 * scale:
                color = RAMP[2]
            elif d <= 13.6 * scale:
                color = RAMP[1]
            else:
                color = SKY[1] if original in LIT else original
            if color != original:
                frame.putpixel((x - GLOW_X, y - GLOW_Y), color + (255,))


def glow_sheet():
    sheet = Image.new("RGBA", (GLOW_W * len(STEPS), GLOW_H))
    for step in range(len(STEPS)):
        frame = Image.new("RGBA", (GLOW_W, GLOW_H))
        reflection(frame, step)
        lamp(frame, step)
        sheet.paste(frame, (step * GLOW_W, 0))
    return sheet


# --- 大粒の雪片 -------------------------------------------------------------
def flake_sheet():
    """36 粒を 20x20 の升に並べる。3 階調で、右下の縁は一段暗くして形を出す。"""
    rng = random.Random(7)
    cell = atlas.width // 6
    sheet = Image.new("RGBA", (36 * 20, 20))
    tones = [(150, 164, 172, 255), (200, 210, 214, 255), (248, 248, 248, 255)]
    for i in range(36):
        x0, y0 = i % 6 * cell, i // 6 * cell
        chip = atlas.crop((x0, y0, x0 + cell, y0 + cell))
        chip = chip.crop(chip.point(lambda v: 255 if v > 40 else 0).getbbox())
        k = rng.randrange(7, 19) / max(chip.size)
        size = (max(2, round(chip.width * k)), max(2, round(chip.height * k)))
        chip = chip.resize(size, Image.BOX)
        peak = chip.getextrema()[1]

        def tone(x, y):
            if not (0 <= x < chip.width and 0 <= y < chip.height):
                return -1
            a = chip.getpixel((x, y)) / peak
            return 2 if a > 0.74 else 1 if a > 0.5 else 0 if a > 0.27 else -1

        for y in range(chip.height):
            for x in range(chip.width):
                t = tone(x, y)
                if t < 0:
                    continue
                if t == 2 and (tone(x + 1, y + 1) < 1 or tone(x, y + 2) < 0):
                    t = 1
                sheet.putpixel((i * 20 + x, y), tones[t])
    return sheet


OUT.mkdir(parents=True, exist_ok=True)
bg.save(OUT / "title-bg.png", optimize=True)
logo.save(OUT / "title-logo.png", optimize=True)
glow_sheet().save(OUT / "title-glow.png", optimize=True)
flake_sheet().save(OUT / "title-flakes.png", optimize=True)
