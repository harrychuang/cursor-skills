// Vite plugin that mounts the Code Layer dev API. Dev server only: `apply:
// "serve"`, no build hooks, and configureServer re-checks the command.
import fs from "node:fs";
import path from "node:path";

import { API_BASE } from "../shared/api-contract.mjs";
import { createApp } from "./app.mjs";
import { configPathFor } from "./config.mjs";

export function createCodeLayerPlugin({ configDir, extend = null }) {
  const projectRoot = path.dirname(configDir);
  return {
    name: "storybook-code-layer",
    apply: "serve",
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
