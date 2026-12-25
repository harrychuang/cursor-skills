// Vite plugin that mounts the Code Layer dev API. Dev server only: `apply:
// "serve"`, no build hooks, and configureServer re-checks the command.
import crypto from "node:crypto";
import fs from "node:fs";
import { SourceMap } from "node:module";
import path from "node:path";

import { API_BASE } from "../shared/api-contract.mjs";
import { createApp } from "./app.mjs";
import { configPathFor } from "./config.mjs";

const MAX_BUILDS = 200;

/**
 * What a script file held at each hot update (since 1.17.0). One save can arrive as two updates a few milliseconds
 * apart (the file watcher's and the one announced after a write): the page keeps the first time, the module graph
 * the second, and the text is the same.
 */
export function createBuilds() {
  const files = new Map();
  const at = (file, time) => files.get(file)?.findLast((build) => build.time <= time)?.hash ?? null;
  return {
    record({ file, timestamp }) {
      if (!/\.[cm]?[jt]sx?$/.test(file)) return;
      try {
        const hash = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
        const builds = files.get(file) ?? [];
        builds.push({ time: timestamp, hash });
        files.set(file, builds.slice(-MAX_BUILDS));
      } catch {
        // A file that is gone has no module to point at.
      }
    },
    same: (file, one, other) => at(file, one) !== null && at(file, one) === at(file, other),
  };
}

/**
 * Component variants (since 1.17.0): where a position in a module the browser runs is in its source, by the
 * module's own source map. { file, line (from 1), column (from 0), source } or { file, outdated: true } or null.
 */
export function locator(server, builds = null) {
  return async ({ url, line, column }) => {
    const environment = server.environments?.client;
    const moduleGraph = environment?.moduleGraph ?? server.moduleGraph;
    const parsed = (() => {
      try {
        return new URL(url, "http://localhost");
      } catch {
        return null;
      }
    })();
    if (!parsed || !moduleGraph?.getModuleByUrl) return null;
    const stamp = Number(parsed.searchParams.get("t") ?? 0);
    parsed.searchParams.delete("t");
    const base = server.config.base?.startsWith("/") ? server.config.base : "/";
    const pathname = decodeURI(parsed.pathname);
    const wanted = `${pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname}${parsed.searchParams.size ? `?${parsed.searchParams}` : ""}`;
    const module = await moduleGraph.getModuleByUrl(wanted);
    if (!module?.file) return null;
    // The page rendered with an older build of this module than the server has: its positions belong to the older text.
    const latest = module.lastHMRTimestamp ?? 0;
    if (stamp !== latest && !builds?.same(module.file, stamp, latest)) return { file: module.file, outdated: true };
    const result = module.transformResult ?? (await (environment?.transformRequest ? environment.transformRequest(wanted) : server.transformRequest(wanted)));
    const map = result?.map;
    if (!map || !map.mappings) return null;
    const entry = new SourceMap(typeof map === "string" ? JSON.parse(map) : map).findEntry(line - 1, column - 1);
    if (entry?.originalLine === undefined) return null;
    const at = (map.sources ?? []).indexOf(entry.originalSource);
    return { file: module.file, line: entry.originalLine + 1, column: entry.originalColumn, source: map.sourcesContent?.[at === -1 ? 0 : at] ?? null };
  };
}

export function createCodeLayerPlugin({ configDir, extend = null }) {
  const projectRoot = path.dirname(configDir);
  const builds = createBuilds();
  return {
    name: "storybook-code-layer",
    apply: "serve",
    // Only remembers; which modules update is left as it is. Vite 6 and later call the first, earlier ones the second.
    hotUpdate(update) {
      if (!this.environment || this.environment.name === "client") builds.record(update);
    },
    handleHotUpdate(update) {
      builds.record(update);
    },
    async configureServer(server) {
      if (server.config.command !== "serve") return;
      const logger = server.config.logger;
      const log = {
        info: (message) => logger.info(`[code-layer] ${message}`, { timestamp: true }),
        warn: (message) => logger.warn(`[code-layer] ${message}`, { timestamp: true }),
        error: (message) => logger.error(`[code-layer] ${message}`, { timestamp: true }),
      };
      const realRoot = (dir) => {
        try {
          return fs.realpathSync(dir);
        } catch {
          return dir;
        }
      };
      const servedRoots = [server.config.root, ...(server.config.server?.fs?.allow ?? [])].filter(Boolean).map(realRoot);
      const app = await createApp({
        projectRoot,
        configFile: configPathFor(configDir),
        servedRoots,
        log,
        notifyChanged: (files) => {
          for (const file of files) server.watcher.emit("change", file);
        },
        // Swaps follow what a story imports: the client environment's module graph (Vite 6+), else the old one.
        graph: {
          imports(file) {
            const moduleGraph = server.environments?.client?.moduleGraph ?? server.moduleGraph;
            const modules = moduleGraph?.getModulesByFile?.(file);
            if (!modules || modules.size === 0) return null;
            const out = new Set();
            for (const module of modules) for (const dep of module.importedModules ?? []) if (dep.file) out.add(dep.file);
            return [...out];
          },
          locate: locator(server, builds),
        },
        extend,
      });
      server.middlewares.use(API_BASE, (req, res) => {
        void app.handle(req, res);
      });
      const reasons = app.readOnlyReasons.filter((r) => r.code !== "no-token-system");
      if (reasons.length > 0) {
        log.warn(`read-only: ${app.readOnlyReasons.map((r) => `${r.code} (${r.message})`).join("; ")}`);
      } else if (app.readOnlyReasons.length > 0) {
        // A scene-only binding is read-only by design, not because something is wrong.
        const scene = app.config?.scene;
        const writes = [scene?.write ? "3D edits through AI requests" : null, scene?.swap ? "object swaps" : null].filter(Boolean);
        log.info(`ready at ${API_BASE} (3D inspection; ${writes.length ? `${writes.join(", ")}; no CSS writes` : "read-only"}: the binding has no token system)`);
      } else {
        // A binding with tokens and 3D writes (1.11.0) also names the 3D writes it has.
        const scene = app.config?.scene;
        const writes3d = [scene?.write ? "AI requests" : null, scene?.swap ? "object swaps" : null].filter(Boolean);
        log.info(`ready at ${API_BASE} (writes ${app.capabilities.write ? "enabled" : "disabled"}${writes3d.length ? `; 3D: ${writes3d.join(", ")}` : ""})`);
      }
    },
  };
}
