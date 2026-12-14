import type { Action } from 'svelte/action';
import { get, writable } from 'svelte/store';
import type { Elem, Place } from '../game/builder';

/** The chip picked for click-to-place; every chip and drop target shares it. */
export const selected = writable<string | null>(null);

export interface DropOptions {
  onDrop(id: string, event: MouseEvent): void;
}

const DRAG_THRESHOLD = 4; // px: a press that moves less than this is a click
const targets = new Map<Element, DropOptions>();
const draggables = new WeakSet<Element>();

/** The innermost drop target under a point. */
function targetAt(x: number, y: number): [Element, DropOptions] | undefined {
  for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) {
    const options = targets.get(el);
    if (options) return [el, options];
  }
  return undefined;
}

/** Drops (and clicks while a chip is selected) on `node` call `onDrop`; null turns it off. */
export const dropTarget: Action<HTMLElement, DropOptions | null> = (
  node,
  initial,
) => {
  let options = initial;
  const sync = () => {
    if (options) targets.set(node, options);
    else targets.delete(node);
  };
  sync();

  // Chips handle their own clicks (see draggable); buttons inside keep theirs.
  function onClick(e: MouseEvent) {
    const id = get(selected);
    if (!options || id === null || draggables.has(node)) return;
    const control = (e.target as Element).closest('button, input, label, a');
    if (control && control !== node && node.contains(control)) return;
    e.stopPropagation(); // the innermost target wins
    selected.set(null);
    options.onDrop(id, e);
  }
  node.addEventListener('click', onClick);

  return {
    update(next) {
      options = next;
      sync();
    },
    destroy() {
      targets.delete(node);
      node.removeEventListener('click', onClick);
    },
  };
};

/**
 * Pointer drag (mouse and touch) onto drop targets, plus click-to-place: a
 * click selects the chip, a second click deselects it, and a click on a chip
 * that is also a drop target places the selected chip there.
 */
export const draggable: Action<HTMLElement, string> = (node, initial) => {
  let id = initial;
  let press: { x: number; y: number; pointerId: number } | null = null;
  let ghost: HTMLElement | null = null;
  let offset = { x: 0, y: 0 };
  let over: Element | null = null;
  let dragged = false; // swallows the click that can follow a drag
  draggables.add(node);

  function hover(el: Element | null) {
    if (el === over) return;
    over?.removeAttribute('data-drop-over');
    el?.setAttribute('data-drop-over', '');
    over = el;
  }

  function startGhost(from: { x: number; y: number }): HTMLElement {
    const rect = node.getBoundingClientRect();
    offset = { x: from.x - rect.left, y: from.y - rect.top };
    const g = node.cloneNode(true) as HTMLElement;
    g.removeAttribute('data-testid');
    g.querySelectorAll('[data-testid]').forEach((el) => {
      el.removeAttribute('data-testid');
    });
    g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      margin: '0',
      width: `${rect.width}px`,
      pointerEvents: 'none',
      zIndex: '1000',
      opacity: '0.9',
    });
    document.body.append(g);
    node.setAttribute('data-dragging', '');
    return g;
  }

  function onPointerDown(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    dragged = false;
    press = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
  }

  function onPointerMove(e: PointerEvent) {
    if (!press || e.pointerId !== press.pointerId) return;
    if (!ghost) {
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (moved < DRAG_THRESHOLD) return;
      ghost = startGhost(press);
      selected.set(null);
    }
    e.preventDefault(); // no text selection while dragging
    ghost.style.translate = `${e.clientX - offset.x}px ${e.clientY - offset.y}px`;
    hover(targetAt(e.clientX, e.clientY)?.[0] ?? null);
  }

  function onPointerUp(e: PointerEvent) {
    if (!press || e.pointerId !== press.pointerId) return;
    const wasDrag = ghost !== null;
    stop();
    if (!wasDrag) return; // a click: onClick takes it from here
    // A click, if one follows, comes in this same task; later ones are real.
    dragged = true;
    setTimeout(() => (dragged = false));
    targetAt(e.clientX, e.clientY)?.[1].onDrop(id, e);
  }

  function onPointerCancel(e: PointerEvent) {
    if (press && e.pointerId === press.pointerId) stop();
  }

  function stop() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    ghost?.remove();
    ghost = null;
    node.removeAttribute('data-dragging');
    hover(null);
    press = null;
  }

  function onClick(e: MouseEvent) {
    e.stopPropagation(); // targets around the chip must not act on it
    if (dragged) {
      dragged = false;
      return;
    }
    const picked = get(selected);
    const asTarget = targets.get(node);
    if (picked === id) {
      selected.set(null);
    } else if (picked !== null && asTarget) {
      selected.set(null);
      asTarget.onDrop(picked, e);
    } else {
      selected.set(id);
    }
  }

  node.addEventListener('pointerdown', onPointerDown);
  node.addEventListener('click', onClick);

  return {
    update(next) {
      id = next;
    },
    destroy() {
      stop();
      draggables.delete(node);
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('click', onClick);
    },
  };
};

/** Dropped on a chip: into that chip's group, before or after it. */
export function placeOnChip(
  output: Elem[][],
  moved: string,
  target: string,
  after: boolean,
): Place | null {
  if (moved === target) return null;
  // `move` reads group and index after taking the moved chip out.
  const rest = output
    .map((g) => g.filter((e) => e.id !== moved))
    .filter((g) => g.length > 0);
  for (let group = 0; group < rest.length; group++) {
    const i = rest[group].findIndex((e) => e.id === target);
    if (i >= 0) return { to: 'group', group, index: after ? i + 1 : i };
  }
  return null;
}

/** Dropped on gap `at` (counted in the output as shown): a new group there. */
export function placeInGap(output: Elem[][], moved: string, at: number): Place {
  const from = output.findIndex((g) => g.some((e) => e.id === moved));
  // Moving a chip out of a group of its own, before the gap, shifts the gap.
  const vanishes = from >= 0 && from < at && output[from].length === 1;
  return { to: 'gap', at: vanishes ? at - 1 : at };
}
