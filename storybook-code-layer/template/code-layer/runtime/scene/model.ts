// Which scene nodes a person can select, what they are called, and how a
// selection is written down (a Descriptor) so it survives reloads.
//
// - A mesh is always selectable (named by its name, or by its type).
// - A named non-mesh node is selectable, except a pass-through (exactly one
//   child, no geometry: the "Scene" group a glTF file wraps its content in) and
//   a node with the same name as its nearest selectable ancestor (the root a
//   modelling tool exports under the object's own group).
// - Lights, cameras, helpers, hidden nodes and empty instanced meshes are not.
// - A component root (the object, as opposed to its parts) is a node whose
//   userData.component is a string, or whose name the binding lists.
import type { Descriptor } from "../../shared/protocol";
import { titleCase } from "../descriptor";
import { sceneViews } from "./capture";
import type { Obj3D, SceneView } from "./types";

export const SCENE_TAG = "3d";

let componentNames = new Set<string>();

/** The binding's object names (from GET /index). */
export function setComponentNames(names: string[] | null | undefined): void {
  componentNames = new Set(names ?? []);
}

function shown(object: Obj3D): boolean {
  for (let node: Obj3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

function excluded(object: Obj3D): boolean {
  return Boolean(object.isLight || object.isCamera || object.isScene || /Helper$/.test(object.type) || (object.isInstancedMesh && object.count === 0));
}

function passThrough(object: Obj3D): boolean {
  return !object.isMesh && object.children.length === 1;
}

/** Selectable by itself, before the same-name rule (which needs the ancestors). */
function candidate(object: Obj3D): boolean {
  if (excluded(object) || !object.visible) return false;
  if (object.isMesh) return true;
  return object.name !== "" && !passThrough(object);
}

export function selectableParent(object: Obj3D): Obj3D | null {
  for (let node = object.parent; node && !node.isScene; node = node.parent) if (isSelectable(node)) return node;
  return null;
}

export function isSelectable(object: Obj3D): boolean {
  if (!candidate(object) || !shown(object)) return false;
  if (object.isMesh) return true;
  const parent = selectableParent(object);
  return !parent || parent.name !== object.name;
}

export function isComponentRoot(object: Obj3D): boolean {
  return isSelectable(object) && (typeof object.userData?.component === "string" || (object.name !== "" && componentNames.has(object.name)));
}

/** Selectable nodes directly below, looking through the ones that are not. */
export function selectableChildren(object: Obj3D): Obj3D[] {
  const out: Obj3D[] = [];
  const visit = (node: Obj3D) => {
    for (const child of node.children) {
      if (!child.visible || excluded(child)) continue;
      if (isSelectable(child)) out.push(child);
      else visit(child);
    }
  };
  visit(object);
  return out;
}

/** Selectable ancestors from the outermost down to the node itself. */
export function ancestry(object: Obj3D): Obj3D[] {
  const out: Obj3D[] = [];
  for (let node: Obj3D | null = object; node && !node.isScene; node = node.parent) if (node === object || isSelectable(node)) out.unshift(node);
  return out;
}

export function sceneOf(object: Obj3D): Obj3D | null {
  let node: Obj3D | null = object;
  while (node && !node.isScene) node = node.parent;
  return node;
}

export function nearestRoot(object: Obj3D): Obj3D | null {
  for (let node: Obj3D | null = object; node && !node.isScene; node = node.parent) if (isComponentRoot(node)) return node;
  return null;
}

export function outermostRoot(object: Obj3D): Obj3D | null {
  let found: Obj3D | null = null;
  for (let node: Obj3D | null = object; node && !node.isScene; node = node.parent) if (isComponentRoot(node)) found = node;
  return found;
}

/** The selectable node to treat a hit mesh as: itself, or its nearest selectable ancestor. */
export function selectableAt(object: Obj3D): Obj3D | null {
  return isSelectable(object) ? object : selectableParent(object);
}

/** The selectable child of `level` on the way down to `object`, or null when object is not under it. */
export function childContaining(level: Obj3D, object: Obj3D): Obj3D | null {
  let below: Obj3D | null = null;
  for (let node: Obj3D | null = object; node; node = node.parent) {
    if (node === level) return below;
    if (isSelectable(node)) below = node;
  }
  return null;
}

/**
 * What a plain click on a mesh selects: with a selection whose level (its
 * selectable parent) contains the mesh, the child of that level; otherwise the
 * outermost object, or the mesh when it belongs to none.
 */
export function clickTarget(mesh: Obj3D, selected: Obj3D | null): Obj3D | null {
  const level = selected ? selectableParent(selected) : null;
  if (level) {
    const child = childContaining(level, mesh);
    if (child) return child;
  }
  return outermostRoot(mesh) ?? selectableAt(mesh);
}

export function siblingOf(object: Obj3D, step: 1 | -1): Obj3D | null {
  const parent = selectableParent(object);
  const scene = sceneOf(object);
  const list = parent ? selectableChildren(parent) : scene ? selectableChildren(scene) : [];
  const at = list.indexOf(object);
  // Wraps at the ends, as among elements.
  if (at === -1 || list.length < 2) return null;
  return list[(at + step + list.length) % list.length];
}

/** The first node to go into from the canvas: the first object, or the first selectable node. */
export function firstNode(view: SceneView): Obj3D | null {
  const top = selectableChildren(view.scene);
  return top.find((node) => isComponentRoot(node)) ?? top[0] ?? null;
}

export function labelFor(object: Obj3D): string {
  const name = object.name || (object.isMesh ? `${object.type}${object.geometry?.type ? ` (${object.geometry.type.replace(/Geometry$/, "")})` : ""}` : object.type);
  if (isComponentRoot(object)) return titleCase(name.replace(/_/g, "-")) || name;
  const root = nearestRoot(object);
  return root ? `${titleCase(root.name.replace(/_/g, "-"))} › ${name}` : name;
}

// ---- descriptors ------------------------------------------------------------------------

export function isSceneDescriptor(descriptor: Descriptor | null | undefined): boolean {
  return Boolean(descriptor?.signature.tag.startsWith(`${SCENE_TAG}:`));
}

/** Every object root with this name in the scenes on screen, in scene order. */
export function rootsNamed(name: string): Obj3D[] {
  const out: Obj3D[] = [];
  for (const view of sceneViews()) {
    const stack = [view.scene];
    while (stack.length > 0) {
      const node = stack.shift()!;
      if (node.name === name && isComponentRoot(node)) out.push(node);
      stack.push(...node.children);
    }
  }
  return out;
}

const stepKey = (node: Obj3D) => node.name || null;
const sameStep = (node: Obj3D, key: string | null, type: string) => (key ? node.name === key : !node.name && node.type === type);

export function describe(object: Obj3D, storyId: string | null): Descriptor {
  const root = nearestRoot(object);
  const occurrence = root ? Math.max(0, rootsNamed(root.name).indexOf(root)) : 0;
  const chain = ancestry(object);
  const start = root ? chain.indexOf(root) + 1 : 0;
  const path: Descriptor["path"] = [];
  for (let i = start; i < chain.length; i += 1) {
    const node = chain[i];
    const parent = i > 0 ? chain[i - 1] : sceneOf(node);
    const siblings = parent ? selectableChildren(parent).filter((s) => sameStep(s, stepKey(node), node.type)) : [node];
    path.push({ tag: `${SCENE_TAG}:${node.type}`, key: stepKey(node), index: Math.max(0, siblings.indexOf(node)) });
  }
  return {
    storyId,
    anchor: { component: root?.name ?? null, variant: null, occurrence },
    path,
    signature: { tag: `${SCENE_TAG}:${object.type}`, classes: [] },
    label: labelFor(object),
  };
}

export function resolve(descriptor: Descriptor): { node: Obj3D; view: SceneView } | null {
  const views = sceneViews();
  let base: Obj3D | null = null;
  if (descriptor.anchor.component) base = rootsNamed(descriptor.anchor.component)[descriptor.anchor.occurrence] ?? null;
  else base = views[0]?.scene ?? null;
  if (!base) return null;
  let current = base;
  for (const step of descriptor.path) {
    const type = step.tag.slice(SCENE_TAG.length + 1);
    const next = selectableChildren(current).filter((node) => sameStep(node, step.key, type))[step.index];
    if (!next) return null;
    current = next;
  }
  if (`${SCENE_TAG}:${current.type}` !== descriptor.signature.tag) return null;
  const scene = sceneOf(current);
  const view = views.find((v) => v.scene === scene) ?? null;
  return view ? { node: current, view } : null;
}

/** Where a node is in the world: the translation of its world matrix (three.js keeps it in elements 12–14). */
export function worldPosition(object: Obj3D): [number, number, number] | null {
  const elements = (object.matrixWorld as { elements?: ArrayLike<number> } | null)?.elements;
  if (!elements || elements.length < 16) return null;
  return [elements[12], elements[13], elements[14]];
}

export function pathText(object: Obj3D): string {
  return ["canvas", ...ancestry(object).map((node) => stepKey(node) ?? node.type)].join(" › ");
}
