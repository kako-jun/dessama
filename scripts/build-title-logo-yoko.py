# /// script
# dependencies = ["pillow", "numpy", "scipy"]
# ///
"""縦書きの題字から横書き版を作る。

使い方: uv run scripts/build-title-logo-yoko.py
入力は assets/images/landing/title-logo.png、出力は title-logo-yoko.png。
字のドットは拡大縮小せず、1字ずつ切り出して横に並べる。重なっていた白縁と影は同じ太さで埋め直す。
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

OUT = Path(__file__).resolve().parent.parent / "assets/images/landing"
WHITE = (255, 255, 255, 255)
BLACK = (0, 0, 0, 255)
# 元の題字での本体 (マゼンタと薄桃) の中心が、上から何ドット目より上かで字を分ける。
CUTS = [("で", 116), ("っ", 140), ("さ", 192), ("ま", 244), ("の", 283), ("夜", 455)]
GAP = 1  # 字と字の間 (影を含む外形どうし)

src = np.array(Image.open(OUT / "title-logo.png").convert("RGBA"))
opaque = src[:, :, 3] > 0
body = opaque & (src[:, :, 0] > 200) & (src[:, :, 1] < 200)

# 本体のひとかたまりごとに、どの字かを決める。
labels, count = ndimage.label(body, structure=np.ones((3, 3)))
owner = np.zeros(body.shape, dtype=int)
for n in range(1, count + 1):
    part = labels == n
    ys = np.nonzero(part)[0]
    cy = (ys.min() + ys.max()) / 2
    owner[part] = next(i for i, (_, cut) in enumerate(CUTS, 1) if cy < cut)

# 白縁・影・かすれの画素は、いちばん近い本体の字に属する。
_, (iy, ix) = ndimage.distance_transform_edt(~body, return_indices=True)
nearest = owner[iy, ix]

glyphs = {}
for i, (char, _) in enumerate(CUTS, 1):
    mine = owner == i
    edge = ndimage.binary_dilation(mine, np.ones((5, 5)))  # 白縁
    shadow = np.roll(edge, (2, 2), axis=(0, 1))  # 右下の影
    reach = ndimage.binary_dilation(edge | shadow, np.ones((3, 3)))
    keep = opaque & (nearest == i) & reach
    glyph = np.zeros_like(src)
    glyph[shadow & ~edge] = BLACK
    glyph[edge] = WHITE
    glyph[keep] = src[keep]
    ys, xs = np.nonzero(glyph[:, :, 3])
    glyphs[char] = Image.fromarray(glyph[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])

# 縦の位置: ひらがなは中心を揃え、小さい「っ」は下を「さ」に揃える。
# 「夜」は大きいので、滴を含めて上下に等しくはみ出させる。
height = glyphs["夜"].height
mid = height / 2
top = {c: round(mid - g.height / 2) for c, g in glyphs.items()}
top["っ"] = top["さ"] + glyphs["さ"].height - glyphs["っ"].height

width = sum(g.width for g in glyphs.values()) + GAP * (len(glyphs) - 1)
line = Image.new("RGBA", (width, height))
x = 0
for char, _ in CUTS:
    line.alpha_composite(glyphs[char], (x, top[char]))
    x += glyphs[char].width + GAP
line.save(OUT / "title-logo-yoko.png", optimize=True)
print(line.size)
