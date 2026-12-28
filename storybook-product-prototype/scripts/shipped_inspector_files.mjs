// Which Prototype Inspector files a project left as the skill shipped them.
// `install_prototype_inspector.mjs --upgrade` replaces those without asking;
// a file whose hash is not listed here holds project changes.
import { createHash } from "node:crypto";

// The prefix the installer writes for a color it does not bind to the project.
export const unboundPrefix = "pi-unbound";

// A project's own token prefix (written by --token-prefix, or by the
// storybook-template's init script), line endings, a byte order mark and blank
// lines at the end of the file are not project changes.
export function normalizeShipped(text) {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\s*$/, "\n")
    .replaceAll(`--${unboundPrefix}-`, "--sbt-")
    .replace(/--(?!pi-)[a-z][a-z0-9-]*?-(?=(?:ref|sys|comp)-)/g, "--sbt-");
}

export function hashShipped(text) {
  return createHash("sha256").update(normalizeShipped(text)).digest("hex");
}

// Every version shipped in assets/prototype-inspector/ and in the
// design-system-to-storybook storybook-template, by the date it first shipped.
export const shippedInspectorHashes = {
  "flow-canvas-geometry.js": [
    "d0470f9d40600d544b56a611d550caa202f96bf6913318184e07acc6f217013e", // 2026-12-23
    "38d08ad0dac1fee356d6e2a770515ca480bfa9c81ef987b2b0f8d3413e7a4e15", // 2026-12-28
  ],
  "flow-canvas-hmr.js": [
    "a20f73a9a74ffba77c1ce958de6099fad7a71b175c53ccd7a439932cf771fdda", // 2026-12-23
  ],
  "flow-canvas.css": [
    "42a0f92b8be72772b8490646c9b4c53a7c41d6a63fb36b1cb6ed1566bc3b0475", // 2026-12-23
    "0dada6d730926e3f02173d6e6b4dbcef5856c397f32cc678e75e7a2360b73e91", // 2026-12-28
  ],
  "flow-canvas.js": [
    "e1cdb906535af54fee3498e087755d813c310ce74969c070271ad18e3ee2b841", // 2026-12-23
    "3896c95e995e55315e5f0003763962d202258151a14f233c6cce362f901d48e7", // 2026-12-27
    "7019f2115df27cb001dea83f3652d213c7de5bbbd7842e1efa8625bdd9076d17", // 2026-12-28
  ],
  "flow-snapshot-cache.js": [
    "315640797e7a00625586ac947c7644a95728cec94f15753420135022aff9e007", // 2026-12-23
  ],
  "flow-snapshot.js": [
    "587d1b47801f5dcce8adf861a0786771df971d2c39e4d99c697903617a87d4e8", // 2026-12-23
    "4bd063443602f18a4666225a41f60800da8264724cd6c30ed404f19ede311978", // 2026-12-27
  ],
  "manager.js": [
    "dd98d739fd964ae0e8511bde9f71c9bdb67fe38b87936e54444e935bd6d6823f", // 2026-08-21
    "622a2ce651063d07739655b6d25b40d05ab264a5897e20f184152dca77811cee", // 2026-12-23
    "9edc054359c36f90716e4b381be14b41def5b54a99425ff649905e341788ef55", // 2026-12-25
  ],
  "preset.js": [
    "22a59044b41b7d855f5884615108012457e34a3b8827d37fa4713885501206bd", // 2026-08-21
  ],
  "preview.js": [
    "d87c4577907a31f7285e7928cb2512126731d7beca4c1d471ae3a8fb658197ce", // 2026-08-21
    "e238e0286e6e37f11a12c06f9f8c790bbbe273b676590663afaa782df5d0469a", // 2026-08-21
    "6730866243dcf5fa835bfd8d3852ee23786f1b479e0c383c778c357d2c0eb6ae", // 2026-12-23
    "a87b7d74dc92570f050c96d325150586d57e61d10ef65f7acc302d86caa4d023", // 2026-12-27
  ],
  "prototype-inspector.css": [
    "141b5fa482b2b4162501829213ffefd0932463ba629eb691fea444fd915ac4b1", // 2026-08-21
    "24870812d80e5a51e0bc8777018e9dcfc22d87ec1a9fafb48d6e20b47dcad345", // 2026-08-21
    "f1381047672289eeca494a8b593c5bca0a72bb7141f33567d278e61854ca8f6e", // 2026-12-23
  ],
};
