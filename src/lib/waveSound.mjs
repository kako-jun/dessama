// 波の音の自動再生まわりの判定。DOM には触れず、テストからも使う。

export const waveMutedKey = 'dessama-wave-muted';

/** PWA として起動しているか（Android/デスクトップの standalone、iOS のホーム画面起動）。 */
export function isStandalone(win) {
  try {
    if (typeof win.matchMedia === 'function'
      && win.matchMedia('(display-mode: standalone)').matches) return true;
  } catch { /* matchMedia が無い環境では iOS 判定だけに頼る */ }
  return win.navigator?.standalone === true;
}

/** ユーザーが波の音を止めた意思を覚えているか。 */
export function readWaveMuted(storage) {
  try { return storage?.getItem(waveMutedKey) === '1'; }
  catch { return false; }
}

/** 止めた意思を記録する。再生した時は記録を消す。 */
export function writeWaveMuted(storage, muted) {
  try {
    if (muted) storage?.setItem(waveMutedKey, '1');
    else storage?.removeItem(waveMutedKey);
  } catch { /* 保存できなくても再生・停止そのものは続ける */ }
}

/** 自動再生を試みてよいか: standalone 起動で、かつ止めた意思が無い時だけ。 */
export function shouldAutoplayWave(win, storage) {
  return isStandalone(win) && !readWaveMuted(storage);
}
