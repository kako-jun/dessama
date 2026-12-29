// ドット絵の雪。静か→突風→凪→猛吹雪→静か を、毎周ゆらぎを付けて繰り返す。

const BASE_AREA = 256 * 455;

const rgb = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

const SHAPES = [
  [[0, 0]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [1, 3], [2, 3]],
];

// 奥から手前。数, 形, 落下, 横流れ, 色
const LAYERS = [
  [900, 0, 0.45, 0.5, rgb(120, 132, 140)],
  [420, 0, 0.8, 0.8, rgb(180, 190, 196)],
  [230, 1, 1.4, 1.2, rgb(222, 230, 232)],
  [90, 2, 2.3, 1.8, rgb(248, 248, 248)],
  [26, 3, 3.6, 2.6, rgb(248, 248, 248)],
];
const BIG_COUNT = 56;

/** 一周ぶんの [経過秒, 風, 密度] の節目。長さと強さは毎回変わる。 */
export function weatherCycle(random) {
  const between = (low, high) => low + random() * (high - low);
  const keys = [];
  let t = 0;
  const to = (seconds, wind, density) => {
    t += seconds;
    keys.push({ t, wind, density });
  };
  const calm = between(0.25, 0.45);
  to(between(3.5, 7), calm, between(0.22, 0.28));
  const gust = between(3.2, 4.4);
  to(between(0.5, 1), gust, 0.6);
  to(between(1.4, 2.6), gust * 0.8, 0.5);
  to(between(0.6, 1.1), 0.2, 0.25);
  to(between(1.8, 3.5), between(0.15, 0.35), between(0.25, 0.32));
  to(between(0.8, 1.5), 3, 0.7);
  to(between(0.8, 1.4), between(6.5, 7.5), 1);
  to(between(3, 6), between(7, 8.5), 1);
  to(between(0.8, 1.4), 5, 0.75);
  to(between(1.2, 2), 0.5, 0.25);
  to(between(2, 4), 0.3, 0.22);
  return keys;
}

export function createWeather(random = Math.random) {
  let from = { t: 0, wind: 0.3, density: 0.22 };
  let queue = [];
  return function sample(time) {
    while (!queue.length || time >= queue[0].t) {
      if (queue.length) from = queue.shift();
      if (!queue.length) queue = weatherCycle(random).map(key => ({ ...key, t: key.t + from.t }));
    }
    const next = queue[0];
    const k = Math.max(0, Math.min(1, (time - from.t) / (next.t - from.t)));
    return {
      wind: from.wind + (next.wind - from.wind) * k,
      density: from.density + (next.density - from.density) * k,
    };
  };
}

const wrap = (value, size) => ((value % size) + size) % size;

/** 20x20 の升が横に並ぶ雪片画像の画素 (RGBA) を、描く点の一覧にする。 */
export function readChips(data, width, cell = 20) {
  const chips = [];
  for (let i = 0; i < width / cell; i += 1) {
    const points = [];
    let size = 0;
    for (let y = 0; y < cell; y += 1) {
      for (let x = 0; x < cell; x += 1) {
        const o = (y * width + i * cell + x) * 4;
        if (data[o + 3] < 128) continue;
        points.push([x, y, rgb(data[o], data[o + 1], data[o + 2])]);
        size = Math.max(size, x + 1);
      }
    }
    chips.push({ points, size });
  }
  return chips;
}

export function createSnow({ cols, rows, chips = [], random = Math.random }) {
  const share = Math.min(2.5, (cols * rows) / BASE_AREA);
  const make = (count, width, height) => Array.from({ length: Math.round(count * share) }, () => ({
    x: random() * width,
    y: random() * height,
    j: 0.6 + random() * 0.8,
    phase: random() * 6.28,
    rank: random(),
  }));
  const layers = LAYERS.map(([count]) => make(count, cols, rows));
  const big = make(BIG_COUNT, cols + 40, rows + 40);
  let time = 0;
  let wind = 0.3;
  let density = 0.22;

  return {
    /** dt 秒だけ進める。速さは 30fps の 1 コマあたりで書いてある。 */
    step(dt, weather) {
      time += dt;
      const f = dt * 30;
      wind = weather.wind * (1 + 0.25 * Math.sin(time * 7.3) * Math.sin(time * 2.9));
      density = weather.density;
      layers.forEach((layer, i) => {
        const [, , fall, drift] = LAYERS[i];
        for (const p of layer) {
          p.x = wrap(p.x - (drift * wind * p.j + 0.35 * Math.sin(time * 2.1 + p.phase)) * f, cols);
          p.y = wrap(p.y + (fall * p.j * (1 + 0.22 * wind) + 0.25 * Math.sin(time * 3.3 + p.phase * 2)) * f, rows);
        }
      });
      for (const p of big) {
        p.x = wrap(p.x - (3.4 * wind + 0.4 * Math.sin(time * 1.7 + p.phase)) * p.j * f, cols + 40);
        p.y = wrap(p.y + ((3.2 + 1.1 * wind) * p.j + 0.6 * Math.sin(time * 2.6 + p.phase * 2)) * f, rows + 40);
      }
    },
    /** cols x rows の 32bit 画素へ描く。何も無い画素は透明。 */
    draw(pixels) {
      pixels.fill(0);
      layers.forEach((layer, i) => {
        const [, shape, , , color] = LAYERS[i];
        const streak = wind >= 3 && i > 1 ? 2 : 1;
        for (const p of layer) {
          if (p.rank >= density) continue;
          const qx = Math.floor(p.x);
          const qy = Math.floor(p.y);
          for (let k = 0; k < streak; k += 1) {
            for (const [dx, dy] of SHAPES[shape]) {
              pixels[wrap(qy + dy - k, rows) * cols + wrap(qx + dx + 2 * k, cols)] = color;
            }
          }
        }
      });
      if (!chips.length) return;
      const limit = 0.12 + 0.88 * Math.max(0, Math.min(1, (density - 0.25) / 0.75));
      big.forEach((p, n) => {
        if (p.rank >= limit) return;
        const chip = chips[n % chips.length];
        const flip = Math.sin(time * (3 + (n % 4)) + p.phase) > 0;
        const left = Math.floor(p.x) - 20;
        const top = Math.floor(p.y) - 20;
        for (const [dx, dy, color] of chip.points) {
          const x = left + (flip ? chip.size - 1 - dx : dx);
          const y = top + dy;
          if (x >= 0 && x < cols && y >= 0 && y < rows) pixels[y * cols + x] = color;
        }
      });
    },
  };
}
