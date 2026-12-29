import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRID, KEEP, LOGO, computeStage } from '../src/lib/stage.mjs';
import { LAMP, LIGHT_LEVELS, SEA_ROWS, SEA_TOP, createSea, lightLevel } from '../src/lib/sea.mjs';
import { createSnow, createWeather, readChips, weatherCycle } from '../src/lib/snow.mjs';

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

// width/height は背景を敷く枠。横長画面では 9:16 の枠になる。
const portrait = [
  { width: 390, height: 844, dpr: 3, reserve: 92 },
  { width: 360, height: 800, dpr: 2, reserve: 92 },
];
const framed = [
  { width: 320, height: 568, dpr: 2, reserve: 92 },
  { width: 219.375, height: 390, dpr: 3, reserve: 92 },
  { width: 450, height: 800, dpr: 1, reserve: 92 },
];

test('どの枠でも題字と灯が残り、背景の外は見えない', () => {
  for (const screen of [...portrait, ...framed]) {
    const { dot, x, y, cols, rows } = computeStage(screen);
    const label = JSON.stringify(screen);
    assert.ok(Number.isInteger(x) && Number.isInteger(y), label);
    assert.ok(x <= KEEP.left && x + screen.width / dot >= KEEP.right - 1, label);
    assert.ok(y <= KEEP.top, label);
    assert.ok(x >= 0 && x + cols <= GRID.width && y + rows <= GRID.height, label);
  }
});

test('9:16 の枠では 256x455 の格子全体を出す', () => {
  for (const screen of framed) {
    const { x, y, cols, rows } = computeStage(screen);
    assert.deepEqual([x, y, cols, rows], [0, 0, GRID.width, GRID.height]);
  }
});

test('縦長の画面では 1 ドットが端末の画素の整数倍になり、題字が入口より上に残る', () => {
  for (const screen of portrait) {
    const { dot, y } = computeStage(screen);
    assert.ok(Math.abs(dot * screen.dpr - Math.round(dot * screen.dpr)) < 1e-9);
    assert.ok((KEEP.bottom - y) * dot <= screen.height - screen.reserve + 1);
  }
});

// 最初に見える高さ (svh) が背景の高さ (lvh) より低い端末。
const shortView = [
  { width: 375, height: 667, viewHeight: 553 },
  { width: 360, height: 640, viewHeight: 560 },
  { width: 414, height: 736, viewHeight: 622 },
  { width: 320, height: 480 },
  { width: 270, height: 480 },
  { width: 390, height: 750, viewHeight: 600 },
  { width: 390, height: 844, viewHeight: 663 },
];

test('入口の分を除いた高さに題字が収まり、枠は領域をはみ出さない', () => {
  for (const view of shortView) {
    const screen = { dpr: 2, reserve: 88, viewHeight: view.height, ...view };
    screen.width = Math.min(screen.width, (screen.height * GRID.width) / GRID.height);
    const { dot, x, y, boxWidth, boxHeight } = computeStage(screen);
    const label = JSON.stringify(screen);
    assert.ok((KEEP.bottom - y) * dot <= screen.viewHeight - screen.reserve + 1, label);
    assert.ok(y <= KEEP.top, label);
    assert.ok((LOGO.left - x) * dot >= 0 && (LOGO.right - x) * dot <= boxWidth + 1, label);
    assert.ok(boxWidth <= screen.width && boxHeight <= screen.height, label);
  }
});

test('天気は静か→突風→凪→猛吹雪を繰り返し、周ごとに長さが変わる', () => {
  const random = seeded(3);
  const cycles = [weatherCycle(random), weatherCycle(random)];
  for (const keys of cycles) {
    const winds = keys.map(key => key.wind);
    const gust = winds.findIndex(wind => wind > 3);
    const lull = winds.findIndex((wind, i) => i > gust && wind <= 0.2);
    assert.ok(gust > 0 && lull > gust);
    assert.ok(winds.slice(lull).some(wind => wind >= 7));
    assert.ok(winds.at(-1) < 0.5);
  }
  assert.notEqual(cycles[0].at(-1).t, cycles[1].at(-1).t);

  const sample = createWeather(seeded(5));
  let previous = sample(0);
  for (let t = 1 / 30; t < 90; t += 1 / 30) {
    const now = sample(t);
    assert.ok(Math.abs(now.wind - previous.wind) < 1, `t=${t}`);
    previous = now;
  }
});

test('雪は半透明を使わず、吹雪で増える', () => {
  const chip = new Uint8ClampedArray(20 * 20 * 4);
  chip.set([248, 248, 248, 255], 0);
  const chips = readChips(chip, 20);
  assert.equal(chips[0].points.length, 1);

  const snow = createSnow({ cols: 195, rows: 422, chips, random: seeded(1) });
  const pixels = new Uint32Array(195 * 422);
  const count = weather => {
    snow.step(1 / 30, weather);
    snow.draw(pixels);
    assert.ok(pixels.every(pixel => pixel === 0 || pixel >>> 24 === 255));
    return pixels.filter(Boolean).length;
  };
  const calm = count({ wind: 0.3, density: 0.22 });
  const blizzard = count({ wind: 8, density: 1 });
  assert.ok(blizzard > calm * 3, `${calm} -> ${blizzard}`);
});

test('灯の明るさは細かい段で揺らぎ、同じ往復を繰り返さない', () => {
  const levels = Array.from({ length: 12 * 30 }, (_, i) => lightLevel(i / 12));
  assert.ok(levels.every(level => level >= 0 && level < LIGHT_LEVELS));
  assert.ok(new Set(levels).size >= 16);
  assert.ok(levels.every((level, i) => !i || Math.abs(level - levels[i - 1]) <= 6));
  assert.notDeepEqual(levels.slice(0, 44), levels.slice(44, 88));
});

test('海は揺れても、止める画素と色の種類は保つ', () => {
  const water = 0xff292921 >>> 0;
  const rock = 0xff8c8c84 >>> 0;
  const pixels = Uint32Array.from({ length: 256 * 455 }, (_, i) => (i % 3 ? water : rock));
  const mask = new Uint8ClampedArray(256 * 455 * 4);
  const still = 300 * 256 + 3;
  mask[still * 4] = 255;
  const sea = createSea(pixels, mask);
  const draw = t => {
    const out = new Uint32Array(256 * SEA_ROWS);
    sea.draw(out, t, 0);
    assert.equal(out[still - SEA_TOP * 256], pixels[still]);
    assert.ok(out.every(color => color === water || color === rock));
    return out;
  };
  assert.notDeepEqual(draw(0), draw(1));

  const lamp = new Uint32Array(LAMP.width * LAMP.height);
  sea.drawLamp(lamp, LIGHT_LEVELS - 1);
  assert.ok(lamp.every(color => color === 0 || color >>> 24 === 255));
});
