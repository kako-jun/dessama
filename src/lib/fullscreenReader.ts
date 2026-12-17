// Fullscreen state and API selection follow theo-hayami's ReaderFrame.
interface FullscreenRequestTarget {
  requestFullscreen?: () => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface FullscreenExitTarget {
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export function pickFullscreenRequestFn(el: FullscreenRequestTarget): (() => Promise<void> | void) | undefined {
  if (el.requestFullscreen) return el.requestFullscreen.bind(el);
  if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen.bind(el);
  return undefined;
}

export function shouldExitFullscreen(fullscreenElement: unknown, webkitFullscreenElement: unknown): boolean {
  return Boolean(fullscreenElement) || Boolean(webkitFullscreenElement);
}

export function pickExitFullscreenFn(doc: FullscreenExitTarget): (() => Promise<void> | void) | undefined {
  if (doc.exitFullscreen) return doc.exitFullscreen.bind(doc);
  if (doc.webkitExitFullscreen) return doc.webkitExitFullscreen.bind(doc);
  return undefined;
}

export function resolveReaderToggleDirection(fullscreenElement: unknown, webkitFullscreenElement: unknown): 'expand' | 'collapse' {
  return shouldExitFullscreen(fullscreenElement, webkitFullscreenElement) ? 'collapse' : 'expand';
}

export function pickReaderToggleAction(fullscreenElement: unknown, webkitFullscreenElement: unknown): 'request' | 'exit' {
  return shouldExitFullscreen(fullscreenElement, webkitFullscreenElement) ? 'exit' : 'request';
}
