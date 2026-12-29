import { computeStage } from './stage.mjs';
import { createSnow, createWeather, readChips } from './snow.mjs';

const FRAME_MS = 1000 / 30;
const GLOW_STEP_MS = 450; // 8 コマで一往復 3.6 秒
const GLOW_STEPS = 8;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function loadChips(src) {
  const image = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  return readChips(context.getImageData(0, 0, image.width, image.height).data, image.width);
}

export async function startTitleScene(root) {
  const world = root.querySelector('.stage-world');
  const snowCanvas = root.querySelector('.stage-snow');
  const glowCanvas = root.querySelector('.stage-glow');
  const title = root.querySelector('.landing-title');
  const cover = document.querySelector('.landing-cover');
  const enter = document.querySelector('.landing-enter');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sideButton = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
  const snowContext = snowCanvas.getContext('2d');
  const glowContext = glowCanvas.getContext('2d');

  let stage;
  let chips = [];
  let glow;
  let snow;
  let image;
  let pixels;
  let weather = createWeather();
  let elapsed = 0;
  let last = 0;
  let frame = 0;
  let coverVisible = true;

  function scrollTitle() {
    if (!stage) return;
    title.style.transform = `translateY(calc(${-Math.round(window.scrollY / stage.dot)} * var(--dot)))`;
  }

  function paintGlow() {
    glowContext.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    if (!glow || reducedMotion.matches) return;
    const step = Math.floor(elapsed / GLOW_STEP_MS) % GLOW_STEPS;
    glowContext.drawImage(glow, step * glowCanvas.width, 0, glowCanvas.width, glowCanvas.height, 0, 0, glowCanvas.width, glowCanvas.height);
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
    const reserve = sideButton.matches ? 0 : cover.offsetHeight - enter.offsetTop + 4;
    const next = computeStage({
      width: root.clientWidth,
      height: root.clientHeight,
      viewHeight: cover.offsetHeight,
      dpr: window.devicePixelRatio || 1,
      reserve,
    });
    const resized = !stage || next.cols !== stage.cols || next.rows !== stage.rows;
    stage = next;
    world.style.setProperty('--dot', `${stage.dot}px`);
    world.style.setProperty('--x', stage.x);
    world.style.setProperty('--y', stage.y);
    world.style.setProperty('--cols', stage.cols);
    world.style.setProperty('--rows', stage.rows);
    if (resized) resetSnow();
    scrollTitle();
  }

  function tick(now) {
    frame = window.requestAnimationFrame(tick);
    const delta = now - last;
    if (delta < FRAME_MS - 2) return;
    last = now;
    const dt = Math.min(delta, 100);
    elapsed += dt;
    snow.step(dt / 1000, weather(elapsed / 1000));
    paintSnow();
    paintGlow();
  }

  function update() {
    const run = !reducedMotion.matches && !document.hidden && coverVisible;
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
  reducedMotion.addEventListener('change', () => {
    weather = createWeather();
    elapsed = 0;
    resetSnow();
    paintGlow();
    update();
  });
  new IntersectionObserver(entries => {
    coverVisible = entries.at(-1).isIntersecting;
    update();
  }).observe(cover);

  [chips, glow] = await Promise.all([loadChips(root.dataset.flakes), loadImage(root.dataset.glow)]);
  resetSnow();
  update();
}
