// Blender steps of an AI run on 3D objects, in the run's working copy.
//
//   1. apply:  Code Layer's own script (blender/apply_scene_edits.py) writes the
//              accepted palette colors and part assignments into each affected
//              object's .blend;
//   2. export: the project's export (scene.write.export.args), with {objects}
//              replaced by the affected names.
//
// Both run without a shell, in their own process group, with embedded .blend
// scripts disabled, a time limit and a stop() for cancelling. Their output stays
// in memory (the last 16 KiB), for the run's failure message only.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { parsePalette } from "./scene-index.mjs";
import { sceneRel } from "./scene-edits.mjs";

export const APPLY_SCRIPT = fileURLToPath(new URL("./blender/apply_scene_edits.py", import.meta.url));
const TAIL_BYTES = 16384;

/** Arguments of the apply step. */
export function applyArgs(jobFile) {
  return ["-b", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1", "-P", APPLY_SCRIPT, "--", jobFile];
}

/** The export arguments with {objects} replaced by the names, one argument each. */
export function exportArgs(args, objects) {
  return args.flatMap((arg) => (arg === "{objects}" ? objects : [arg]));
}

/**
 * Start one Blender process. Returns { pid, done: Promise<{ code, signal, error, timedOut }>, tail(), stop(), kill() }.
 */
export function startBlender({ command, args, cwd, timeoutMs, spawnImpl = spawn }) {
  let output = "";
  let timedOut = false;
  const child = spawnImpl(command, args, {
    cwd,
    env: { ...process.env, NO_COLOR: "1", PYTHONDONTWRITEBYTECODE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
    shell: false,
  });
  const append = (chunk) => {
    output = (output + chunk.toString("utf8")).slice(-TAIL_BYTES);
  };
  child.stdout?.on("data", append);
  child.stderr?.on("data", append);
  const signalGroup = (signal) => {
    if (typeof child.pid !== "number") return;
    try {
      process.kill(-child.pid, signal);
    } catch {
      try {
        child.kill(signal);
      } catch {
        // gone
      }
    }
  };
  let killTimer = null;
  const stop = () => {
    signalGroup("SIGTERM");
    if (!killTimer) {
      killTimer = setTimeout(() => signalGroup("SIGKILL"), 2000);
      killTimer.unref?.();
    }
  };
  const limit = setTimeout(() => {
    timedOut = true;
    stop();
  }, timeoutMs);
  limit.unref?.();
  const done = new Promise((resolve) => {
    child.on("error", (error) => {
      clearTimeout(limit);
      append(String(error.message));
      resolve({ code: null, signal: null, error: error.code ?? "spawn-error", timedOut });
    });
    child.on("close", (code, signal) => {
      clearTimeout(limit);
      resolve({ code, signal, error: null, timedOut });
    });
  });
  return { pid: child.pid, done, tail: () => output, stop, kill: () => signalGroup("SIGKILL") };
}

/** The line that explains a failure: the script's own error, else the last line of output. */
export function failureLine(output) {
  const lines = output.split("\n").map((line) => line.trim()).filter(Boolean);
  const own = lines.reverse().find((line) => line.startsWith("CODE_LAYER_SCENE_ERROR "));
  if (own) {
    try {
      const data = JSON.parse(own.slice("CODE_LAYER_SCENE_ERROR ".length));
      return `${data.object}: ${data.message}`.slice(0, 300);
    } catch {
      return own.slice(0, 300);
    }
  }
  const error = lines.find((line) => /error|exception|traceback/i.test(line));
  return (error ?? lines[0] ?? "").slice(0, 300);
}

/**
 * The job file of the apply step, from gate A's plan.
 * plan: { changed: [{ name, after }], assign: [{ object, part?, from?, token }], affected, objects }
 */
export function applyJob({ config, copyRoot, plan }) {
  const rel = sceneRel(config);
  const palette = Object.fromEntries(parsePalette(fs.readFileSync(path.join(copyRoot, rel.palette), "utf8"), config.scene.palette.block).entries.map((e) => [e.name, e.value]));
  return {
    affix: config.scene.write.affix,
    palette,
    changed: Object.fromEntries(plan.changed.map((c) => [c.name, c.after])),
    objects: plan.affected.map((name) => {
      const object = plan.objects.get(name);
      return {
        name,
        file: path.join(copyRoot, object.source),
        parts: object.parts.map((p) => p.name),
        assign: plan.assign.filter((a) => a.object === name).map((a) => ({ part: a.part ?? null, from: a.from ?? null, token: a.token })),
      };
    }),
  };
}

/**
 * Run both steps. `onProcess(handle | null)` is told about the running process
 * so the run can stop it. `cancelled()` is asked between the steps.
 * Returns { ok: true, applied: [{ object, recolored, assigned }] }
 *      or { ok: false, cancelled?: true, reason: { code, detail } }.
 */
export async function buildSceneEdits({ config, copyRoot, runDir, plan, onProcess = () => {}, cancelled = () => false, spawnImpl = spawn }) {
  const write = config.scene.write;
  const jobFile = path.join(runDir, "scene-job.json");
  fs.writeFileSync(jobFile, `${JSON.stringify(applyJob({ config, copyRoot, plan }), null, 2)}\n`, { mode: 0o600 });
  const step = async (code, args) => {
    const handle = startBlender({ command: write.blender, args, cwd: copyRoot, timeoutMs: write.exportTimeoutMs, spawnImpl });
    onProcess(handle);
    const end = await handle.done;
    onProcess(null);
    if (cancelled()) return { ok: false, cancelled: true, reason: { code: "cancelled" } };
    if (end.timedOut) return { ok: false, reason: { code: `${code}-time-limit`, detail: `${Math.round(write.exportTimeoutMs / 1000)} s` } };
    if (end.code !== 0) return { ok: false, reason: { code, detail: failureLine(handle.tail()) || `exit ${end.code ?? end.signal ?? end.error}` } };
    return { ok: true, output: handle.tail() };
  };
  try {
    const applied = await step("scene-apply-failed", applyArgs(jobFile));
    if (!applied.ok) return applied;
    const results = applied.output
      .split("\n")
      .filter((line) => line.startsWith("CODE_LAYER_SCENE "))
      .map((line) => JSON.parse(line.slice("CODE_LAYER_SCENE ".length)));
    if (results.length !== plan.affected.length) return { ok: false, reason: { code: "scene-apply-failed", detail: `${results.length} of ${plan.affected.length} objects were updated` } };
    if (cancelled()) return { ok: false, cancelled: true, reason: { code: "cancelled" } };
    const exported = await step("scene-export-failed", exportArgs(write.exportArgs, plan.affected));
    if (!exported.ok) return exported;
    return { ok: true, applied: results };
  } finally {
    fs.rmSync(jobFile, { force: true });
  }
}
