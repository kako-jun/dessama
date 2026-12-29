// トップ画面の論理格子 (256x455 ドット) を画面へ置く位置と倍率を決める。

export const GRID = { width: 256, height: 455 };
// 題字 (x84-214, y52-378) と灯 (x72-100, y84-113) を必ず画面に残す範囲。
// 題字が描かれている横の範囲。
export const LOGO = { left: 84, right: 214 };
export const KEEP = { left: 72, right: 216, top: 44, bottom: 384 };

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * width/height は背景を敷ける領域 (lvh)、viewHeight は最初に見える高さ (svh)、reserve は下の入口ボタンの分。
 * dot は 1 ドットの CSS px、x/y は枠の左上に来る論理座標、cols/rows は見えるドット数、
 * boxWidth/boxHeight は描画する枠の大きさ (領域より小さければ残りは黒の余白)。
 */
export function computeStage({ width, height, viewHeight = height, dpr = 1, reserve = 0 }) {
  const usable = Math.max(1, viewHeight - reserve);
  const cover = height / GRID.height;
  // 格子の上端から並べた時に、題字が入口より上に残る倍率の上限。
  const whole = usable / KEEP.bottom;
  const box = (dot, x, y, cols, rows) => ({
    dot, x, y, cols, rows,
    boxWidth: Math.min(width, cols * dot),
    boxHeight: Math.min(height, rows * dot),
  });
  // 9:16 の枠 (横長画面など) では、256x455 の格子全体を収める。
  if (width * GRID.height >= height * GRID.width - GRID.height) {
    return box(Math.min(cover, whole), 0, 0, GRID.width, GRID.height);
  }
  const fit = Math.min(width / (KEEP.right - KEEP.left), usable / (KEEP.bottom - KEEP.top));
  // 上の空を切る量で題字を入口より上へ逃がせるか。
  const spareRows = GRID.height - KEEP.bottom;
  const fits = dot => dot <= fit + 1e-9 && (dot <= whole + 1e-9 || dot * spareRows >= height - usable);
  const snapped = Math.ceil(cover * dpr - 1e-6) / dpr;
  // 収まるなら端末の画素の整数倍にして、ドットの大きさを揃える。
  const dot = fits(snapped) ? snapped : fits(fit) ? fit : Math.min(fit, whole);
  const cols = Math.min(GRID.width, Math.ceil(width / dot - 1e-6));
  const rows = Math.min(GRID.height, Math.ceil(height / dot - 1e-6));
  const center = (KEEP.left + KEEP.right) / 2;
  const x = clamp(Math.round(center - cols / 2), 0, GRID.width - cols);
  const spare = GRID.height - rows;
  const low = Math.max(0, Math.ceil(KEEP.bottom - usable / dot));
  const y = Math.min(spare, clamp(Math.round(spare * 0.22), low, Math.max(low, KEEP.top)));
  return box(dot, x, y, cols, rows);
}
