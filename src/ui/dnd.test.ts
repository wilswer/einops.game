import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBuilder, move, type BuilderState } from '../game/builder';
import {
  dragging,
  draggable,
  fromKeyboard,
  keepTapsAfterTouchDrags,
  placeInGap,
  placeOnChip,
  selected,
} from './dnd';

const axes = ['a', 'b', 'c', 'd'].map((name) => ({ name, size: 2 }));

/** A builder whose output holds these groups of axis ids. */
function withOutput(groups: string[][]): BuilderState {
  let s = createBuilder(axes, 'rearrange');
  groups.forEach((g, gi) => {
    s = move(s, g[0], { to: 'gap', at: gi });
    g.slice(1).forEach((id, i) => {
      s = move(s, id, { to: 'group', group: gi, index: i + 1 });
    });
  });
  return s;
}
const ids = (s: BuilderState) => s.output.map((g) => g.map((e) => e.id));

function dropOnChip(
  groups: string[][],
  id: string,
  on: string,
  after: boolean,
) {
  const s = withOutput(groups);
  const place = placeOnChip(s.output, id, on, after);
  return place ? ids(move(s, id, place)) : null;
}
function dropInGap(groups: string[][], id: string, gap: number) {
  const s = withOutput(groups);
  return ids(move(s, id, placeInGap(s.output, id, gap)));
}

describe('placeOnChip', () => {
  it('puts a tray chip before or after the chip it lands on', () => {
    expect(dropOnChip([['a'], ['b']], 'c', 'b', true)).toEqual([
      ['a'],
      ['b', 'c'],
    ]);
    expect(dropOnChip([['a'], ['b']], 'c', 'b', false)).toEqual([
      ['a'],
      ['c', 'b'],
    ]);
  });

  it('moves a chip within its own group', () => {
    expect(dropOnChip([['a', 'b', 'c']], 'a', 'c', true)).toEqual([
      ['b', 'c', 'a'],
    ]);
    expect(dropOnChip([['a', 'b', 'c']], 'c', 'a', false)).toEqual([
      ['c', 'a', 'b'],
    ]);
  });

  it('accounts for a group that empties before the target group', () => {
    expect(dropOnChip([['a'], ['b', 'c']], 'a', 'c', false)).toEqual([
      ['b', 'a', 'c'],
    ]);
  });

  it('does nothing when a chip lands on itself', () => {
    expect(dropOnChip([['a', 'b']], 'a', 'a', true)).toBeNull();
  });
});

describe('placeInGap', () => {
  it('makes a new group at the gap for a tray chip', () => {
    expect(dropInGap([['a'], ['b']], 'c', 1)).toEqual([['a'], ['c'], ['b']]);
  });

  it('shifts the gap when the chip leaves a group of its own before it', () => {
    expect(dropInGap([['a'], ['b'], ['c']], 'a', 2)).toEqual([
      ['b'],
      ['a'],
      ['c'],
    ]);
    expect(dropInGap([['a'], ['b'], ['c']], 'a', 3)).toEqual([
      ['b'],
      ['c'],
      ['a'],
    ]);
  });

  it('keeps the gap when the chip leaves a larger group', () => {
    expect(dropInGap([['a', 'b'], ['c']], 'a', 2)).toEqual([
      ['b'],
      ['c'],
      ['a'],
    ]);
  });

  it('keeps the gap when the chip comes from a later group', () => {
    expect(dropInGap([['a'], ['b'], ['c']], 'c', 0)).toEqual([
      ['c'],
      ['a'],
      ['b'],
    ]);
  });
});

/**
 * The tests run in node, so `draggable` gets a minimal fake DOM: a window that
 * is an EventTarget, getComputedStyle, a chip node and a ghost clone. Pointer
 * events are plain Events with the fields the action reads.
 */
function fakeNode() {
  const node = new EventTarget() as unknown as HTMLElement;
  const ghost = { style: {}, remove() {}, setAttribute() {} };
  Object.assign(node, {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
    cloneNode: () => ({
      ...ghost,
      removeAttribute() {},
      querySelectorAll: () => [],
    }),
    setAttribute() {},
    removeAttribute() {},
  });
  return node;
}

function pointer(type: string, x: number, y: number): Event {
  return Object.assign(new Event(type, { cancelable: true }), {
    isPrimary: true,
    button: 0,
    pointerId: 1,
    clientX: x,
    clientY: y,
  });
}

describe('dragging', () => {
  const win = new EventTarget();
  let cleanup: { destroy?(): void } | void;

  beforeEach(() => {
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', {
      body: { append() {} },
      elementFromPoint: () => null,
    });
    vi.stubGlobal('getComputedStyle', () => ({
      backgroundColor: '',
      color: '',
    }));
    const node = fakeNode();
    cleanup = draggable(node, 'a');
    node.dispatchEvent(pointer('pointerdown', 0, 0));
  });

  afterEach(() => {
    cleanup?.destroy?.();
    vi.unstubAllGlobals();
    dragging.set(null);
    selected.set(null);
  });

  it('is set past the threshold and cleared on drop', () => {
    expect(get(dragging)).toBeNull();
    win.dispatchEvent(pointer('pointermove', 2, 0)); // under 4 px: a click
    expect(get(dragging)).toBeNull();
    win.dispatchEvent(pointer('pointermove', 20, 0));
    expect(get(dragging)).toBe('a');
    win.dispatchEvent(pointer('pointerup', 20, 0));
    expect(get(dragging)).toBeNull();
  });

  it('is cleared on pointercancel', () => {
    win.dispatchEvent(pointer('pointermove', 20, 0));
    expect(get(dragging)).toBe('a');
    win.dispatchEvent(pointer('pointercancel', 20, 0));
    expect(get(dragging)).toBeNull();
  });
});

describe('fromKeyboard', () => {
  it('is true for key events and the click a key fires on a button', () => {
    expect(fromKeyboard({ type: 'keydown', detail: 0 })).toBe(true);
    expect(fromKeyboard({ type: 'click', detail: 0 })).toBe(true);
  });

  it('is false for mouse clicks and pointer drops', () => {
    expect(fromKeyboard({ type: 'click', detail: 1 })).toBe(false);
    // pointer events always carry detail 0, so detail alone can't tell
    expect(fromKeyboard({ type: 'pointerup', detail: 0 })).toBe(false);
  });
});

describe('keepTapsAfterTouchDrags', () => {
  it('adds one passive touchstart listener that does nothing', () => {
    const target = { addEventListener: vi.fn() };
    keepTapsAfterTouchDrags(target);
    expect(target.addEventListener).toHaveBeenCalledTimes(1);
    const [type, listener, options] = target.addEventListener.mock.calls[0];
    expect(type).toBe('touchstart');
    expect(options).toEqual({ passive: true });
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    listener(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });
});
