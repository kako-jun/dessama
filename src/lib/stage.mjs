// トップ画面の論理格子 (256x455 ドット) を画面へ置く位置と倍率を決める。

export const GRID = { width: 256, height: 455 };
// 題字 (x84-214, y52-378) と灯 (x72-100, y84-113) を必ず画面に残す範囲。
export const KEEP = { left: 72, right: 216, top: 44, bottom: 384 };

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * width/height は背景を敷く領域、viewHeight は最初に見える高さ、reserve は下の入口ボタンの分。
 * dot は 1 ドットの CSS px、x/y は画面左上に来る論理座標、cols/rows は見えるドット数。
 */
export function computeStage({ width, height, viewHeight = height, dpr = 1, reserve = 0 }) {
  // 9:16 の枠 (横長画面など) では、256x455 の格子全体をそのまま収める。
  if (width * GRID.height >= height * GRID.width - GRID.height) {
    return { dot: height / GRID.height, x: 0, y: 0, cols: GRID.width, rows: GRID.height };
  }
  const usable = Math.max(1, viewHeight - reserve);
  const cover = height / GRID.height;
  const fit = Math.min(width / (KEEP.right - KEEP.left), usable / (KEEP.bottom - KEEP.top));
  const snapped = Math.ceil(cover * dpr - 1e-6) / dpr;
  // 収まるなら端末の画素の整数倍にして、ドットの大きさを揃える。
  const dot = snapped <= fit ? snapped : fit;
  const cols = Math.ceil(width / dot - 1e-6);
  const rows = Math.ceil(height / dot - 1e-6);
  const center = (KEEP.left + KEEP.right) / 2;
  const x = clamp(Math.round(center - cols / 2), 0, GRID.width - cols);
  const spare = Math.max(0, GRID.height - rows);
  const low = Math.max(0, Math.ceil(KEEP.bottom - usable / dot));
  const y = Math.min(spare, clamp(Math.round(spare * 0.22), low, Math.max(low, KEEP.top)));
  return { dot, x, y, cols, rows };
}
