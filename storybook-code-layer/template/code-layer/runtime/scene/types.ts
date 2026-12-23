// The parts of three.js the runtime reads, as structural types. The template
// never imports three: it is installed into projects that do not have it, and in
// those that do, the objects come from the project's own copy at run time.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
  set(x: number, y: number, z: number): Vec3;
  clone(): Vec3;
  copy(v: Vec3): Vec3;
  sub(v: Vec3): Vec3;
  subVectors(a: Vec3, b: Vec3): Vec3;
  crossVectors(a: Vec3, b: Vec3): Vec3;
  cross(v: Vec3): Vec3;
  addScaledVector(v: Vec3, s: number): Vec3;
  dot(v: Vec3): number;
  normalize(): Vec3;
  distanceTo(v: Vec3): number;
  distanceToSquared(v: Vec3): number;
  applyMatrix4(m: unknown): Vec3;
  project(camera: Obj3D): Vec3;
  unproject(camera: Obj3D): Vec3;
  setFromMatrixPosition(m: unknown): Vec3;
  transformDirection(m: unknown): Vec3;
}

export interface Color {
  isColor?: boolean;
  r: number;
  g: number;
  b: number;
  getHexString(): string;
}

export interface Material {
  uuid: string;
  name: string;
  type: string;
  color?: Color;
  emissive?: Color;
  roughness?: number;
  metalness?: number;
  opacity: number;
  transparent: boolean;
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

export interface Geometry {
  type: string;
  index: { count: number } | null;
  attributes: { position?: { count: number } };
  boundingBox: Box | null;
  computeBoundingBox(): void;
}

export interface Obj3D {
  uuid: string;
  name: string;
  type: string;
  parent: Obj3D | null;
  children: Obj3D[];
  visible: boolean;
  userData: Record<string, unknown>;
  layers: { test(layers: unknown): boolean };
  matrixWorld: unknown;
  matrixWorldInverse?: unknown;
  position: Vec3;
  rotation: { x: number; y: number; z: number };
  scale: Vec3;
  isScene?: boolean;
  isMesh?: boolean;
  isInstancedMesh?: boolean;
  isLight?: boolean;
  isCamera?: boolean;
  isPerspectiveCamera?: boolean;
  isOrthographicCamera?: boolean;
  near?: number;
  far?: number;
  count?: number;
  geometry?: Geometry;
  material?: Material | Material[];
  raycast?: (raycaster: unknown, hits: RayHit[]) => void;
  /** React Three Fiber's instance data on objects it manages. */
  __r3f?: { root?: { getState?: () => R3fState } };
}

export interface RayHit {
  object: Obj3D;
  distance: number;
}

export interface R3fState {
  scene: Obj3D;
  camera: Obj3D;
  gl: Renderer;
  raycaster?: { ray?: { constructor: new (origin?: Vec3, direction?: Vec3) => unknown } };
}

export interface Renderer {
  domElement: HTMLCanvasElement;
  render: (scene: Obj3D, camera: Obj3D) => unknown;
  isWebGLRenderer?: boolean;
}

/** A scene as it is drawn: what is rendered, from where, onto which canvas. */
export interface SceneView {
  scene: Obj3D;
  camera: Obj3D;
  canvas: HTMLCanvasElement;
  /** true when React Three Fiber manages the scene. */
  r3f: boolean;
}
