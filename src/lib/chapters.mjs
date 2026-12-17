export const project = 'dessama';
export const productionPlayer = 'https://name-name.llll-ll.com/play/dessama';
export const chapters = [
  { id: 'prologue', scene: 'prologue', title: '序章　雪の桔梗庵', flag: 'prologue_read' },
  { id: 'corridor', scene: 'corridor', title: '第一章　廊下の向こう', flag: 'corridor_read', requires: 'prologue_read' },
];

export function readerUrl(chapter, player = productionPlayer) {
  const url = new URL(player);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid player URL');
  url.searchParams.set('scene', chapter.scene);
  return url;
}
