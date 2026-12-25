// The Code Layer dev API as a plain (req, res) handler, independent of Vite so
// it can be tested on a bare node:http server. The Vite plugin mounts it.
import crypto from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { ApiError, SCHEMA_VERSION } from "../shared/api-contract.mjs";
import { loadConfig } from "./config.mjs";
import { loadPostcss } from "./css-source.mjs";
import { guardRequest } from "./guard.mjs";
import { readJsonBody, sendError, sendJson } from "./http.mjs";
import { createIndexCache, createSceneOnlyIndexCache, serializeIndex } from "./index-builder.mjs";
import { isInside } from "./paths.mjs";
import { patcherSelfTest } from "./self-test.mjs";

export const ADDON_VERSION = JSON.parse(
  fs.readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"),
).version;

/**
 * A fingerprint of the code the manager page runs (manager entry, manager/,
 * shared/). A page that loaded an older build keeps running it until it is
 * reloaded; with this it can tell.
 */
function managerBuild() {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const hash = crypto.createHash("sha256");
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      const full = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) hash.update(`${full.slice(root.length)}\0`).update(fs.readFileSync(full)).update("\0");
    }
  };
  try {
    for (const part of ["manager", "shared"]) walk(`${root}${part}`);
    hash.update(fs.readFileSync(`${root}manager.tsx`));
    return hash.digest("hex").slice(0, 16);
  } catch {
    return null;
  }
}

const defaultLog = {
  info: (message) => console.log(`[code-layer] ${message}`),
  warn: (message) => console.warn(`[code-layer] ${message}`),
  error: (message) => console.error(`[code-layer] ${message}`),
};

/**
 * servedRoots: directories the dev server may serve files from. The state
 * directory must be outside all of them.
 * notifyChanged(absPaths): ask the watcher to re-announce written files.
 * extend(app): lets later modules (the transaction) add routes and state.
 * graph: { imports(absPath) → absolute paths it imports, or null when not loaded }, the dev
 * server's module graph (swaps follow it from a story's file), and { locate(position) }, where a
 * position in a running module is in its source (component variants); null on a bare server.
 */
export async function createApp({ projectRoot, configFile, servedRoots = [projectRoot], log = defaultLog, notifyChanged = () => {}, extend = null, postcss: injectedPostcss = null, graph = null }) {
  const session = crypto.randomBytes(32).toString("base64url");
  // Not a secret: lets a page notice that the dev server it talks to is no longer the one it loaded from.
  const instance = crypto.randomBytes(6).toString("base64url");
  const build = managerBuild();
  const readOnlyReasons = [];
  let config = null;
  let postcss = injectedPostcss;
  let indexCache = null;

  try {
    config = loadConfig({ projectRoot, configFile });
  } catch (error) {
    readOnlyReasons.push({ code: "config-invalid", message: `${configFile}: ${error.message}` });
  }
  if (config && !config.tokens) {
    // A scene-only binding: no CSS to parse or write, so no PostCSS and no token engine.
    // With scene.write, 3D objects still change through AI runs; with scene.swap, placed objects can be swapped (write-routes.mjs).
    readOnlyReasons.push({
      code: "no-token-system",
      message: config.scene?.write || config.scene?.swap
        ? `The binding has no token system: CSS tokens cannot be edited here; 3D objects change only through ${[config.scene.write ? "AI requests" : null, config.scene.swap ? "swaps" : null].filter(Boolean).join(" and ")}.`
        : "The binding has no token system: CSS tokens cannot be edited here; 3D objects are inspected read-only.",
    });
    if (servedRoots.some((root) => root && isInside(root, config.stateDir))) {
      readOnlyReasons.push({ code: "state-dir-served", message: `State directory ${config.stateDir} is inside a directory the dev server serves.` });
    }
    indexCache = createSceneOnlyIndexCache({ config });
  } else if (config) {
    if (!postcss) {
      try {
        postcss = loadPostcss(projectRoot);
      } catch (error) {
        readOnlyReasons.push({ code: "postcss-unavailable", message: error.message });
      }
    }
    if (servedRoots.some((root) => root && isInside(root, config.stateDir))) {
      readOnlyReasons.push({ code: "state-dir-served", message: `State directory ${config.stateDir} is inside a directory the dev server serves.` });
    }
    if (postcss) {
      const selfTest = patcherSelfTest(postcss);
      if (!selfTest.ok) readOnlyReasons.push({ code: "patcher-self-test-failed", message: selfTest.message });
      indexCache = createIndexCache({ config, postcss });
    }
  }

  const routes = new Map();
  const app = {
    session,
    projectRoot,
    configFile,
    log,
    notifyChanged,
    graph,
    get config() {
      return config;
    },
    get postcss() {
      return postcss;
    },
    get indexCache() {
      return indexCache;
    },
    readOnlyReasons,
    engine: null,
    /** App-level reasons plus the write engine's (lock, recovery, failed rollback). */
    allReadOnly() {
      return [...readOnlyReasons, ...(app.engine?.readOnly ?? [])];
    },
    routes,
    capabilities: { write: false },
    /** Without a write engine (read-only from the start, or a scene-only binding): the same shape, with nothing in it. */
    stateExtras: (_index) => ({
      write: false,
      readOnlyReasons: [],
      writableSet: { files: 0, unwritable: [] },
      pendingDocs: [],
      postApply: { commands: [], refused: [], running: false, last: null },
      governance: { componentSpecsDir: null, drift: null },
      undoStack: [],
      agentRunId: null,
      baseline: null,
    }),
    requireIndex() {
      if (!indexCache) throw new ApiError("read-only", "Code Layer is not configured.", { reasons: readOnlyReasons });
      return indexCache.get();
    },
    async handle(req, res) {
      try {
        guardRequest(req, { session });
        const pathname = (req.url ?? "/").split("?")[0] || "/";
        const route = routes.get(`${req.method} ${pathname}`) ?? matchParam(routes, req.method, pathname);
        if (!route) throw new ApiError("not-found", `No route ${req.method} ${pathname}`);
        const limit = route.bodyLimit ?? config?.limits.maxOtherBodyBytes ?? 16384;
        const body = req.method === "POST" ? await readJsonBody(req, limit) : undefined;
        const result = await route.handler({ req, body, params: route.params ?? {} });
        sendJson(res, 200, result);
      } catch (error) {
        if (!(error instanceof ApiError)) log.error(error?.stack ?? String(error));
        sendError(res, error);
      }
    },
  };

  routes.set("GET /session", {
    handler: () => ({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      projectId: config?.projectId ?? null,
      version: ADDON_VERSION,
      session,
      instance,
      build,
      capabilities: app.capabilities,
      limits: config?.limits ?? null,
      readOnly: app.allReadOnly().length > 0,
    }),
  });
  routes.set("GET /index", {
    handler: () => ({ ok: true, ...serializeIndex(app.requireIndex(), config) }),
  });
  routes.set("GET /state", {
    handler: () => {
      const index = indexCache ? indexCache.get() : null;
      return {
        ok: true,
        instance,
        readOnly: { active: app.allReadOnly().length > 0, reasons: app.allReadOnly() },
        revision: index?.revision ?? null,
        tokenEditing: index?.tokenIndex.tokenEditing ?? null,
        mirrors: index?.tokenIndex.mirrors ?? [],
        ...app.stateExtras(index),
      };
    },
  });

  if (extend) await extend(app);
  return app;
}

function matchParam(routes, method, pathname) {
  for (const [key, route] of routes) {
    const [routeMethod, pattern] = key.split(" ");
    if (routeMethod !== method || !pattern.includes(":")) continue;
    const want = pattern.split("/");
    const got = pathname.split("/");
    if (want.length !== got.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < want.length; i += 1) {
      if (want[i].startsWith(":")) params[want[i].slice(1)] = decodeURIComponent(got[i]);
      else if (want[i] !== got[i]) ok = false;
    }
    if (ok) return { ...route, params };
  }
  return null;
}
