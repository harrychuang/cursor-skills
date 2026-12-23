// The inspector's description of a selected scene node: an ElementTrace with
// no CSS rows and a `scene` part. The token of a material comes from its name
// through the binding's rule; its value and line from the binding's palette.
// The color on screen is reported beside it, never instead of it.
import type { Descriptor, ElementTrace, IndexJson, SceneMaterialInfo, SceneTrace } from "../../shared/protocol";
import { ancestry, isComponentRoot, labelFor, nearestRoot, pathText } from "./model";
import type { SceneTarget } from "./target";
import type { Color, Material, Obj3D } from "./types";

const MAX_MATERIALS = 12;

function hexOf(color: Color | undefined): string | null {
  if (!color || typeof color.getHexString !== "function") return null;
  return `#${color.getHexString().toUpperCase()}`;
}

/** #RGB and #RRGGBB in one form, for comparing (alpha is ignored). */
function normalizeHex(value: string): string {
  const hex = value.replace(/^#/, "").toUpperCase();
  const full = hex.length === 3 || hex.length === 4 ? hex.slice(0, 3).split("").map((c) => c + c).join("") : hex.slice(0, 6);
  return `#${full}`;
}

function trianglesOf(mesh: Obj3D): number {
  const geometry = mesh.geometry;
  if (!geometry) return 0;
  const count = geometry.index ? geometry.index.count : geometry.attributes.position?.count ?? 0;
  return Math.floor(count / 3) * (mesh.isInstancedMesh ? mesh.count ?? 1 : 1);
}

const round = (value: number, digits = 3) => Number(value.toFixed(digits));

export type SceneTraceMeta = { storyId: string | null; storyTitle: string | null; storyName: string | null; traceId: string; descriptor: Descriptor };

export function traceSceneNode(target: SceneTarget, index: IndexJson | null, meta: SceneTraceMeta): ElementTrace {
  const started = performance.now();
  const node = target.node;
  const sceneIndex = index?.scene ?? null;
  let rule: RegExp | null = null;
  try {
    rule = sceneIndex?.materialToken ? new RegExp(sceneIndex.materialToken) : null;
  } catch {
    rule = null;
  }
  const palette = new Map((sceneIndex?.palette.entries ?? []).map((entry) => [entry.name, entry]));

  const meshes: Obj3D[] = [];
  const stack = [node];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (!current.visible) continue;
    if (current.isMesh) meshes.push(current);
    stack.push(...current.children);
  }
  // Loaders and stories often give every mesh its own copy of a material: copies
  // that look the same (name, type, color, opacity) are one row.
  const byMaterial = new Map<string, { material: Material; usedBy: string[] }>();
  for (const mesh of meshes) {
    const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of list) {
      const key = material.name ? `${material.name}|${material.type}|${hexOf(material.color) ?? ""}|${material.opacity ?? 1}` : material.uuid;
      const entry = byMaterial.get(key) ?? { material, usedBy: [] };
      if (mesh.name && !entry.usedBy.includes(mesh.name)) entry.usedBy.push(mesh.name);
      byMaterial.set(key, entry);
    }
  }
  const materials: SceneMaterialInfo[] = [...byMaterial.values()].slice(0, MAX_MATERIALS).map(({ material, usedBy }) => {
    const token = rule ? rule.exec(material.name)?.[1] ?? null : null;
    const entry = token ? palette.get(token) ?? null : null;
    const shown = hexOf(material.color);
    const emissive = material.emissive && material.emissive.r + material.emissive.g + material.emissive.b > 0 ? hexOf(material.emissive) : null;
    return {
      name: material.name,
      type: material.type,
      token,
      tokenValue: entry?.value ?? null,
      tokenFile: entry ? sceneIndex?.palette.file ?? null : null,
      tokenLine: entry?.line ?? null,
      shown,
      differs: Boolean(entry && shown && normalizeHex(entry.value) !== normalizeHex(shown)),
      roughness: typeof material.roughness === "number" ? round(material.roughness, 2) : null,
      metalness: typeof material.metalness === "number" ? round(material.metalness, 2) : null,
      opacity: round(material.opacity ?? 1, 2),
      transparent: Boolean(material.transparent),
      emissive,
      usedBy,
    };
  });

  const root = nearestRoot(node);
  const rect = target.geometry();
  const canvasRect = target.view.canvas.getBoundingClientRect();
  const degrees = (radians: number) => round((radians * 180) / Math.PI, 1);
  const scene: SceneTrace = {
    engine: "three",
    type: node.type,
    name: node.name,
    component: root?.name ?? null,
    part: root && root !== node ? node.name || null : null,
    path: ancestry(node).map(labelFor),
    dimensions: (target.dimensions()?.map((value) => round(value)) as [number, number, number] | undefined) ?? null,
    units: sceneIndex?.units ?? null,
    meshes: meshes.length,
    triangles: meshes.reduce((sum, mesh) => sum + trianglesOf(mesh), 0),
    position: [round(node.position.x), round(node.position.y), round(node.position.z)],
    rotation: [degrees(node.rotation.x), degrees(node.rotation.y), degrees(node.rotation.z)],
    scale: [round(node.scale.x), round(node.scale.y), round(node.scale.z)],
    materials,
    moreMaterials: Math.max(0, byMaterial.size - MAX_MATERIALS),
    canvas: { width: Math.round(canvasRect.width), height: Math.round(canvasRect.height), camera: target.view.camera.type },
    problems: sceneIndex?.problems ?? [],
  };
  return {
    traceId: meta.traceId,
    indexRevision: index?.revision ?? "",
    storyId: meta.storyId,
    storyTitle: meta.storyTitle,
    storyName: meta.storyName,
    descriptor: meta.descriptor,
    label: labelFor(node),
    componentId: root?.name ?? (isComponentRoot(node) ? node.name : null),
    variant: null,
    size: { width: Math.round(rect?.width ?? 0), height: Math.round(rect?.height ?? 0) },
    pathText: pathText(node),
    writingMode: "horizontal-tb",
    direction: "ltr",
    ownRule: null,
    durationMs: Math.round((performance.now() - started) * 10) / 10,
    rows: [],
    scene,
  };
}
