// TEMPORARY diagnostic for the iPhone double-tap Commit bug. Not to be
// committed. Open the app with ?debug before the # to turn it on.
//
// It records touch, pointer, mouse and click events in memory only, so it
// changes nothing on the page while you tap (iOS treats a tap that changes the
// page as a hover). The log appears only when you press the "log" button.

type Entry = string;

export function startDebugLog(): void {
  // TEMPORARY experiment (?touchnoop): one empty touch listener, nothing else.
  if (location.search.includes('touchnoop')) {
    window.addEventListener('touchstart', () => {}, { passive: true });
  }
  if (!location.search.includes('debug')) return;
  const entries: Entry[] = [];
  const t0 = performance.now();
  const name = (el: EventTarget | null): string => {
    if (!(el instanceof Element)) return String(el);
    const id = el.closest('[data-testid]')?.getAttribute('data-testid');
    return `${id ?? el.tagName.toLowerCase()}${el.isConnected ? '' : ' (DETACHED)'}`;
  };
  const types = [
    'touchstart',
    'touchend',
    'touchcancel',
    'pointerdown',
    'pointerup',
    'pointercancel',
    'gotpointercapture',
    'lostpointercapture',
    'mousedown',
    'mouseup',
    'click',
  ];
  for (const type of types) {
    window.addEventListener(
      type,
      (e) => {
        if ((e.target as Element)?.closest?.('#debug-log-ui')) return;
        const ms = Math.round(performance.now() - t0);
        const pid = e instanceof PointerEvent ? ` id=${e.pointerId}` : '';
        entries.push(`${ms} ${type}${pid} → ${name(e.target)}`);
        if (entries.length > 60) entries.shift();
      },
      { capture: true, passive: true },
    );
  }

  const ui = document.createElement('div');
  ui.id = 'debug-log-ui';
  Object.assign(ui.style, {
    position: 'fixed',
    left: '4px',
    bottom: '4px',
    zIndex: '9999',
    font: '11px/1.3 monospace',
  });
  const button = document.createElement('button');
  button.textContent = 'log';
  const pre = document.createElement('pre');
  Object.assign(pre.style, {
    display: 'none',
    maxHeight: '60vh',
    width: '92vw',
    overflow: 'auto',
    margin: '0 0 4px',
    padding: '6px',
    background: '#fff',
    border: '2px solid #000',
    whiteSpace: 'pre-wrap',
  });
  button.addEventListener('click', () => {
    const open = pre.style.display === 'none';
    pre.textContent = entries.join('\n') || '(nothing yet)';
    pre.style.display = open ? 'block' : 'none';
    if (!open) entries.length = 0; // closing clears, for a fresh attempt
  });
  ui.append(pre, button);
  document.body.append(ui);
}
