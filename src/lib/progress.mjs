import { chapters, project } from './chapters.mjs';

export const storageKey = 'dessama';

// Accessing the browser's localStorage property itself can throw (e.g. disabled site data).
export function browserStorage(win) {
  try { return win.localStorage; } catch { return undefined; }
}

function decodeState(value) {
  let raw;
  try { raw = JSON.parse(value ?? '{}'); } catch { raw = {}; }
  const ids = Array.isArray(raw?.storyProgress?.completedStoryIds) ? raw.storyProgress.completedStoryIds : [];
  return { completedStoryIds: chapters.filter(ch => ids.includes(ch.id)).map(ch => ch.id) };
}

export function readState(storage) {
  try { return decodeState(storage?.getItem(storageKey)); }
  catch { return { completedStoryIds: [] }; }
}

export function flagsFor(state) {
  return new Set(chapters.filter(ch => state.completedStoryIds.includes(ch.id)).map(ch => ch.flag));
}

export function isUnlocked(chapter, state) {
  return !chapter.requires || flagsFor(state).has(chapter.requires);
}

export function completeChapter(chapter, state, storage) {
  if (!isUnlocked(chapter, state)) return { outcome: 'locked', state };
  try {
    // If storage is unreadable, never replace potentially valid prior data with an empty copy.
    const stored = decodeState(storage.getItem(storageKey));
    const latest = new Set([...stored.completedStoryIds, ...state.completedStoryIds, chapter.id]);
    const next = { completedStoryIds: chapters.filter(ch => latest.has(ch.id)).map(ch => ch.id) };
    storage.setItem(storageKey, JSON.stringify({ storyProgress: next }));
    return { outcome: 'saved', state: next };
  } catch {
    return { outcome: 'storage-error', state };
  }
}

export function isStoryEnd(event, expectedOrigin, frameWindow, expectedScene) {
  const data = event.data;
  return !!frameWindow && event.source === frameWindow && event.origin === expectedOrigin &&
    data?.source === 'name-name' && data.type === 'story-ended' && data.project === project && data.scene === expectedScene;
}
