// Hit-testing a scene: a ray from the rendering camera through the pointer,
// tested by each mesh's own raycast() — the same mathematics as three's
// Raycaster, without importing three. Vectors are made with the scene's own
// Vector3 class (taken from the camera's position); the ray is React Three
// Fiber's Ray class when there is one, otherwise a small object with the
// methods three's raycast() calls on it.
import { rayConstructorOf } from "./capture";
import type { Obj3D, RayHit, SceneView, Vec3 } from "./types";

type VecClass = new (x?: number, y?: number, z?: number) => Vec3;

const vectorClass = (view: SceneView): VecClass => view.camera.position.constructor as VecClass;

/** The members of three's Ray that Mesh, InstancedMesh, Sprite and Line raycast() use. */
function fallbackRay(origin: Vec3, direction: Vec3, V: VecClass) {
  const edge1 = new V();
  const edge2 = new V();
  const normal = new V();
  const diff = new V();
  return {
    origin,
    direction,
    at(t: number, target: Vec3) {
      return target.copy(origin).addScaledVector(direction, t);
    },
    distanceSqToPoint(point: Vec3) {
      const along = diff.subVectors(point, origin).dot(direction);
      if (along < 0) return origin.distanceToSquared(point);
      return diff.copy(origin).addScaledVector(direction, along).distanceToSquared(point);
    },
    intersectsSphere(sphere: { center: Vec3; radius: number }) {
      return this.distanceSqToPoint(sphere.center) <= sphere.radius * sphere.radius;
    },
    // Möller–Trumbore, as three's Ray.intersectTriangle.
    intersectTriangle(a: Vec3, b: Vec3, c: Vec3, backfaceCulling: boolean, target: Vec3) {
      edge1.subVectors(b, a);
      edge2.subVectors(c, a);
      normal.crossVectors(edge1, edge2);
      let DdN = direction.dot(normal);
      let sign: number;
      if (DdN > 0) {
        if (backfaceCulling) return null;
        sign = 1;
      } else if (DdN < 0) {
        sign = -1;
        DdN = -DdN;
      } else return null;
      diff.subVectors(origin, a);
      const DdQxE2 = sign * direction.dot(edge2.crossVectors(diff, edge2));
      if (DdQxE2 < 0) return null;
      const DdE1xQ = sign * direction.dot(edge1.cross(diff));
      if (DdE1xQ < 0 || DdQxE2 + DdE1xQ > DdN) return null;
      const QdN = -sign * diff.dot(normal);
      if (QdN < 0) return null;
      return this.at(QdN / DdN, target);
    },
  };
}

/** A ray from the view's camera through a point of the page (client coordinates). */
export function rayThrough(view: SceneView, x: number, y: number): { origin: Vec3; direction: Vec3 } | null {
  const rect = view.canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  const nx = ((x - rect.left) / rect.width) * 2 - 1;
  const ny = -(((y - rect.top) / rect.height) * 2 - 1);
  const V = vectorClass(view);
  const camera = view.camera;
  const origin = new V();
  const direction = new V();
  if (camera.isOrthographicCamera) {
    const near = camera.near ?? 0.1;
    const far = camera.far ?? 2000;
    origin.set(nx, ny, (near + far) / (near - far)).unproject(camera);
    direction.set(0, 0, -1).transformDirection(camera.matrixWorld);
  } else {
    origin.setFromMatrixPosition(camera.matrixWorld);
    direction.set(nx, ny, 0.5).unproject(camera).sub(origin).normalize();
  }
  return { origin, direction };
}

function visible(object: Obj3D): boolean {
  return object.visible;
}

/** The nearest mesh under a point of the page, or null. Never changes the scene. */
export function meshAt(view: SceneView, x: number, y: number): RayHit | null {
  const through = rayThrough(view, x, y);
  if (!through) return null;
  const V = vectorClass(view);
  const Ray = rayConstructorOf(view);
  const ray = Ray ? new Ray(through.origin, through.direction) : fallbackRay(through.origin, through.direction, V);
  const camera = view.camera;
  const raycaster = {
    ray,
    near: 0,
    far: Infinity,
    camera,
    layers: (camera as unknown as { layers: unknown }).layers,
    params: { Mesh: {}, Line: { threshold: 1 }, LOD: {}, Points: { threshold: 1 }, Sprite: {} },
  };
  const hits: RayHit[] = [];
  const stack: Obj3D[] = [view.scene];
  while (stack.length > 0) {
    const object = stack.pop()!;
    if (!visible(object)) continue;
    if (object.isMesh && typeof object.raycast === "function" && object.layers.test(raycaster.layers) && !(object.isInstancedMesh && object.count === 0)) {
      try {
        object.raycast(raycaster, hits);
      } catch {
        // A mesh whose raycast needs more than the ray offers is not pickable; the rest still are.
      }
    }
    stack.push(...object.children);
  }
  hits.sort((a, b) => a.distance - b.distance);
  return hits.find((hit) => hit.object.isMesh && !hit.object.userData?.codeLayerIgnore) ?? null;
}
