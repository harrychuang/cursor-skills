// A selected or hovered scene node, as the overlay draws it: the screen
// rectangle of its world-space bounding box, projected with the camera that
// renders it, clipped to the canvas. Computed again on every frame, so the
// outline follows the node while it moves. Reading matrices never changes them.
import type { BoxGeometry } from "../overlay";
import type { Obj3D, SceneView, Vec3 } from "./types";

type VecClass = new (x?: number, y?: number, z?: number) => Vec3;

function meshesUnder(object: Obj3D): Obj3D[] {
  const out: Obj3D[] = [];
  const stack = [object];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (!node.visible) continue;
    if (node.isMesh && node.geometry && !(node.isInstancedMesh && node.count === 0)) out.push(node);
    stack.push(...node.children);
  }
  return out;
}

/** World-space corners of the meshes' local bounding boxes. */
function corners(object: Obj3D, V: VecClass): Vec3[] {
  const out: Vec3[] = [];
  for (const mesh of meshesUnder(object)) {
    const geometry = mesh.geometry!;
    if (!geometry.boundingBox) {
      try {
        geometry.computeBoundingBox();
      } catch {
        continue;
      }
    }
    const box = geometry.boundingBox;
    if (!box) continue;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) out.push(new V(x, y, z).applyMatrix4(mesh.matrixWorld));
  }
  return out;
}

export class SceneTarget {
  constructor(
    readonly node: Obj3D,
    readonly view: SceneView,
  ) {}

  private get V(): VecClass {
    return this.view.camera.position.constructor as VecClass;
  }

  /** Still in the scene that is drawn, on a canvas in the document. */
  get isConnected(): boolean {
    if (!this.view.canvas.isConnected) return false;
    for (let node: Obj3D | null = this.node; node; node = node.parent) if (node === this.view.scene) return true;
    return false;
  }

  /** World-space size along x, y and z; null for a node with no geometry under it. */
  dimensions(): [number, number, number] | null {
    const points = corners(this.node, this.V);
    if (points.length === 0) return null;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const p of points) {
      [p.x, p.y, p.z].forEach((value, i) => {
        min[i] = Math.min(min[i], value);
        max[i] = Math.max(max[i], value);
      });
    }
    return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  }

  /** The outline on the page, clipped to the canvas; null when nothing of it is on screen. */
  geometry(): BoxGeometry | null {
    if (!this.isConnected) return null;
    const canvas = this.view.canvas.getBoundingClientRect();
    const camera = this.view.camera;
    const points = corners(this.node, this.V);
    if (points.length === 0 || canvas.width === 0) return null;
    const near = camera.near ?? 0.1;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    let behind = false;
    for (const world of points) {
      if (camera.matrixWorldInverse && !camera.isOrthographicCamera && world.clone().applyMatrix4(camera.matrixWorldInverse).z > -near) {
        behind = true;
        break;
      }
      const p = world.clone().project(camera);
      const x = canvas.left + ((p.x + 1) / 2) * canvas.width;
      const y = canvas.top + ((1 - p.y) / 2) * canvas.height;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (behind) [left, top, right, bottom] = [canvas.left, canvas.top, canvas.right, canvas.bottom];
    left = Math.max(left, canvas.left);
    top = Math.max(top, canvas.top);
    right = Math.min(right, canvas.right);
    bottom = Math.min(bottom, canvas.bottom);
    if (right - left < 1 || bottom - top < 1) return null;
    return { left, top, width: right - left, height: bottom - top, transform: null };
  }

  getBoundingClientRect(): DOMRect | null {
    const g = this.geometry();
    return g ? new DOMRect(g.left, g.top, g.width, g.height) : null;
  }
}
