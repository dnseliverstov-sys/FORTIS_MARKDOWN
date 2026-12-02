type Side = 'source' | 'preview';

/** Bind to the stable pane root: Gravity mounts/replaces its scrollers asynchronously. */
export function attachSplitScrollSync(root: HTMLElement, isPaused: () => boolean): () => void {
  let source: HTMLElement | null = null;
  let preview: HTMLElement | null = null;
  let leader: Side = 'source';
  let frame: number | null = null;
  let observed: HTMLElement[] = [];
  const expectedScroll = new WeakMap<HTMLElement, number>();

  const mirror = () => {
    frame = null;
    if (isPaused() || !source || !preview) return;
    const from = leader === 'source' ? source : preview;
    const to = leader === 'source' ? preview : source;
    const fromRange = Math.max(1, from.scrollHeight - from.clientHeight);
    const toRange = Math.max(0, to.scrollHeight - to.clientHeight);
    const progress = Math.max(0, Math.min(1, from.scrollTop / fromRange));
    const top = progress * toRange;
    if (Math.abs(to.scrollTop - top) < 0.5) return;
    to.scrollTop = top;
    // Ignore only this programmatic position, not the next user's movement.
    expectedScroll.set(to, to.scrollTop);
  };
  const schedule = () => {
    if (frame === null) frame = requestAnimationFrame(mirror);
  };
  const onScroll = (event: Event) => {
    const from = event.target;
    if (!(from instanceof HTMLElement) || (from !== source && from !== preview) || isPaused()) return;
    const expected = expectedScroll.get(from);
    expectedScroll.delete(from);
    if (expected !== undefined && Math.abs(from.scrollTop - expected) < 1) return;
    leader = from === source ? 'source' : 'preview';
    schedule();
  };
  const takeControl = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('.fortis-preview, .g-md-markup-preview__outer')) leader = 'preview';
    else if (target.closest('.cm-scroller, .g-md-markup-editor')) leader = 'source';
    else return;
    const from = leader === 'source' ? source : preview;
    if (from) expectedScroll.delete(from);
  };
  const onWheel = (event: WheelEvent) => {
    if (event.deltaY !== 0) takeControl(event);
  };

  // CodeMirror refines virtual line heights while scrolling; images, diagrams and
  // preview rerenders also change scroll ranges. Keep following the last driver.
  const resizeObserver = new ResizeObserver(schedule);
  const refresh = () => {
    source = root.querySelector<HTMLElement>('.cm-scroller');
    preview = root.querySelector<HTMLElement>('.fortis-preview');
    const elements = [source, source?.querySelector<HTMLElement>('.cm-content'), preview,
      preview?.querySelector<HTMLElement>('.fortis-document')].filter((node): node is HTMLElement => Boolean(node));
    if (elements.length !== observed.length || elements.some((node, i) => node !== observed[i])) {
      resizeObserver.disconnect();
      elements.forEach((element) => resizeObserver.observe(element));
      observed = elements;
    }
    schedule();
  };
  const mutationObserver = new MutationObserver(refresh);
  root.addEventListener('scroll', onScroll, {capture: true, passive: true});
  root.addEventListener('wheel', onWheel, {capture: true, passive: true});
  root.addEventListener('pointerdown', takeControl, true);
  root.addEventListener('keydown', takeControl, true);
  mutationObserver.observe(root, {childList: true, subtree: true});
  refresh();

  return () => {
    root.removeEventListener('scroll', onScroll, true);
    root.removeEventListener('wheel', onWheel, true);
    root.removeEventListener('pointerdown', takeControl, true);
    root.removeEventListener('keydown', takeControl, true);
    mutationObserver.disconnect();
    resizeObserver.disconnect();
    if (frame !== null) cancelAnimationFrame(frame);
  };
}
