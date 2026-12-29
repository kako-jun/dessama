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
OFFSET = 384  # 横長画面用に左右へ広げる幅。src/lib/stage.mjs の BG_OFFSET と揃える。
WIDE = 1024

bg = Image.open(sys.argv[1]).convert("RGB")
logo = Image.open(sys.argv[2]).convert("RGBA")
atlas = Image.open(sys.argv[3]).getchannel("A")
assert bg.size == (W, H) and logo.size == (W, H)


BLOCK, LAP = 40, 12


def without_wire():
    """電線の通り道を、7 ドット上の空で塗りつぶした原画。"""
    points = [(92, 107), (116, 106), (140, 100), (166, 91), (192, 82), (216, 72), (W - 1, 53)]
    clean = bg.copy()
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        for x in range(x0, x1 + 1):
            wy = round(y0 + (y1 - y0) * (x - x0) / (x1 - x0))
            for y in range(wy - 3, wy + 4):
                if not (x < 101 and y > 80):
                    clean.putpixel((x, y), bg.getpixel((x, y - 7)))
    return clean


def clean_sheet(clean):
    """継ぎ足しの元になる帯。空は灯のまわりを除く全幅、海は岩の少ない x=150..255。"""
    sheet = Image.new("RGB", (223, H))
    sheet.paste(clean.crop((0, 0, 70, H)), (0, 0))
    sheet.paste(clean.crop((103, 0, W, H)), (70, 0))
    sea = clean.crop((150, 0, W, H))
    sea.paste(sea.crop((0, 212, sea.width, 284)), (0, 284))
    sea.paste(sea.crop((0, 372, sea.width, 402)), (0, 425))
    sea = sea.crop((0, 154, sea.width, H))
    # 折り返しながら並べると、つなぎ目が出ない。
    mirrored = sea.transpose(Image.FLIP_LEFT_RIGHT)
    for i in range(3):
        sheet.paste(mirrored if i % 2 else sea, (i * sea.width, 154))
    return sheet


def seam(cost):
    """上から下へ、差の小さい画素をたどる切れ目を返す (行ごとの x)。"""
    total = [cost[0][:]]
    for row in cost[1:]:
        prev = total[-1]
        total.append([v + min(prev[max(0, x - 1) : x + 2]) for x, v in enumerate(row)])
    x = min(range(LAP), key=total[-1].__getitem__)
    path = [x]
    for row in reversed(total[:-1]):
        x = min(range(max(0, x - 1), min(LAP, x + 2)), key=row.__getitem__)
        path.append(x)
    return path[::-1]


def quilt(canvas, start, sheet, rng):
    """canvas の start より右を、sheet の塊を目立たない切れ目で重ねて埋める。"""
    x = start - LAP
    last = None
    while x < canvas.width:
        old = canvas.crop((x, 0, x + LAP, H)).load()
        scored = []
        for sx in range(sheet.width - BLOCK + 1):
            if last is not None and abs(sx - last) < 8:
                continue
            src = sheet.load()
            cost = [
                [sum((a - b) ** 2 for a, b in zip(old[i, y], src[sx + i, y])) for i in range(LAP)]
                for y in range(H)
            ]
            scored.append((sum(map(sum, cost)), sx, cost))
        scored.sort()
        _, last, cost = rng.choice(scored[:8])
        for y, cut in enumerate(seam(cost)):
            end = min(BLOCK, canvas.width - x)
            for i in range(cut, end):
                canvas.putpixel((x + i, y), sheet.getpixel((last + i, y)))
        x += BLOCK - LAP


def extend(edge, sheet, width, mirrored, rng):
    """edge (原画を右向きの端にした帯) の右へ、折り返し少しと塊の継ぎ足しで width 列を作る。"""
    canvas = Image.new("RGB", (edge.width + width, H))
    canvas.paste(edge, (0, 0))
    lip = edge.crop((edge.width - mirrored, 0, edge.width, H)).transpose(Image.FLIP_LEFT_RIGHT)
    canvas.paste(lip, (edge.width, 0))
    quilt(canvas, edge.width + mirrored, sheet, rng)
    return canvas.crop((edge.width, 0, canvas.width, H))


def wide_background():
    wire = (132, 140, 140)
    rng = random.Random(287)
    clean = without_wire()
    sheet = clean_sheet(clean)
    flipped = bg.transpose(Image.FLIP_LEFT_RIGHT)
    out = Image.new("RGB", (WIDE, H))
    left = extend(flipped.crop((W - 40, 0, W, H)), sheet, OFFSET, 14, rng)
    out.paste(left.transpose(Image.FLIP_LEFT_RIGHT), (0, 0))
    out.paste(bg, (OFFSET, 0))
    # 電線は折り返さないよう、消した帯から折り返して継ぎ足してから描き直す。
    edge = bg.crop((W - 40, 0, W, H))
    edge.paste(clean.crop((W - 24, 0, W, 150)), (16, 0))
    out.paste(extend(edge, sheet, WIDE - OFFSET - W, 24, rng), (OFFSET + W, 0))
    top = next((y for y in range(30, 80) if bg.getpixel((W - 1, y)) == wire), 52)
    for i in range(1, 200):
        y = round(top - i * 0.45)
        if y < 0:
            break
        out.putpixel((OFFSET + W - 1 + i, y), wire)
    return out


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
wide_background().save(OUT / "title-bg.png", optimize=True)
logo.save(OUT / "title-logo.png", optimize=True)
glow_sheet().save(OUT / "title-glow.png", optimize=True)
flake_sheet().save(OUT / "title-flakes.png", optimize=True)
