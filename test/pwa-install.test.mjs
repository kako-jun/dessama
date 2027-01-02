import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  installDismissedKey,
  readInstallDismissed,
  shouldShowInstallPrompt,
  writeInstallDismissed,
} from '../src/lib/pwaInstall.mjs';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function fakeStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}

test('バナーはインストール可能・未インストール・未却下の時だけ出す', () => {
  assert.equal(shouldShowInstallPrompt(true, false, false), true);
  assert.equal(shouldShowInstallPrompt(false, false, false), false, 'beforeinstallprompt 前は出さない');
  assert.equal(shouldShowInstallPrompt(true, true, false), false, 'インストール済みでは出さない');
  assert.equal(shouldShowInstallPrompt(true, false, true), false, '却下済みでは出さない');
});

test('却下の記憶は恒久で、読み書きできる', () => {
  const storage = fakeStorage();
  assert.equal(readInstallDismissed(storage), false);
  writeInstallDismissed(storage);
  assert.equal(readInstallDismissed(storage), true);
  assert.equal(storage.getItem(installDismissedKey), '1');
});

test('却下の読み書きは壊れた storage でも例外を出さない', () => {
  const broken = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); },
    removeItem() { throw new Error('denied'); },
  };
  assert.equal(readInstallDismissed(broken), false);
  writeInstallDismissed(broken);
  assert.equal(readInstallDismissed(undefined), false);
  writeInstallDismissed(undefined);
  assert.ok(installDismissedKey.length > 0);
});

test('トップにバナーが入り、文面と操作が せおはやみ と同じ', () => {
  const index = read('src/pages/index.astro');
  assert.match(index, /import PwaInstallBanner from '\.\.\/components\/PwaInstallBanner\.astro'/);
  assert.match(index, /<PwaInstallBanner \/>/);

  const banner = read('src/components/PwaInstallBanner.astro');
  assert.match(banner, /ホーム画面に追加すると、次からすぐ開けます。/);
  assert.match(banner, />追加する</);
  assert.match(banner, /aria-label="閉じる">×</);
  assert.match(banner, /data-pwa-install-banner[^>]*hidden/);
  assert.match(banner, /addEventListener\('beforeinstallprompt'/);
  assert.match(banner, /preventDefault\(\)/);
  assert.match(banner, /addEventListener\('appinstalled'/);
  assert.match(banner, /userChoice/);
  assert.match(banner, /outcome === 'dismissed'/);
});

test('バナーのスタイルは上部固定で、hidden では消え、パネルだけ操作を受ける', () => {
  const css = read('src/styles/landing.css');
  const block = css.slice(css.indexOf('.pwa-install-banner {'), css.indexOf('.landing-story {'));
  assert.match(block, /position: fixed/);
  assert.match(block, /pointer-events: none/);
  assert.match(block, /\.pwa-install-banner\[hidden\] \{\s*display: none/);
  assert.match(block, /\.pwa-install-banner-panel \{[^}]*pointer-events: auto/);
});

test('SW のキャッシュ版が上がっている（トップの precache 内容が変わるため）', () => {
  const sw = read('public/sw.js');
  assert.match(sw, /const CACHE = 'dessama-v2'/);
});
