import { GRID, LOGO, computeStage } from './stage.mjs';
import { LAMP, SEA_FPS, SEA_ROWS, createSea, lightLevel } from './sea.mjs';
import { createSnow, createWeather, readChips } from './snow.mjs';

const FRAME_MS = 1000 / 30;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function loadPixels(src) {
  const image = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}

export async function startTitleScene(root) {
  const frameBox = root.querySelector('.stage-frame');
  const world = root.querySelector('.stage-world');
  const snowCanvas = root.querySelector('.stage-snow');
  const seaCanvas = root.querySelector('.stage-sea');
  const lampCanvas = root.querySelector('.stage-lamp');
  const background = root.querySelector('.stage-bg');
  const title = root.querySelector('.landing-title');
  const cover = document.querySelector('.landing-cover');
  const enter = document.querySelector('.landing-enter');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const snowContext = snowCanvas.getContext('2d');
  const seaContext = seaCanvas.getContext('2d');
  const lampContext = lampCanvas.getContext('2d');
  const seaImage = seaContext.createImageData(256, SEA_ROWS);
  const seaPixels = new Uint32Array(seaImage.data.buffer);
  const lampImage = lampContext.createImageData(LAMP.width, LAMP.height);
  const lampPixels = new Uint32Array(lampImage.data.buffer);

  let stage;
  let chips = [];
  let sea;
  let snow;
  let image;
  let pixels;
  let weather = createWeather();
  let elapsed = 0;
  let last = 0;
  let frame = 0;
  let coverVisible = true;
  let reduced = reducedMotion.matches;
  let seaStep = -1;
  let lampLevel = -1;

  function scrollTitle() {
    if (!stage) return;
    title.style.transform = `translateY(calc(${-Math.round(window.scrollY / stage.dot)} * var(--dot)))`;
  }

  // 海は 12 コマ/秒、灯は明るさの段が変わった時だけ描き直す。動きを止める時は原画を見せる。
  function paintSea() {
    const step = sea && !reduced ? Math.floor((elapsed / 1000) * SEA_FPS) : -1;
    if (step === seaStep) return;
    seaStep = step;
    if (step < 0) {
      lampLevel = -1;
      seaContext.clearRect(0, 0, 256, SEA_ROWS);
      lampContext.clearRect(0, 0, LAMP.width, LAMP.height);
      return;
    }
    const t = step / SEA_FPS;
    const level = lightLevel(t);
    // 画面に見える列だけ計算して送る。
    sea.draw(seaPixels, t, level, stage.x, stage.x + stage.cols);
    seaContext.putImageData(seaImage, 0, 0, stage.x, 0, stage.cols, SEA_ROWS);
    if (level === lampLevel) return;
    lampLevel = level;
    sea.drawLamp(lampPixels, level);
    lampContext.putImageData(lampImage, 0, 0);
  }

  function paintSnow() {
    snow.draw(pixels);
    snowContext.putImageData(image, 0, 0);
  }

  function resetSnow() {
    snowCanvas.width = stage.cols;
    snowCanvas.height = stage.rows;
    image = snowContext.createImageData(stage.cols, stage.rows);
    pixels = new Uint32Array(image.data.buffer);
    snow = createSnow({ cols: stage.cols, rows: stage.rows, chips });
    snow.step(0, { wind: 0.3, density: 0.22 });
    paintSnow();
  }

  function layout() {
    const height = root.clientHeight;
    const size = {
      width: Math.min(root.clientWidth, (height * GRID.width) / GRID.height),
      height,
      viewHeight: cover.offsetHeight,
      dpr: window.devicePixelRatio || 1,
    };
    let next = computeStage(size);
    // 入口が題字の横 (右の余白) にあれば場所を空けない。重なる時だけ、その分を除いて決め直す。
    const logoLeft = (root.clientWidth - next.boxWidth) / 2 + (LOGO.left - next.x) * next.dot;
    const logoRight = logoLeft + (LOGO.right - LOGO.left) * next.dot;
    if (enter.offsetLeft < logoRight && enter.offsetLeft + enter.offsetWidth > logoLeft) {
      next = computeStage({ ...size, reserve: cover.offsetHeight - enter.offsetTop + 4 });
    }
    const resized = !stage || next.cols !== stage.cols || next.rows !== stage.rows;
    stage = next;
    Object.assign(frameBox.style, {
      width: `${stage.boxWidth}px`,
      height: `${stage.boxHeight}px`,
      left: `${Math.round(((root.clientWidth - stage.boxWidth) / 2) * size.dpr) / size.dpr}px`,
      bottom: 'auto',
      transform: 'none',
    });
    world.style.setProperty('--dot', `${stage.dot}px`);
    world.style.setProperty('--left', `${-stage.x * stage.dot}px`);
    world.style.setProperty('--top', `${-stage.y * stage.dot}px`);
    world.style.setProperty('--x', stage.x);
    world.style.setProperty('--y', stage.y);
    world.style.setProperty('--cols', stage.cols);
    world.style.setProperty('--rows', stage.rows);
    if (resized) {
      resetSnow();
      seaStep = -1;
      paintSea();
    }
    scrollTitle();
  }

  function tick(now) {
    frame = window.requestAnimationFrame(tick);
    // tick 中に .matches が先に切り替わると change が届かないことがあるので、ここでも見る。
    if (syncMotion()) return;
    const delta = now - last;
    if (delta < FRAME_MS - 2) return;
    last = now;
    const dt = Math.min(delta, 100);
    elapsed += dt;
    snow.step(dt / 1000, weather(elapsed / 1000));
    paintSnow();
    paintSea();
  }

  function syncMotion() {
    if (reducedMotion.matches === reduced) return false;
    reduced = reducedMotion.matches;
    weather = createWeather();
    elapsed = 0;
    resetSnow();
    paintSea();
    update();
    return true;
  }

  function update() {
    const run = !reduced && !document.hidden && coverVisible;
    if (run && !frame) {
      last = performance.now();
      frame = window.requestAnimationFrame(tick);
    } else if (!run && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
    root.dataset.running = String(run);
  }

  layout();
  window.addEventListener('resize', layout, { passive: true });
  window.addEventListener('scroll', scrollTitle, { passive: true });
  window.addEventListener('pageshow', scrollTitle);
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener('change', syncMotion);
  new IntersectionObserver(entries => {
    coverVisible = entries.at(-1).isIntersecting;
    update();
  }).observe(cover);

  // 読み込めない素材があっても、残りだけで動かす。
  const [chipData, bgData, maskData] = (await Promise.allSettled(
    [root.dataset.flakes, background.src, root.dataset.mask].map(loadPixels),
  )).map(result => result.value);
  if (chipData) chips = readChips(chipData.data, chipData.width);
  if (bgData && maskData) sea = createSea(new Uint32Array(bgData.data.buffer), maskData.data);
  resetSnow();
  update();
}
