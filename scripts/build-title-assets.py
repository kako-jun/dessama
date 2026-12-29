# /// script
# dependencies = ["pillow"]
# ///
"""トップ画面の海のマスクと、大粒の雪片を作る。

使い方: uv run scripts/build-title-assets.py
入力は assets/images/landing/ の title-bg.png (256x455) と scripts/title-flakes-atlas.webp (6x6 の雪片)。
出力は title-sea-mask.png と title-flakes.png。座標はすべて 256 ドット幅の論理格子。
"""
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/images/landing"
W, H = 256, 455

bg = Image.open(OUT / "title-bg.png").convert("RGB")
atlas = Image.open(ROOT / "scripts/title-flakes-atlas.webp").getchannel("A")
assert bg.size == (W, H)


# --- 海のマスク -------------------------------------------------------------
# 揺らさないもの: 水平線より上、雪をかぶった岩、灯の浮き、灯柱。
STILL = [
    [(50, 285), (62, 280), (100, 296), (112, 308), (96, 312), (52, 296)],
    [(186, 306), (214, 288), (232, 287), (256, 298), (256, 330), (220, 330), (188, 322)],
    [(29, 372), (38, 363), (88, 376), (92, 420), (31, 420)],
    [(0, 426), (30, 426), (100, 442), (130, 455), (0, 455)],
    [(82, 171), (92, 171), (93, 188), (81, 188)],
    [(160, 447), (226, 447), (226, 455), (160, 455)],
    [(84, 95), (89, 95), (89, 175), (84, 175)],
]
# 灯の反射の光の色。
LIT = {(66, 82, 66), (82, 99, 90), (107, 123, 107), (148, 165, 156), (206, 239, 181)}


def sea_mask():
    """赤=動かさない画素、緑=灯の明るさに合わせて光る画素。"""
    still = Image.new("L", (W, H), 0)
    draw = ImageDraw.Draw(still)
    draw.rectangle((0, 0, W, 154), fill=255)
    for polygon in STILL:
        draw.polygon(polygon, fill=255)
    lit = Image.new("L", (W, H), 0)
    for y in range(188, 418):
        for x in range(34, 138):
            if not still.getpixel((x, y)) and bg.getpixel((x, y)) in LIT:
                lit.putpixel((x, y), 255)
    return Image.merge("RGB", (still, lit, Image.new("L", (W, H), 0)))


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


sea_mask().save(OUT / "title-sea-mask.png", optimize=True)
flake_sheet().save(OUT / "title-flakes.png", optimize=True)
