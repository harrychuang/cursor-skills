// Scene capture: three.js announces every Scene and WebGLRenderer it creates to
// `window.__THREE_DEVTOOLS__` (the hook of its developer tools). Defining that
// hook before the story renders lets Code Layer find the scenes without the
// project changing a line. A hook that already exists (the three.js browser
// extension) is joined, never replaced.
//
// The camera of a scene: React Three Fiber keeps it in its store; for any other
// scene, the renderer's render() is wrapped to note the last (scene, camera)
// pair. The wrapper calls the original with the same arguments and returns its
// result, so what the story draws does not change.
import type { Obj3D, R3fState, Renderer, SceneView } from "./types";

const HOOK = "__THREE_DEVTOOLS__";
const STATE = "__CODE_LAYER_SCENES__";

type Registry = {
  scenes: Set<WeakRef<Obj3D>>;
  /** scene → [camera, renderer] of its last render, for scenes React Three Fiber does not manage. */
  rendered: WeakMap<Obj3D, { camera: Obj3D; renderer: Renderer }>;
  wrapped: WeakSet<Renderer>;
};

function registry(): Registry {
  const scope = window as unknown as Record<string, Registry | undefined>;
  scope[STATE] ??= { scenes: new Set(), rendered: new WeakMap(), wrapped: new WeakSet() };
  return scope[STATE]!;
}

function wrapRenderer(renderer: Renderer, state: Registry): void {
  if (state.wrapped.has(renderer) || typeof renderer.render !== "function") return;
  state.wrapped.add(renderer);
  const original = renderer.render;
  renderer.render = function render(this: Renderer, ...args: [Obj3D, Obj3D]) {
    const [scene, camera] = args;
    if (scene && camera && (camera as Obj3D).isCamera) state.rendered.set(scene, { camera, renderer });
    return original.apply(this, args);
  };
}

/** Start listening. Idempotent; runs before any story renders (from the preview annotations). */
export function installSceneCapture(): void {
  const scope = window as unknown as Record<string, unknown>;
  const state = registry();
  if ((scope[STATE] as { listening?: boolean }).listening) return;
  let hook = scope[HOOK] as EventTarget | undefined;
  if (!hook || typeof hook.addEventListener !== "function") {
    hook = new EventTarget();
    scope[HOOK] = hook;
  }
  hook.addEventListener("observe", (event) => {
    const object = (event as CustomEvent).detail as (Obj3D & Partial<Renderer>) | null;
    if (!object) return;
    if (object.isScene) state.scenes.add(new WeakRef(object));
    else if ((object as Renderer).isWebGLRenderer || (object.domElement instanceof HTMLCanvasElement && typeof object.render === "function")) {
      wrapRenderer(object as unknown as Renderer, state);
    }
  });
  (scope[STATE] as { listening?: boolean }).listening = true;
}

function r3fState(scene: Obj3D): R3fState | null {
  try {
    const state = scene.__r3f?.root?.getState?.();
    return state && state.scene && state.camera && state.gl ? state : null;
  } catch {
    return null;
  }
}

function descendants(object: Obj3D, cap = 5000): number {
  let count = 0;
  const stack = [object];
  while (stack.length > 0 && count < cap) {
    const node = stack.pop()!;
    count += 1;
    stack.push(...node.children);
  }
  return count;
}

/** Scenes on screen now: drawn at least once onto a canvas that is in the document. Fullest first. */
export function sceneViews(): SceneView[] {
  const state = registry();
  const views: Array<SceneView & { size: number }> = [];
  for (const ref of Array.from(state.scenes)) {
    const scene = ref.deref();
    if (!scene) {
      state.scenes.delete(ref);
      continue;
    }
    const fiber = r3fState(scene);
    const drawn = fiber ? { camera: fiber.camera, renderer: fiber.gl } : state.rendered.get(scene);
    const canvas = drawn?.renderer?.domElement;
    if (!drawn || !(canvas instanceof HTMLCanvasElement) || !canvas.isConnected) continue;
    views.push({ scene, camera: drawn.camera, canvas, r3f: Boolean(fiber), size: descendants(scene) });
  }
  // A canvas may draw several scenes (post-processing passes): the one with the most in it is the story's.
  return views.sort((a, b) => Number(b.r3f) - Number(a.r3f) || b.size - a.size).map(({ size: _size, ...view }) => view);
}

/** The scene drawn on a canvas, or null when it is not an observed renderer's. */
export function viewOfCanvas(canvas: Element | null): SceneView | null {
  if (!(canvas instanceof HTMLCanvasElement)) return null;
  return sceneViews().find((view) => view.canvas === canvas) ?? null;
}

/** The constructor of R3F's Ray, when a React Three Fiber scene is on screen (a real Ray for picking). */
export function rayConstructorOf(view: SceneView): (new (origin?: unknown, direction?: unknown) => unknown) | null {
  if (!view.r3f) return null;
  const ray = r3fState(view.scene)?.raycaster?.ray;
  return ray && typeof ray.constructor === "function" ? (ray.constructor as new (origin?: unknown, direction?: unknown) => unknown) : null;
}
