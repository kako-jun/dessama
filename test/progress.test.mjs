import test from 'node:test';
import assert from 'node:assert/strict';
import { chapters, readerUrl } from '../src/lib/chapters.mjs';
import { browserStorage, completeChapter, flagsFor, isStoryEnd, isUnlocked, readState, storageKey } from '../src/lib/progress.mjs';

const memory = () => new Map();
const store = data => ({ getItem: key => data.get(key), setItem: (key, v) => data.set(key, v) });
const [first, second] = chapters;

test('only the opening is initially unlocked; completion persists and unlocks the next', () => {
  const storage = store(memory());
  const initial = readState(storage);
  assert.equal(isUnlocked(first, initial), true);
  assert.equal(isUnlocked(second, initial), false);
  assert.deepEqual(completeChapter(second, initial, storage), { outcome: "locked", state: initial });
  assert.deepEqual(readState(storage), initial);
  const { outcome, state: after } = completeChapter(first, initial, storage);
  assert.equal(outcome, "saved");
  assert.equal(flagsFor(after).has(first.flag), true);
  assert.equal(isUnlocked(second, readState(storage)), true);
  assert.deepEqual(completeChapter(first, after, storage), { outcome: "saved", state: after });
  completeChapter(second, after, storage);
  assert.deepEqual(readState(storage).completedStoryIds, [first.id, second.id]);
});

test('malformed and unrelated state never unlocks a chapter', () => {
  const storage = store(memory());
  storage.setItem(storageKey, '{');
  assert.equal(isUnlocked(second, readState(storage)), false);
  storage.setItem(storageKey, JSON.stringify({ storyProgress: { completedStoryIds: ['unknown', {}] } }));
  assert.equal(isUnlocked(second, readState(storage)), false);
});

test('embeds the requested scene and preserves other query options', () => {
  assert.equal(readerUrl(first, 'https://example.test/play/dessama?lang=ja').href,
    'https://example.test/play/dessama?lang=ja&scene=prologue');
  assert.equal(readerUrl(first).href, 'https://name-name.llll-ll.com/play/dessama?scene=prologue');
});

test('only the expected iframe origin, window, project, and scene can complete the chapter', () => {
  const origin = 'https://player.example.test';
  const source = {};
  const payload = { source: 'name-name', type: 'story-ended', scene: first.scene, project: 'dessama' };
  const accepts = changes => isStoryEnd({ origin, source, data: payload, ...changes }, origin, source, first.scene);
  assert.equal(accepts({}), true);
  assert.equal(accepts({ origin: 'https://wrong.example.test' }), false);
  assert.equal(accepts({ source: {} }), false);
  for (const [key, invalid] of [['project','theo-hayami'],['type','other'],['scene', second.scene]]) {
    assert.equal(accepts({ data: { ...payload, [key]: invalid } }), false);
  }
});

test('blocked storage getter does not break startup and cannot report a saved read', () => {
  const win = { get localStorage() { throw new DOMException('blocked', 'SecurityError'); } };
  const storage = browserStorage(win);
  const initial = readState(storage);
  assert.equal(isUnlocked(first, initial), true);
  assert.equal(isUnlocked(second, initial), false);
  assert.deepEqual(completeChapter(first, initial, storage), { outcome: 'storage-error', state: initial });
});

test('a failed write can be retried without rereading or unlocking the next chapter early', () => {
  const data = memory();
  const storage = store(data);
  let allowWrite = false;
  const flaky = { ...storage, setItem(key, value) {
    if (!allowWrite) throw new DOMException('blocked', 'QuotaExceededError');
    storage.setItem(key, value);
  } };
  const initial = readState(flaky);
  const failed = completeChapter(first, initial, flaky);
  assert.deepEqual(failed, { outcome: 'storage-error', state: initial });
  assert.equal(isUnlocked(second, failed.state), false);
  allowWrite = true;
  assert.equal(completeChapter(first, failed.state, flaky).outcome, 'saved');
  assert.equal(isUnlocked(second, readState(flaky)), true);
});

test('a failed read never replaces existing progress', () => {
  let writes = 0;
  const storage = { getItem() { throw new Error('disabled'); }, setItem() { writes++; } };
  const initial = readState(storage);
  assert.equal(completeChapter(first, initial, storage).outcome, 'storage-error');
  assert.equal(writes, 0);
});
