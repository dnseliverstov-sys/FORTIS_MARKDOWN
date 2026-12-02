import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {attachSplitScrollSync} from './syncScroll';

let frames: Map<number, FrameRequestCallback>;
let resize: () => void;
let cleanup: (() => void) | undefined;

beforeEach(() => {
  frames = new Map();
  let nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) {resize = callback;}
    observe() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.unstubAllGlobals();
});

function flushFrame() {
  const callbacks = Array.from(frames.values());
  frames.clear();
  callbacks.forEach((callback) => callback(0));
}

function createScroller(className: string, height: number) {
  const element = document.createElement('div');
  element.className = className;
  Object.defineProperties(element, {
    scrollHeight: {value: height, configurable: true},
    clientHeight: {value: 500},
  });
  return element;
}

function scroll(element: HTMLElement, top: number) {
  element.scrollTop = top;
  element.dispatchEvent(new Event('scroll')); // Native scroll does not bubble.
}

describe('split scroll synchronization', () => {
  it('connects scrollers mounted after the effect and reconnects a replaced preview', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    cleanup = attachSplitScrollSync(root, () => false);
    const source = createScroller('cm-scroller', 2000);
    const preview = createScroller('fortis-preview', 3500);
    root.append(source, preview);
    await Promise.resolve();
    flushFrame();
    scroll(source, 300);
    flushFrame();
    expect(preview.scrollTop).toBe(600);

    const replacement = createScroller('fortis-preview', 5000);
    preview.replaceWith(replacement);
    await Promise.resolve();
    flushFrame();
    expect(replacement.scrollTop).toBe(900);
    scroll(replacement, 1800);
    flushFrame();
    expect(source.scrollTop).toBe(600);
  });

  it('uses the latest driver and does not lose user input to a pending mirrored event', () => {
    const root = document.createElement('div');
    const source = createScroller('cm-scroller', 2000);
    const preview = createScroller('fortis-preview', 3500);
    root.append(source, preview);
    document.body.append(root);
    cleanup = attachSplitScrollSync(root, () => false);
    flushFrame();
    scroll(source, 300);
    scroll(preview, 900);
    flushFrame();
    expect(source.scrollTop).toBe(450);
    source.dispatchEvent(new Event('scroll'));
    expect(frames.size).toBe(0);

    scroll(preview, 1200);
    flushFrame();
    source.dispatchEvent(new WheelEvent('wheel', {deltaY: 100, bubbles: true}));
    scroll(source, 700);
    flushFrame();
    expect(preview.scrollTop).toBe(1400);
  });

  it('updates changing scroll ranges without overriding explicit navigation and cleans up', () => {
    const root = document.createElement('div');
    const source = createScroller('cm-scroller', 2000);
    const preview = createScroller('fortis-preview', 3500);
    root.append(source, preview);
    document.body.append(root);
    let paused = false;
    cleanup = attachSplitScrollSync(root, () => paused);
    flushFrame();
    scroll(source, 300);
    flushFrame();
    Object.defineProperty(preview, 'scrollHeight', {value: 5000, configurable: true});
    resize();
    flushFrame();
    expect(preview.scrollTop).toBe(900);
    paused = true;
    scroll(source, 600);
    resize();
    flushFrame();
    expect(preview.scrollTop).toBe(900);
    cleanup();
    cleanup = undefined;
    scroll(source, 900);
    expect(frames.size).toBe(0);
  });
});
