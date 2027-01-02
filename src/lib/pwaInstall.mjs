// PWA インストール促しバナーの判定・記憶ロジック。DOM には触れず、テストからも使う。
// 方式は せおはやみ（theo-hayami の pwa-install）と同じ:
// `beforeinstallprompt` を捕まえて独自バナーで促し、却下（閉じる、または prompt 後の
// userChoice が "dismissed"）は恒久的に記憶して再表示しない。期限は持たせない。

export const installDismissedKey = 'dessama-install-dismissed';

/** バナーを却下済みか。storage 無し・未記録は false（＝却下していない扱い）。 */
export function readInstallDismissed(storage) {
  try { return storage?.getItem(installDismissedKey) === '1'; }
  catch { return false; }
}

/** 却下を恒久的に記憶する。保存できなくてもバナーを閉じる動作は続ける。 */
export function writeInstallDismissed(storage) {
  try { storage?.setItem(installDismissedKey, '1'); }
  catch { /* 保存できなくても例外にはしない */ }
}

/**
 * バナーを表示すべきかどうかを判定する純粋関数。
 * - canInstall: `beforeinstallprompt` を捕まえ、まだ消費していないか
 * - standalone: 既にインストール済みか（判定は waveSound.mjs の isStandalone）
 * - dismissed: 過去に却下済みか（readInstallDismissed の結果）
 */
export function shouldShowInstallPrompt(canInstall, standalone, dismissed) {
  return canInstall && !standalone && !dismissed;
}
