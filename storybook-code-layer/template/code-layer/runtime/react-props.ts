// The React components around a selected element (since 1.17.0): their names, their string and boolean props and
// the call that rendered each, read from React's development data; and the preview of another value for one prop.
//
// Everything here uses what React keeps for its developer tools (fibers, `overrideProps`), announced to the hook
// that server/react-hook.mjs listens to before React loads. Without it, or with a React that lacks a part of it,
// the answer is "unsupported" and nothing is touched. A preview changes a rendered component's props, never a
// file; React drops it whenever the parent renders again, so it is put back after each commit until it is
// cleared, applied, or the component leaves the page.
import type { ComponentCandidate, ComponentPropsPayload, PropValue } from "../shared/protocol";

type Props = Record<string, unknown>;
type ReactElementLike = { $$typeof?: unknown; props?: Props; _debugStack?: { stack?: string } };
type Fiber = {
  tag: number;
  type: unknown;
  return: Fiber | null;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
  memoizedProps: Props | null;
  pendingProps: Props | null;
  stateNode: unknown;
  _debugStack?: { stack?: string } | null;
};
type Renderer = { overrideProps?: (fiber: Fiber, path: string[], value: unknown) => void };
type Registry = { renderers: Map<number, Renderer>; roots: Map<{ current: Fiber; containerInfo?: Node }, number>; listeners: Set<() => void> };

const MAX_CANDIDATES = 10;
const MAX_FIBERS = 50000;
const MAX_VALUES = 80;
const MAX_TEXT = 500;
/** Preview put back this often within two seconds: something renders in answer to it, so it is given up. */
const MAX_REPEATS = 25;
const FOLLOW_MS = 15000;

const registry = (): Registry | null => (window as unknown as { __CODE_LAYER_REACT__?: Registry }).__CODE_LAYER_REACT__ ?? null;

function fiberOf(element: Element): Fiber | null {
  const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$"));
  return key ? ((element as unknown as Record<string, Fiber>)[key] ?? null) : null;
}

/** A component's name as React's tools show it, through memo() and forwardRef(); null for anything that is not a component. */
function nameOf(type: unknown): string | null {
  if (typeof type === "function") return (type as { displayName?: string }).displayName || type.name || null;
  if (!type || typeof type !== "object") return null;
  const wrapped = type as { displayName?: string; type?: unknown; render?: unknown };
  if (wrapped.displayName) return wrapped.displayName;
  return nameOf(wrapped.type ?? wrapped.render ?? null);
}

/** Function, class, forwardRef and memo components. A memo component's own function is a fiber below it, without a call of its own. */
function isComponent(fiber: Fiber): boolean {
  if (fiber.tag === 14) return true;
  return (fiber.tag === 0 || fiber.tag === 1 || fiber.tag === 11 || fiber.tag === 15) && fiber.return?.tag !== 14;
}

type Place = { fiber: Fiber; parents: Fiber[] };

/**
 * A fiber and everything below it, parents before children, each with the fibers above it (nearest last; the
 * array is reused). A fiber's own `return` can lead to its parent's previous version, so it is not used to go up.
 */
function* below(top: Fiber): Generator<Place> {
  const parents: Fiber[] = [];
  let node = top;
  for (;;) {
    yield { fiber: node, parents };
    if (node.child) {
      parents.push(node);
      node = node.child;
      continue;
    }
    while (node !== top && !node.sibling) node = parents.pop()!;
    if (node === top) return;
    node = node.sibling!;
  }
}

/** Every fiber on the page now. */
function* liveFibers(): Generator<Place> {
  let count = 0;
  for (const root of registry()?.roots.keys() ?? []) {
    for (const place of below(root.current)) {
      yield place;
      count += 1;
      if (count > MAX_FIBERS) return;
    }
  }
}

/** React keeps two fibers per component; the one on the page with those above it, or null once it is gone. */
function locate(fiber: Fiber): Place | null {
  for (const { fiber: live, parents } of liveFibers()) if (live === fiber || live === fiber.alternate) return { fiber: live, parents: [...parents] };
  return null;
}

const current = (fiber: Fiber): Fiber | null => locate(fiber)?.fiber ?? null;

function rendererOf(fiber: Fiber): Renderer | null {
  let top = fiber;
  while (top.return) top = top.return;
  const known = registry();
  const id = known?.roots.get(top.stateNode as never);
  return (id === undefined ? null : known?.renderers.get(id)) ?? null;
}

const isElement = (value: unknown): value is ReactElementLike => Boolean(value && typeof value === "object" && (value as ReactElementLike).$$typeof);

/**
 * The stack of the call that made this component's element. A fiber keeps the one of its first render; after hot
 * reload that is a position in older code. The parent's props hold the element of the latest render: the one whose
 * props object is the component's.
 */
function stackOf({ fiber, parents }: Place): string | null {
  const parent = parents.at(-1)?.memoizedProps as unknown;
  const own = fiber.memoizedProps;
  const queue: unknown[] = [Array.isArray(parent) || isElement(parent) ? parent : (parent as Props | null)?.children];
  for (let steps = 0; queue.length > 0 && steps < 2000; steps += 1) {
    const value = queue.shift();
    if (Array.isArray(value)) queue.push(...value);
    else if (isElement(value) && value.props === own && value._debugStack?.stack) return value._debugStack.stack;
  }
  return fiber._debugStack?.stack ?? null;
}

const FACTORY = /(^|[.\s])(jsx|jsxs|jsxDEV|createElement|cloneElement)$/;

/** Who called the JSX factory: the first stack line after it, when that is project code. */
export function frameOf(stack: string | null): ComponentCandidate["frame"] {
  for (const line of (stack ?? "").split("\n")) {
    const chrome = /^\s*at (?:(.*?) \()?(\w+:\/\/.+?):(\d+):(\d+)\)?$/.exec(line);
    const other = chrome ? null : /^(.*?)@(\w+:\/\/.+?):(\d+):(\d+)$/.exec(line);
    const found = chrome ?? other;
    if (!found || FACTORY.test((found[1] ?? "").replace(/ \[as .*\]$/, ""))) continue;
    return found[2].includes("/node_modules/") ? null : { url: found[2], line: Number(found[3]), column: Number(found[4]) };
  }
  return null;
}

function valuesOf(props: Props | null): Record<string, PropValue> {
  const values: Record<string, PropValue> = {};
  for (const [name, value] of Object.entries(props ?? {})) {
    if (name === "children" || Object.keys(values).length >= MAX_VALUES) continue;
    if (typeof value === "boolean" || (typeof value === "string" && value.length <= MAX_TEXT)) values[name] = value;
  }
  return values;
}

const frameKey = (frame: ComponentCandidate["frame"]) => (frame ? `${frame.url}:${frame.line}:${frame.column}` : null);

type Follow = { id: string; name: string; prop: string; value: PropValue | null; ordinal: number; previewed: Props | null; base: Props | null; fiber: Fiber | null; until: number; timer: number };
type Preview = { fiber: Fiber; name: string; ordinal: number; frame: ComponentCandidate["frame"]; prop: string; to: PropValue; base: Props; applied: Props; repeats: number[]; queued: boolean };

export class ReactProps {
  private handles: Fiber[] = [];
  private preview: Preview | null = null;
  private follow: Follow | null = null;
  /** Where the last written component stands among those of its name: an undo finds it there again. */
  private lastOrdinal: number | null = null;
  private readonly onCommit = () => this.committed();

  constructor(
    private readonly events: {
      /** The preview was given up (the component left the page, or renders in answer to it). */
      dropped: () => void;
      /** An apply or its undo reached the canvas, or did not in time; `element`: the component's outermost element. */
      followed: (id: string, reached: boolean, element: Element | null) => void;
    },
  ) {}

  /** The components around `element`, nearest first, as they are without a preview. */
  around(element: Element): Omit<ComponentPropsPayload, "traceId"> {
    this.handles = [];
    const start = fiberOf(element);
    if (!start) return { support: "none", candidates: [] };
    const candidates: ComponentCandidate[] = [];
    let supported = false;
    const at = locate(start);
    const chain = at ? [...at.parents, at.fiber] : [];
    while (chain.length > 0 && candidates.length < MAX_CANDIDATES) {
      const fiber = chain.pop()!;
      if (!isComponent(fiber)) continue;
      const name = nameOf(fiber.type);
      if (!name || name.length > 200) continue;
      const previewed = this.preview && (this.preview.fiber === fiber || this.preview.fiber === fiber.alternate) ? this.preview : null;
      supported ||= "_debugStack" in fiber && typeof rendererOf(fiber)?.overrideProps === "function";
      const frame = previewed ? previewed.frame : frameOf(stackOf({ fiber, parents: chain }));
      this.handles.push(fiber);
      candidates.push({ component: name, frame, values: valuesOf(previewed ? previewed.base : fiber.memoizedProps), same: 1 });
    }
    if (candidates.length > 0 && !supported) return { support: "unsupported", candidates: [] };
    this.countSame(candidates);
    return { support: candidates.length > 0 ? "ok" : "none", candidates };
  }

  /** How many components on the canvas each candidate's call rendered. */
  private countSame(candidates: ComponentCandidate[]): void {
    const wanted = new Map<string, number>();
    for (const c of candidates) if (c.frame) wanted.set(`${c.component}|${frameKey(c.frame)}`, 0);
    if (wanted.size === 0) return;
    const names = new Set(candidates.map((c) => c.component));
    for (const place of liveFibers()) {
      const { fiber } = place;
      if (!isComponent(fiber)) continue;
      const name = nameOf(fiber.type);
      if (!name || !names.has(name)) continue;
      const mine = this.preview && (this.preview.fiber === fiber || this.preview.fiber === fiber.alternate);
      const key = `${name}|${frameKey(mine ? this.preview!.frame : frameOf(stackOf(place)))}`;
      const count = wanted.get(key);
      if (count !== undefined) wanted.set(key, count + 1);
    }
    for (const c of candidates) if (c.frame) c.same = Math.max(1, wanted.get(`${c.component}|${frameKey(c.frame)}`) ?? 1);
  }

  private ordinalOf(target: Fiber, name: string): number {
    let ordinal = 0;
    for (const { fiber } of liveFibers()) {
      if (fiber === target || fiber === target.alternate) return ordinal;
      if (isComponent(fiber) && nameOf(fiber.type) === name) ordinal += 1;
    }
    return 0;
  }

  private nth(name: string, ordinal: number): Fiber | null {
    let left = ordinal;
    for (const { fiber } of liveFibers()) {
      if (!isComponent(fiber) || nameOf(fiber.type) !== name) continue;
      if (left === 0) return fiber;
      left -= 1;
    }
    return null;
  }

  /** Whether the previewed component holds this element (or nothing is previewed). */
  holds(element: Element | null): boolean {
    if (!this.preview) return true;
    for (let fiber = element ? fiberOf(element) : null; fiber; fiber = fiber.return) if (fiber === this.preview.fiber || fiber === this.preview.fiber.alternate) return true;
    return false;
  }

  /** Show another value for one prop of a candidate of the last around(). One preview at a time. */
  show(candidate: number, prop: string, to: PropValue): boolean {
    this.endFollow();
    const handle = this.handles[candidate];
    if (this.preview && handle && (this.preview.fiber === handle || this.preview.fiber === handle.alternate)) {
      // Another choice for the component that is previewed: from its own values, not from the previewed ones.
      this.preview.prop = prop;
      this.preview.to = to;
      this.preview.applied = { ...this.preview.base, [prop]: to };
      return this.put();
    }
    this.clear();
    const place = handle ? locate(handle) : null;
    const fiber = place?.fiber;
    if (!place || !fiber?.memoizedProps) return false;
    const name = nameOf(fiber.type) ?? "";
    const base = fiber.memoizedProps;
    this.preview = { fiber, name, ordinal: this.ordinalOf(fiber, name), frame: frameOf(stackOf(place)), prop, to, base, applied: { ...base, [prop]: to }, repeats: [], queued: false };
    registry()?.listeners.add(this.onCommit);
    return this.put();
  }

  private put(): boolean {
    const p = this.preview;
    const fiber = p ? current(p.fiber) : null;
    const override = fiber ? rendererOf(fiber)?.overrideProps : null;
    if (!p || !fiber || !override) {
      this.drop();
      return false;
    }
    p.fiber = fiber;
    override(fiber, [], p.applied);
    return true;
  }

  private drop(): void {
    if (!this.preview) return;
    this.preview = null;
    registry()?.listeners.delete(this.onCommit);
    this.events.dropped();
  }

  private committed(): void {
    const p = this.preview;
    if (!p || p.queued) return;
    p.queued = true;
    // Not inside React's commit: the override schedules a render of its own.
    queueMicrotask(() => {
      if (this.preview !== p) return;
      p.queued = false;
      const fiber = current(p.fiber);
      if (!fiber) {
        this.drop();
        return;
      }
      if (fiber.memoizedProps === p.applied || !fiber.memoizedProps) return;
      const now = Date.now();
      p.repeats = [...p.repeats.filter((at) => now - at < 2000), now];
      if (p.repeats.length > MAX_REPEATS) {
        this.drop();
        return;
      }
      // The parent rendered: its new props, with the previewed value.
      p.base = fiber.memoizedProps;
      p.applied = { ...p.base, [p.prop]: p.to };
      this.put();
    });
  }

  /** Back to the values the source gives. */
  clear(): void {
    const p = this.preview;
    if (!p) return;
    this.preview = null;
    registry()?.listeners.delete(this.onCommit);
    const fiber = current(p.fiber);
    if (fiber && fiber.memoizedProps === p.applied) rendererOf(fiber)?.overrideProps?.(fiber, [], p.base);
  }

  /**
   * An apply was written: the preview stays on screen until hot reload brings the component's own new props, then
   * the canvas shows the source. After an undo (`value` null: the prop is no longer set) the same, without a preview.
   */
  followWrite(id: string, name: string, prop: string, value: PropValue | null): void {
    const p = this.preview;
    this.endFollow();
    this.preview = null;
    registry()?.listeners.delete(this.onCommit);
    this.follow = {
      id,
      name,
      prop,
      value,
      ordinal: p?.ordinal ?? this.lastOrdinal ?? 0,
      previewed: p?.applied ?? null,
      base: p?.base ?? null,
      fiber: p?.fiber ?? null,
      until: Date.now() + FOLLOW_MS,
      timer: 0,
    };
    this.lastOrdinal = this.follow.ordinal;
    this.look();
  }

  private look(): void {
    const f = this.follow;
    if (!f) return;
    const kept = f.fiber ? current(f.fiber) : null;
    const fiber = kept ?? this.nth(f.name, f.ordinal);
    const props = fiber?.memoizedProps ?? null;
    const reached = Boolean(props) && props !== f.previewed && (f.value === null ? props![f.prop] === undefined : props![f.prop] === f.value);
    if (reached || Date.now() > f.until) {
      this.follow = null;
      // Not reached: the previewed value would hide that the canvas does not show the file.
      if (!reached && fiber && f.base && props === f.previewed) rendererOf(fiber)?.overrideProps?.(fiber, [], f.base);
      this.events.followed(f.id, reached, fiber ? hostOf(fiber) : null);
      return;
    }
    f.timer = window.setTimeout(() => this.look(), 100);
  }

  private endFollow(): void {
    if (this.follow) window.clearTimeout(this.follow.timer);
    this.follow = null;
  }

  stop(): void {
    this.clear();
    this.endFollow();
  }
}

/** The first element a component renders. */
function hostOf(fiber: Fiber): Element | null {
  for (const { fiber: node } of below(fiber)) if (node.stateNode instanceof Element) return node.stateNode;
  return null;
}
