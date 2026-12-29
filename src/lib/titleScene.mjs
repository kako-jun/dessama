import { GRID, LOGO, computeStage } from './stage.mjs';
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
  const frameBox = root.querySelector('.stage-frame');
  const world = root.querySelector('.stage-world');
  const snowCanvas = root.querySelector('.stage-snow');
  const glowCanvas = root.querySelector('.stage-glow');
  const title = root.querySelector('.landing-title');
  const cover = document.querySelector('.landing-cover');
  const enter = document.querySelector('.landing-enter');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
  let glowStep = -1;

  function scrollTitle() {
    if (!stage) return;
    title.style.transform = `translateY(calc(${-Math.round(window.scrollY / stage.dot)} * var(--dot)))`;
  }

  // 灯と反射は段が変わった時だけ描き直す。
  function paintGlow() {
    const step = glow && !reducedMotion.matches ? Math.floor(elapsed / GLOW_STEP_MS) % GLOW_STEPS : -1;
    if (step === glowStep) return;
    glowStep = step;
    glowContext.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    if (step < 0) return;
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

  // 読み込めない素材があっても、残りだけで動かす。
  const [loadedChips, loadedGlow] = await Promise.allSettled([loadChips(root.dataset.flakes), loadImage(root.dataset.glow)]);
  chips = loadedChips.value ?? [];
  glow = loadedGlow.value;
  resetSnow();
  update();
}
