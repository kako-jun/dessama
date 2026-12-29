// 海の揺れと、灯・反射の明るさ。原画の画素を整数ドットだけずらし、色は差し替えで変える。

const W = 256;
const H = 455;
export const SEA_TOP = 155;
export const SEA_ROWS = H - SEA_TOP;
export const LAMP = { x: 66, y: 80, width: 41, height: 36 };
export const SEA_FPS = 12;
export const LIGHT_LEVELS = 24;

const rgb = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

// 反射と灯に使う色。暗い順。先頭は水の色。
const RAMP = [[33, 41, 41], [66, 82, 66], [82, 99, 90], [107, 123, 107], [148, 165, 156], [206, 239, 181]];
const SKY = [[41, 49, 58], [49, 58, 66]];
const key = color => rgb(...color);
const RAMP_INDEX = new Map(RAMP.map((color, i) => [key(color), i]));

/** 段階的な色の並びの途中を取る (0..5)。 */
function rampColor(position) {
  const p = Math.max(0, Math.min(RAMP.length - 1, position));
  const i = Math.min(RAMP.length - 2, Math.floor(p));
  return rgb(...RAMP[i].map((v, c) => Math.round(v + (RAMP[i + 1][c] - v) * (p - i))));
}

/**
 * 灯の明るさの段 (0..LIGHT_LEVELS-1)。周期の違う揺れを重ね、同じ往復に見えないようにする。
 */
export function lightLevel(t) {
  const wave = (period, phase) => Math.sin((t / period) * Math.PI * 2 + phase);
  const value = 0.6 + 0.22 * wave(3.7, 0) + 0.12 * wave(1.45, 1.3) + 0.06 * wave(0.83, 2.1);
  return Math.round(Math.max(0, Math.min(1, value)) * (LIGHT_LEVELS - 1));
}

// 角度は一周を TABLE とする整数で持ち、毎コマの計算を足し算と表引きだけにする。
const TABLE = 1024;
const WRAP = TABLE - 1;
const TURN = TABLE / (Math.PI * 2);
const units = angle => Math.round(angle * TURN) | 0;

/**
 * pixels は原画 256x455 の 32bit 画素、mask は同じ大きさの RGBA (赤=動かさない, 緑=反射の光)。
 */
export function createSea(pixels, mask) {
  const luma = c => 0.3 * (c & 255) + 0.6 * ((c >> 8) & 255) + 0.1 * ((c >> 16) & 255);
  const palette = Uint32Array.from([...new Set(pixels)].sort((a, b) => luma(a) - luma(b)));
  const order = new Map(Array.from(palette, (color, i) => [color, i]));
  const index = Uint8Array.from(pixels, color => order.get(color));
  const still = Uint8Array.from({ length: W * H }, (_, i) => mask[i * 4] > 127);
  const lit = Uint8Array.from({ length: W * H }, (_, i) => mask[i * 4 + 1] > 127);

  // 明るさの段ごとの、反射の画素の色。
  const light = Array.from({ length: LIGHT_LEVELS }, (_, level) => {
    const shift = (level / (LIGHT_LEVELS - 1)) * 4 - 3;
    return palette.map(color => (RAMP_INDEX.get(color) > 0
      ? rampColor(Math.max(0.4, RAMP_INDEX.get(color) + shift))
      : color));
  });

  // 時間で変わらない項は先に表にする。手前ほど揺れ幅が大きく、波の間隔が広い。
  const sines = Array.from({ length: TABLE }, (_, i) => Math.sin(i / TURN));
  const across = new Int32Array(SEA_ROWS);
  const shiftX = new Int8Array(SEA_ROWS * TABLE);
  const shiftY = new Int8Array(SEA_ROWS * TABLE);
  const down = new Int32Array(SEA_ROWS * W);
  const crest = new Int32Array(SEA_ROWS * W);
  for (let row = 0; row < SEA_ROWS; row += 1) {
    const y = SEA_TOP + row;
    const z = Math.min(1, (y - 154) / 300);
    const phase = 190 * Math.log1p((y - 154) / 22);
    across[row] = units(y / (4 + 12 * z));
    for (let i = 0; i < TABLE; i += 1) {
      shiftX[row * TABLE + i] = Math.round((0.8 + 3.6 * z) * sines[i]);
      shiftY[row * TABLE + i] = Math.round((0.6 + 2.6 * z) * sines[i]);
    }
    for (let x = 0; x < W; x += 1) {
      down[row * W + x] = units(phase / 9 + x / (26 + 40 * z));
      crest[row * W + x] = units(phase / 6 + 0.8 * Math.sin(x / 19 - y / 29));
    }
  }
  // 波頭の段差: 表の値が 0.88 を超えたら明るく、下回ったら暗くする。
  const step = Int8Array.from(sines, v => (v > 0.88 ? 2 : v < -0.88 ? -1 : 0));
  const wobble = new Int32Array(W);
  const swell = new Int32Array(W);
  // 波頭の段差はここまで。これより上は反射の明るい緑なので、段差では上げない。
  const ceiling = palette.findLastIndex(color => luma(color) < luma(rgb(...RAMP[4])));

  return {
    /** 時刻 t の海 (256 x SEA_ROWS) の left 以上 right 未満の列を out へ描く。level は灯の明るさの段。 */
    draw(out, t, level, left = 0, right = W) {
      const colors = light[level];
      for (let x = left; x < right; x += 1) {
        wobble[x] = units(0.6 * Math.sin(x / 41 + t * 0.7));
        swell[x] = units(1.6 * Math.sin(x / 47 + t * 0.4));
      }
      const rise = units(t * 1.5);
      const drift = units(t * 1.7);
      const sway = units(t * 2);
      for (let row = 0; row < SEA_ROWS; row += 1) {
        const y = SEA_TOP + row;
        const table = row * TABLE;
        const base = across[row] - sway;
        const first = row * W;
        const line = y * W;
        for (let x = left; x < right; x += 1) {
          const at = first + x;
          const here = line + x;
          if (still[here]) {
            out[at] = pixels[here];
            continue;
          }
          let sx = (x + shiftX[table + ((base + wobble[x]) & WRAP)]) & 255;
          let sy = y + shiftY[table + ((down[at] - rise) & WRAP)];
          if (sy < SEA_TOP) sy = SEA_TOP;
          else if (sy > H - 1) sy = H - 1;
          if (still[sy * W + sx]) sy = y;
          if (still[sy * W + sx]) sx = x;
          const from = sy * W + sx;
          const own = index[from];
          let k = own + step[(crest[at] - drift + swell[x]) & WRAP];
          if (k < 0) k = 0;
          else if (k > own && k > ceiling) k = own > ceiling ? own : ceiling;
          out[at] = lit[from] ? colors[k] : palette[k];
        }
      }
    },
    /** 灯の球とにじみ (LAMP の範囲) を out へ描く。変えない画素は透明。 */
    drawLamp(out, level) {
      const value = level / (LIGHT_LEVELS - 1);
      const step = Math.min(3, Math.floor(value * 4));
      const scales = [0.68, 0.8, 0.9, 1, 1.22];
      const scale = scales[step] + (scales[step + 1] - scales[step]) * (value * 4 - step);
      const colors = [
        rampColor(3 + value * 3),
        rampColor(2 + value * 1.4),
        rampColor(1.4 + value * 0.8),
        rampColor(0.6 + value * 0.6),
      ];
      const radii = [5.6, 7.4, 9.4, 13.6].map(r => r * scale);
      const sky = key(SKY[1]);
      const skies = new Set(SKY.map(key));
      out.fill(0);
      for (let j = 0; j < LAMP.height; j += 1) {
        for (let i = 0; i < LAMP.width; i += 1) {
          const x = LAMP.x + i;
          const y = LAMP.y + j;
          const original = pixels[y * W + x];
          const d = Math.hypot(x - 85.6, y - 99);
          const pole = y >= 104 && Math.abs(x - 86) <= 3;
          const wire = y >= 103 && x >= 93;
          const glowing = RAMP_INDEX.get(original) > 0;
          if (pole || wire || d > 18 || !(glowing || skies.has(original))) continue;
          const ring = radii.findIndex(r => d <= r);
          const color = ring >= 0 ? colors[ring] : glowing ? sky : original;
          if (color !== original) out[j * LAMP.width + i] = color;
        }
      }
    },
  };
}
