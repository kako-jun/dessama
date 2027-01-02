import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { isStandalone, readWaveMuted, shouldAutoplayWave, waveMutedKey, writeWaveMuted } from '../src/lib/waveSound.mjs';

const pub = name => new URL(`../public/${name}`, import.meta.url);

function fakeStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}

const browserWin = { matchMedia: () => ({ matches: false }), navigator: {} };
const standaloneWin = { matchMedia: q => ({ matches: q.includes('standalone') }), navigator: {} };
const iosStandaloneWin = { matchMedia: () => ({ matches: false }), navigator: { standalone: true } };

test('standalone 判定は display-mode と iOS の navigator.standalone を見る', () => {
  assert.equal(isStandalone(browserWin), false);
  assert.equal(isStandalone(standaloneWin), true);
  assert.equal(isStandalone(iosStandaloneWin), true);
});

test('自動再生は standalone かつ止めた意思が無い時だけ', () => {
  const storage = fakeStorage();
  assert.equal(shouldAutoplayWave(browserWin, storage), false);
  assert.equal(shouldAutoplayWave(standaloneWin, storage), true);
  writeWaveMuted(storage, true);
  assert.equal(readWaveMuted(storage), true);
  assert.equal(shouldAutoplayWave(standaloneWin, storage), false);
  writeWaveMuted(storage, false);
  assert.equal(readWaveMuted(storage), false);
  assert.equal(shouldAutoplayWave(standaloneWin, storage), true);
});

test('止めた意思の読み書きは壊れた storage でも例外を出さない', () => {
  const broken = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); },
    removeItem() { throw new Error('denied'); },
  };
  assert.equal(readWaveMuted(broken), false);
  writeWaveMuted(broken, true);
  writeWaveMuted(broken, false);
  assert.equal(readWaveMuted(undefined), false);
  assert.ok(waveMutedKey.length > 0);
});

function pngSize(name) {
  const file = readFileSync(pub(name));
  assert.equal(file.toString('latin1', 1, 4), 'PNG', name);
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
}

test('manifest が妥当で、参照するアイコンと実寸が一致する', () => {
  const manifest = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'でっさまの夜');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.theme_color, '#080c15');
  assert.equal(manifest.background_color, '#080c15');
  const byPurpose = purpose => manifest.icons.filter(icon => icon.purpose === purpose);
  assert.ok(byPurpose('any').length >= 2);
  assert.ok(byPurpose('maskable').length >= 1);
  const anySizes = byPurpose('any').map(icon => icon.sizes).sort();
  assert.deepEqual(anySizes, ['192x192', '512x512']);
  for (const icon of manifest.icons) {
    const path = icon.src.replace(/^\//, '');
    assert.ok(existsSync(pub(path)), icon.src);
    const [declared] = icon.sizes.split('x').map(Number);
    assert.deepEqual(pngSize(path), [declared, declared], icon.src);
  }
  assert.deepEqual(pngSize('icons/apple-touch-icon.png'), [180, 180]);
});

test('波の音のファイルと Service Worker が public にある', () => {
  assert.ok(statSync(pub('sounds/wave-loop.mp3')).size > 100_000);
  assert.ok(statSync(pub('sounds/wave-loop.ogg')).size > 100_000);
  const sw = readFileSync(pub('sw.js'), 'utf8');
  assert.match(sw, /dessama-v\d+/);
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.match(sw, /caches\.match/);
  for (const entry of ['/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png']) {
    assert.ok(sw.includes(entry), entry);
    assert.ok(existsSync(pub(entry.slice(1))), entry);
  }
});

/** sw.js をモック環境で読み、install/fetch ハンドラを実際に呼ぶ。 */
function loadServiceWorker(fetchImpl) {
  const store = new Map();
  const keyOf = req => (typeof req === 'string' ? new URL(req, 'https://example.jp').pathname : new URL(req.url).pathname);
  const cache = {
    add: async url => {
      const res = await fetchImpl({ url: new URL(url, 'https://example.jp').href, method: 'GET', mode: 'same-origin' });
      if (!res.ok) throw new Error(`add failed: ${url}`);
      store.set(keyOf(url), res);
    },
    put: async (req, res) => { store.set(keyOf(req), res); },
    match: async req => store.get(keyOf(req)),
  };
  const handlers = {};
  const sandbox = {
    URL,
    console,
    fetch: fetchImpl,
    location: { origin: 'https://example.jp' },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => { handlers[type] = fn; },
    caches: {
      open: async () => cache,
      keys: async () => ['dessama-v1'],
      delete: async () => true,
      match: async req => store.get(keyOf(req)),
    },
  };
  sandbox.self = sandbox;
  runInContext(readFileSync(pub('sw.js'), 'utf8'), createContext(sandbox));
  const callFetch = request => {
    let responded;
    handlers.fetch({
      request,
      respondWith: promise => { responded = promise; },
      waitUntil: promise => promise,
    });
    return responded;
  };
  return { handlers, store, callFetch };
}

const fakeResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  body,
  clone() { return fakeResponse(body, status); },
});

test('SW: 章ページの応答でトップのキャッシュを上書きしない', async () => {
  let online = true;
  const { handlers, store, callFetch } = loadServiceWorker(async req => {
    if (!online) throw new Error('offline');
    return fakeResponse(new URL(req.url).pathname === '/' ? 'TOP' : `PAGE:${req.url}`);
  });
  let installed;
  handlers.install({ waitUntil: p => { installed = p; } });
  await installed;
  assert.equal(store.get('/')?.body, 'TOP');

  const chapter = await callFetch({ url: 'https://example.jp/main/prologue/', method: 'GET', mode: 'navigate' });
  assert.ok(chapter.body.startsWith('PAGE:'));
  assert.equal(store.get('/')?.body, 'TOP', '章ページで / を上書きしていない');

  online = false;
  const offlineTop = await callFetch({ url: 'https://example.jp/', method: 'GET', mode: 'navigate' });
  assert.equal(offlineTop.body, 'TOP');
});

test('SW: エラー応答はキャッシュに書かず、音声は SW を通さない', async () => {
  const { store, callFetch } = loadServiceWorker(async () => fakeResponse('ERR', 500));
  const res = await callFetch({ url: 'https://example.jp/', method: 'GET', mode: 'navigate' });
  assert.equal(res.status, 500);
  assert.equal(store.has('/'), false, '500 を / に保存していない');

  const audio = callFetch({ url: 'https://example.jp/sounds/wave-loop.mp3', method: 'GET', mode: 'no-cors' });
  assert.equal(audio, undefined, '音声リクエストには respondWith しない');
});

test('SW: manifest のオフライン時はキャッシュの manifest を返し、トップHTMLは返さない', async () => {
  let online = true;
  const { handlers, callFetch } = loadServiceWorker(async req => {
    if (!online) throw new Error('offline');
    return fakeResponse(new URL(req.url).pathname === '/' ? 'TOP' : `BODY:${new URL(req.url).pathname}`);
  });
  let installed;
  handlers.install({ waitUntil: p => { installed = p; } });
  await installed;
  online = false;
  const manifest = await callFetch({ url: 'https://example.jp/manifest.webmanifest', method: 'GET', mode: 'no-cors' });
  assert.equal(manifest.body, 'BODY:/manifest.webmanifest');

  const fresh = loadServiceWorker(async () => { throw new Error('offline'); });
  const missing = await fresh.callFetch({ url: 'https://example.jp/manifest.webmanifest', method: 'GET', mode: 'no-cors' });
  assert.equal(missing, undefined, 'キャッシュが無い時はトップHTMLを manifest として返さない');
});

test('トップに波の音ボタンと audio、manifest と SW 登録がある', () => {
  const index = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.match(index, /data-wave-toggle[^>]*aria-pressed="false"/);
  assert.match(index, />波の音 /);
  assert.match(index, /<audio data-wave loop preload="none">/);
  const mp3 = index.indexOf('/sounds/wave-loop.mp3');
  const ogg = index.indexOf('/sounds/wave-loop.ogg');
  assert.ok(mp3 > 0 && ogg > mp3, 'source は mp3 本命 → ogg 予備の順');
  assert.match(index, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(index, /rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"/);
  assert.match(index, /serviceWorker\.register\('\/sw\.js'\)/);
  assert.match(index, /shouldAutoplayWave/);
});
