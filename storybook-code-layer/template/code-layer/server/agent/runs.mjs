// AI runs: one request from the inspector, from confirmation to an undoable import.
//
//   awaiting-confirmation -> preparing (working copy) -> running (agent)
//     -> [building (3D: edit gate, Blender apply, project export)]
//     -> checking (scope gate, import) -> imported
//   a swap of a placed 3D object: ... running -> checking (swap gate) -> review (the person reads
//     the diff) -> imported, or discarded
//   final otherwise: needs-decision | rejected | failed | denied | cancelled | interrupted | discarded
//
// At most one run is active. From approval to its final state the write
// engine refuses every other write. A run's private directory
// <stateDir>/agent/<runId>/ holds state.json (no request text), request.txt
// (owner-only: the only place the server keeps the text) and, while it runs,
// work/ (the copy). The copy is removed when the run ends; the last 20 run
// directories are kept.
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { ApiError, ID_PATTERN } from "../../shared/api-contract.mjs";
import { parsePalette } from "../scene-index.mjs";
import { buildSceneEdits } from "../scene-build.mjs";
import { judgeSceneEdits, judgeSceneOutputs, OBJECT_NAME, sceneObjects, sceneRel, tokenUsage } from "../scene-edits.mjs";
import { judgeSwapRun, listedNames, loadTypeScript, locate, swapAllowedFiles, swapObjects } from "../scene-swap.mjs";
import { lineChanges } from "../line-diff.mjs";
import { listSpecFiles } from "../spec-rows.mjs";
import { buildContract, readRunSummary, writeContract } from "./contract.mjs";
import { confirmationSummary } from "./confirm.mjs";
import { launch } from "./launcher.mjs";
import { readResult, requestMarkdown, writeRequestFile } from "./request-file.mjs";
import { probeKey, probeRunner, readRunnerFile, staticProblems } from "./runners.mjs";
import { allowedSet, judgeWorkCopy } from "./scope-gate.mjs";
import { createWorkCopy, removeWorkCopy } from "./workcopy.mjs";

export { lineChanges };

export const FINAL_STATES = ["imported", "needs-decision", "rejected", "failed", "denied", "cancelled", "interrupted", "discarded"];
const KEEP_RUNS = 20;
/** How long a swap's diff waits for Apply or Discard. */
export const REVIEW_TIMEOUT_MS = 30 * 60 * 1000;
const REQUEST_KINDS = ["edit", "swap"];
const LOCALES = ["zh-Hant", "en"];

const isFinal = (state) => FINAL_STATES.includes(state);

function newRunId() {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  return `${stamp}-ai-${crypto.randomBytes(3).toString("hex")}`;
}

/** A file that is not text: a NUL byte in its first 8 KiB. */
const isBinary = (bytes) => bytes.subarray(0, 8192).includes(0);

/** The 3D object a selection belongs to, from its descriptor; null for a DOM selection. */
function sceneObjectOf(descriptor) {
  const tag = descriptor?.signature?.tag;
  if (typeof tag !== "string" || !tag.startsWith("3d:")) return { scene: false, object: null };
  const object = descriptor?.anchor?.component;
  return { scene: true, object: typeof object === "string" ? object : null };
}

function validateSubmission(body, limits) {
  const fail = (message) => {
    throw new ApiError("schema-invalid", message);
  };
  if (!body || typeof body !== "object" || Array.isArray(body)) fail("body must be an object");
  const allowed = ["text", "reference", "element", "locale", "followUp", "kind", "swap"];
  for (const key of Object.keys(body)) if (!allowed.includes(key)) fail(`body has unknown key "${key}"`);
  if (typeof body.text !== "string" || body.text.trim() === "") fail("text must be a non-empty string");
  if ([...body.text].length > limits.maxAgentTextChars) fail(`text is longer than ${limits.maxAgentTextChars} characters`);
  if (typeof body.reference !== "string" || body.reference.trim() === "") fail("reference must be a non-empty string");
  if (Buffer.byteLength(body.reference) > limits.maxAgentReferenceBytes) fail(`reference is larger than ${limits.maxAgentReferenceBytes} bytes`);
  const element = body.element;
  if (!element || typeof element !== "object" || Array.isArray(element)) fail("element must be an object");
  for (const key of Object.keys(element)) if (!["storyId", "label", "descriptor"].includes(key)) fail(`element has unknown key "${key}"`);
  if (typeof element.label !== "string" || element.label === "" || element.label.length > 200) fail("element.label must be a short string");
  if (element.storyId !== null && element.storyId !== undefined && (typeof element.storyId !== "string" || element.storyId.length > 200)) fail("element.storyId must be a short string");
  if (element.descriptor !== undefined && JSON.stringify(element.descriptor).length > 4096) fail("element.descriptor is too large");
  if (body.locale !== undefined && !LOCALES.includes(body.locale)) fail(`locale must be one of ${LOCALES.join(", ")}`);
  if (body.kind !== undefined && !REQUEST_KINDS.includes(body.kind)) fail(`kind must be one of ${REQUEST_KINDS.join(", ")}`);
  if (body.kind === "swap") {
    const swap = body.swap;
    if (!swap || typeof swap !== "object" || Array.isArray(swap) || Object.keys(swap).some((key) => !["storyFile", "to"].includes(key))) fail("swap must be { storyFile, to? }");
    if (typeof swap.storyFile !== "string" || swap.storyFile === "" || swap.storyFile.length > 500) fail("swap.storyFile must be the story's file");
    if (swap.to !== undefined && swap.to !== null && (typeof swap.to !== "string" || !OBJECT_NAME.test(swap.to))) fail("swap.to must be an object name");
  } else if (body.swap !== undefined) fail("swap is only for kind swap");
  if (body.followUp !== undefined) {
    const followUp = body.followUp;
    if (!followUp || typeof followUp !== "object" || Array.isArray(followUp) || Object.keys(followUp).some((key) => key !== "runId")) fail("followUp must be { runId }");
    if (typeof followUp.runId !== "string" || !ID_PATTERN.test(followUp.runId)) fail("followUp.runId is invalid");
  }
  return body;
}

/**
 * createAgentRuns({ config, engine, postcss, log, confirmer, spawnImpl?, launchImpl?, indexFor? })
 * engine: the write engine (lockForAgent, unlockAgent, importAgentChanges, journal, readOnly).
 * indexFor(): the current index (for the stylesheets a reference may name).
 */
export function createAgentRuns({ config, engine, postcss, log = { info() {}, warn() {}, error() {} }, confirmer, launchImpl = launch, indexFor = null, probeImpl = probeRunner, blenderSpawn = undefined, graph = null, reviewTimeoutMs = REVIEW_TIMEOUT_MS }) {
  const area = path.join(config.stateDir, "agent");
  fs.mkdirSync(area, { recursive: true, mode: 0o700 });
  const specFiles = listSpecFiles(config.governance.componentSpecsDir);
  // What a request may be about: an element (stylesheets, the token engine), a 3D object (the palette and part
  // assignments, or the story's files for a swap; the 3D engine), or either one with the combined engine (1.11.0),
  // decided by each request's selection (run.scope).
  const offers = { dom: engine.mode !== "scene", scene: engine.mode === "scene" || engine.mode === "combined" };
  const both = offers.dom && offers.scene;
  // What a 3D request may be: a color edit (scene.write) and a swap of the placed object (scene.swap).
  const sceneKinds = { edit: Boolean(offers.scene && config.scene?.write), swap: Boolean(offers.scene && config.scene?.swap) };
  const runs = new Map();
  let active = null;
  /** Readiness probes of the runner commands, by the runner file and the commands as installed (probeKey). */
  let probed = { key: null, problems: [], running: null };

  const runDir = (runId) => path.join(area, runId);
  const now = () => new Date().toISOString();

  // ---- readiness -------------------------------------------------------------------

  function startProbe(read) {
    const key = probeKey(read);
    if (probed.key === key && (probed.running || probed.done)) return;
    probed = { key, problems: [], running: null, done: false };
    const mine = probed;
    mine.running = Promise.all(read.data.runners.map((runner) => probeImpl(runner, { node: read.data.node })))
      .then((lists) => {
        mine.problems = lists.flat();
      })
      .catch((error) => {
        mine.problems = [{ code: "runner-check-failed", detail: error.message }];
      })
      .finally(() => {
        mine.running = null;
        mine.done = true;
        if (mine.problems.length) log.warn(`AI runs are not ready: ${mine.problems.map((p) => `${p.code}${p.runner ? ` (${p.runner})` : ""}`).join(", ")}`);
      });
  }

  function readiness() {
    const read = readRunnerFile(config.stateDir);
    const problems = staticProblems(config, read);
    if (engine.readOnly.length > 0) problems.push({ code: "read-only", detail: engine.readOnly.map((r) => r.code).join(", ") });
    // A missing Blender stops 3D color edits: every AI request when they are all this binding offers, else only those.
    const sceneProblems = [];
    if (sceneKinds.edit && config.agent.enabled) {
      try {
        fs.accessSync(config.scene.write.blender, fs.constants.X_OK);
      } catch {
        sceneProblems.push({ code: "scene-blender-missing", detail: config.scene.write.blender });
      }
    }
    if (!both) problems.push(...sceneProblems);
    if (problems.length === 0 && read.state === "ok") {
      startProbe(read);
      if (!probed.done) problems.push({ code: "checking", detail: "checking the command line tools" });
      else problems.push(...probed.problems);
    }
    return { read, problems, sceneProblems: both ? sceneProblems : [] };
  }

  /** Resolves once the runner probes have finished (tests and start-up). */
  async function settled() {
    readiness();
    if (probed.running) await probed.running;
    return status();
  }

  function status() {
    const { read, problems, sceneProblems } = readiness();
    return {
      ok: true,
      enabled: config.agent.enabled,
      scope: both ? "both" : offers.scene ? "scene" : "dom",
      kinds: offers.scene ? { edit: sceneKinds.edit && sceneProblems.length === 0, swap: sceneKinds.swap } : null,
      // With both kinds: why 3D color edits are unavailable while element requests and swaps are ready.
      ...(both ? { sceneReasons: sceneProblems } : {}),
      ready: problems.length === 0,
      reasons: problems,
      runners: read.state === "ok" ? read.data.runners.map((r) => ({ id: r.id, label: r.label })) : [],
      confirm: { mode: confirmer.mode, unconfirmed: confirmer.unconfirmed },
      activeRunId: active?.runId ?? null,
      limits: { maxTextChars: config.limits.maxAgentTextChars, maxReferenceBytes: config.limits.maxAgentReferenceBytes },
    };
  }

  // ---- run records -------------------------------------------------------------------

  function publicView(run) {
    const end = run.finishedAt ? Date.parse(run.finishedAt) : Date.now();
    return {
      ok: true,
      runId: run.runId,
      state: run.state,
      final: isFinal(run.state),
      runner: run.runner,
      element: run.element,
      createdAt: run.createdAt,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      elapsedMs: run.startedAt ? end - Date.parse(run.startedAt) : 0,
      confirm: run.confirm,
      result: run.result,
      changes: run.changes,
      checks: run.checks,
      reasons: run.reasons,
      applyId: run.applyId,
      followUpOf: run.followUpOf,
      scope: run.scope ?? "dom",
      kind: run.kind ?? "edit",
      scene: run.scene ?? null,
      swap: run.swap ? { object: run.swap.object, to: run.swap.to, files: run.swap.allowed } : null,
      review: run.review ?? null,
      reviewUntil: run.reviewUntil ?? null,
    };
  }

  function persist(run) {
    const dir = runDir(run.runId);
    if (!fs.existsSync(dir)) return;
    const file = path.join(dir, "state.json");
    const temp = `${file}.${process.pid}.tmp`;
    const { tail, launcher, cancelRequested, decide, ...stored } = run;
    fs.writeFileSync(temp, `${JSON.stringify(stored, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(temp, file);
  }

  function setState(run, state, patch = {}) {
    Object.assign(run, patch, { state, updatedAt: now() });
    run.stateTimes[state] = run.updatedAt;
    if (isFinal(state) && !run.finishedAt) run.finishedAt = run.updatedAt;
    persist(run);
  }

  function loadRun(runId) {
    if (runs.has(runId)) return runs.get(runId);
    try {
      const stored = JSON.parse(fs.readFileSync(path.join(runDir(runId), "state.json"), "utf8"));
      if (stored.runId === runId) {
        runs.set(runId, stored);
        return stored;
      }
    } catch {
      // unknown
    }
    return null;
  }

  function journalRun(run) {
    engine.journal.append({
      type: "agent-run",
      runId: run.runId,
      runner: run.runner,
      states: run.stateTimes,
      requestSha256: run.requestHash,
      outcome: run.state,
      reasons: (run.reasons ?? []).map((r) => ({ code: r.code, path: r.path ?? null })),
      files: run.importedFiles ?? [],
      applyId: run.applyId ?? null,
    });
  }

  function prune() {
    let names;
    try {
      names = fs.readdirSync(area).filter((name) => ID_PATTERN.test(name)).sort();
    } catch {
      return;
    }
    const removable = names.filter((name) => name !== active?.runId);
    for (const name of removable.slice(0, Math.max(0, removable.length - KEEP_RUNS))) {
      fs.rmSync(runDir(name), { recursive: true, force: true });
      runs.delete(name);
    }
  }

  // ---- the stylesheets a reference names must be known ----------------------------------

  function knownStylesheets() {
    const rel = (abs) => path.relative(config.workspaceRoot, abs).split(path.sep).join("/");
    const known = new Set();
    const index = indexFor ? indexFor() : null;
    for (const file of index?.cssIndex?.files ?? []) known.add(file.workspacePath);
    for (const tier of [config.tokens.entry, ...config.tokens.tiers]) {
      if (tier.source) known.add(rel(tier.source));
      if (tier.mirror) known.add(rel(tier.mirror));
    }
    for (const source of config.tokens.readonlySources) known.add(rel(source));
    return known;
  }

  // ---- 3D requests -------------------------------------------------------------------------

  /** What a 3D request file shows: the palette with each token's users, and the selected object's parts. */
  function sceneInfo(root, objectName) {
    const rel = sceneRel(config);
    const objects = sceneObjects(config, root);
    const usage = tokenUsage(objects);
    const entries = parsePalette(fs.readFileSync(path.join(root, rel.palette), "utf8"), config.scene.palette.block).entries.map((e) => ({ name: e.name, value: e.value, objects: usage.get(e.name) ?? [] }));
    const object = objects.get(objectName);
    return {
      palette: { file: rel.palette, block: config.scene.palette.block },
      entries,
      object: { name: objectName, source: object.source, parts: object.parts },
      maxObjects: config.scene.write.maxObjects,
    };
  }

  /** What changed in one file of an import: lines for text, sizes for binary files. */
  function describeChange(copyRoot, change) {
    const before = fs.readFileSync(path.join(config.workspaceRoot, change.path));
    const after = fs.readFileSync(path.join(copyRoot, change.path));
    if (isBinary(before) || isBinary(after)) return { file: change.path, role: change.role, binary: true, bytesBefore: before.length, bytesAfter: after.length };
    return { file: change.path, role: change.role, ...lineChanges(before.toString("utf8"), after.toString("utf8")) };
  }

  /** After a 3D agent's result: gate A, Blender in the copy, gate B. Returns { ok, changes } or a final state already set. */
  async function buildScene(run, copy, result) {
    setState(run, "building");
    const gate = judgeSceneEdits({ config, copyRoot: copy.root, snapshot: copy.snapshot, assign: result.assign ?? [] });
    if (!gate.ok) {
      const reasons = gate.violations.map((v) => ({ code: v.code, path: v.path ?? null, detail: v.detail ?? null }));
      setState(run, reasons.length === 1 && reasons[0].code === "no-changes" ? "failed" : "rejected", { reasons });
      return null;
    }
    run.scene = { changed: gate.plan.changed, assign: gate.plan.assign, affected: gate.plan.affected };
    persist(run);
    if (run.cancelRequested) {
      setState(run, "cancelled");
      return null;
    }
    const built = await buildSceneEdits({
      config,
      copyRoot: copy.root,
      runDir: runDir(run.runId),
      plan: gate.plan,
      onProcess: (handle) => {
        run.launcher = handle;
        run.pid = handle?.pid ?? null;
        persist(run);
      },
      cancelled: () => run.cancelRequested,
      ...(blenderSpawn ? { spawnImpl: blenderSpawn } : {}),
    });
    run.launcher = null;
    run.pid = null;
    if (run.cancelRequested || built.cancelled) {
      setState(run, "cancelled");
      return null;
    }
    if (!built.ok) {
      setState(run, "failed", { reasons: [built.reason] });
      return null;
    }
    setState(run, "checking");
    const outputs = judgeSceneOutputs({ config, copyRoot: copy.root, snapshot: copy.snapshot, plan: gate.plan });
    if (!outputs.ok) {
      setState(run, "rejected", { reasons: outputs.violations.map((v) => ({ code: v.code, path: v.path ?? null, detail: v.detail ?? null })) });
      return null;
    }
    return outputs.changes;
  }

  /** A swap after its agent: gate S, then the diff waits for the person. Returns the changes to import, or null with a final state set. */
  async function reviewSwap(run, copy, result) {
    setState(run, "checking");
    const gate = judgeSwapRun({ config, ts: loadTypeScript(config.projectRoot), copyRoot: copy.root, snapshot: copy.snapshot, allowed: run.swap.allowed, swap: result.swap });
    if (!gate.ok) {
      const reasons = gate.violations.map((v) => ({ code: v.code, path: v.path ?? null, detail: v.detail ?? null }));
      setState(run, reasons.length === 1 && reasons[0].code === "no-changes" ? "failed" : "rejected", { reasons });
      return null;
    }
    run.swap.to = result.swap.to;
    const changes = gate.changes.map((change) => describeChange(copy.root, change));
    const decision = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve("timeout"), reviewTimeoutMs);
      timer.unref?.();
      Object.defineProperty(run, "decide", {
        value: (answer) => {
          clearTimeout(timer);
          resolve(answer);
        },
        enumerable: false,
        configurable: true,
      });
      setState(run, "review", { changes, review: { diff: gate.diff, lines: gate.lines }, reviewUntil: new Date(Date.now() + reviewTimeoutMs).toISOString() });
    });
    delete run.decide;
    if (decision !== "apply") {
      setState(run, "discarded", { reasons: [{ code: decision === "timeout" ? "review-timeout" : "review-discarded" }] });
      return null;
    }
    setState(run, "checking");
    return gate.changes;
  }

  // ---- the pipeline ---------------------------------------------------------------------

  async function pipeline(run, { text, reference, locale }) {
    let copy = null;
    let locked = false;
    try {
      // 1. Approval outside the page.
      const swapping = run.kind === "swap";
      const sceneRun = run.scope === "scene";
      const allowed = swapping ? { paths: run.swap.allowed, narrowedTo: null } : sceneRun ? { paths: [sceneRel(config).palette], narrowedTo: null } : allowedSet(config, specFiles).describe();
      // A follow-up shows the answer in full first: the earlier request and the question are only context.
      const followUp = run.followUp ? { original: run.followUp.originalText, question: run.followUp.question, answer: run.answerText } : null;
      const summary = confirmationSummary({ locale, projectId: config.projectId, element: run.element.label, runner: run.runner, allowed: allowed.paths, text, followUp, scene: swapping ? { swap: true } : sceneRun ? { palette: sceneRel(config).palette } : null });
      const ticket = confirmer.request({
        runId: run.runId,
        runDir: runDir(run.runId),
        requestHash: run.requestHash,
        summary,
        locale,
        onModeChange: (mode) => {
          run.confirm = { mode, fallback: true };
          persist(run);
        },
      });
      run.confirm = { mode: ticket.mode, fallback: false };
      persist(run);
      const { decision } = await ticket.done;
      fs.rmSync(path.join(runDir(run.runId), "confirm.txt"), { force: true });
      if (run.cancelRequested) return setState(run, "cancelled");
      if (decision !== "approve") return setState(run, "denied", { reasons: [{ code: decision === "timeout" ? "confirmation-timeout" : "confirmation-denied" }] });

      // 2. Nothing else writes until this run has ended.
      await engine.lockForAgent(run.runId);
      locked = true;
      if (run.cancelRequested) return setState(run, "cancelled");
      setState(run, "preparing");
      const read = readRunnerFile(config.stateDir);
      if (read.state !== "ok") return setState(run, "failed", { reasons: [{ code: "runner-file-unavailable" }] });
      try {
        copy = createWorkCopy({
          workspaceRoot: config.workspaceRoot,
          target: path.join(runDir(run.runId), "work"),
          stateDir: config.stateDir,
          exclude: config.agent.workcopy.exclude,
          maxFiles: config.agent.workcopy.maxFiles,
          maxBytes: config.agent.workcopy.maxBytes,
        });
      } catch (error) {
        if (error instanceof ApiError && error.code === "workcopy-too-large") return setState(run, "rejected", { reasons: [{ code: "workcopy-too-large", detail: error.message }] });
        throw error;
      }
      // A follow-up's request file shows the earlier request, the question and this answer in their own sections.
      const scene = sceneRun && !swapping ? sceneInfo(copy.root, run.sceneObject) : null;
      const swap = swapping ? { ...run.swap, objects: swapObjects(config), maxLines: config.scene.swap.maxLines } : null;
      writeRequestFile(copy.root, requestMarkdown({ runId: run.runId, text: run.followUp ? run.answerText : run.composedText, reference, element: run.element, allowed, followUp: run.followUp, scene, swap }));
      writeContract(copy.root, buildContract({ runnerFile: read.data, runId: run.runId, timeoutMs: config.agent.timeoutMs, scene: sceneRun && !swapping, swap: swapping }));
      if (run.cancelRequested) return setState(run, "cancelled");

      // 3. The agent, through the orchestrator.
      setState(run, "running", { startedAt: now() });
      const launcher = launchImpl({ node: read.data.node, runTask: read.data.orchestratorRunTask, copyRoot: copy.root });
      run.launcher = launcher;
      run.pid = launcher.pid;
      persist(run);
      const runnerTimeouts = read.data.runners.reduce((sum, r) => sum + Math.min(r.timeoutMs, config.agent.timeoutMs), 0);
      let overall = null;
      const timedOut = new Promise((resolve) => {
        overall = setTimeout(() => resolve("timeout"), runnerTimeouts + 60000);
        overall.unref?.();
      });
      const ended = await Promise.race([launcher.done.then(() => "exited"), timedOut]);
      clearTimeout(overall);
      if (ended === "timeout") {
        launcher.stop();
        await launcher.done;
      }
      run.launcher = null;
      run.pid = null;
      if (run.cancelRequested) return setState(run, "cancelled");
      if (ended === "timeout") return setState(run, "failed", { reasons: [{ code: "time-limit", detail: `${Math.round((runnerTimeouts + 60000) / 1000)} s` }] });

      // 4. What came back.
      const summaryFile = readRunSummary(copy.root);
      const selected = summaryFile?.selectedRunner?.label ?? null;
      if (selected) run.runner = selected;
      if (!summaryFile) return setState(run, "failed", { reasons: [{ code: "launcher-failed", detail: launcher.tail().trim().split("\n").slice(-1)[0]?.slice(0, 300) ?? "" }] });
      if (summaryFile.phase === "exhausted") {
        return setState(run, "failed", { reasons: [{ code: "runners-failed", detail: (summaryFile.attempts ?? []).map((a) => `${a.runnerId}: ${a.outcome}${a.exitCode !== null && a.exitCode !== undefined ? ` (${a.exitCode})` : ""}`).join(", ") }] });
      }
      // The summary decides: a run the orchestrator did not finish is not trusted, whatever files it left.
      if (summaryFile.phase !== "completed" && summaryFile.phase !== "verification-failed") {
        return setState(run, "failed", { reasons: [{ code: "launcher-interrupted", detail: String(summaryFile.phase) }] });
      }
      const result = readResult(copy.root, run.runId, { scene: sceneRun && !swapping, swap: swapping });
      if (!result.ok) return setState(run, "failed", { reasons: [{ code: "agent-result-invalid", detail: result.reason }] });
      if (summaryFile.phase !== "completed") return setState(run, "failed", { reasons: [{ code: "verification-failed" }] });
      run.result = result.result;
      if (result.result.status === "needs-decision") return setState(run, "needs-decision");
      if (result.result.status === "cannot") return setState(run, "failed", { reasons: [{ code: "agent-cannot" }] });

      // 5. The scope gate (3D: the edit gate, Blender and the output gate), then one undoable apply.
      let gateChanges;
      if (swapping) {
        gateChanges = await reviewSwap(run, copy, result.result);
        if (!gateChanges) return run;
      } else if (sceneRun) {
        gateChanges = await buildScene(run, copy, result.result);
        if (!gateChanges) return run;
      } else {
        setState(run, "checking");
        const gate = judgeWorkCopy({ config, postcss, copyRoot: copy.root, snapshot: copy.snapshot, specFiles });
        if (!gate.ok) return setState(run, "rejected", { reasons: gate.violations.map((v) => ({ code: v.code, path: v.path, detail: v.detail ?? null })) });
        if (gate.changes.length === 0) return setState(run, "failed", { reasons: [{ code: "no-changes" }] });
        gateChanges = gate.changes;
      }
      const changes = gateChanges.map((change) => describeChange(copy.root, change));
      let imported;
      try {
        // scope: the combined engine imports a 3D run through the 3D engine, an element's through the token engine.
        imported = await engine.importAgentChanges({ runId: run.runId, copyRoot: copy.root, snapshot: copy.snapshot, changes: gateChanges, scope: run.scope });
      } catch (error) {
        if (error instanceof ApiError) {
          const details = error.details ?? {};
          return setState(run, "rejected", { changes, checks: details.results?.map((r) => ({ id: r.id, ok: r.ok })) ?? null, reasons: [{ code: error.code, path: details.file ?? null, detail: error.message }] });
        }
        throw error;
      }
      run.importedFiles = imported.files.map((f) => ({ path: f.file, beforeHash: f.beforeHash, afterHash: f.afterHash }));
      return setState(run, "imported", { changes, checks: imported.checks.map((c) => ({ id: c.id, ok: c.ok })), applyId: imported.applyId, postApply: imported.postApply });
    } catch (error) {
      log.error(`AI run ${run.runId} failed: ${error?.stack ?? error}`);
      if (!isFinal(run.state)) setState(run, "failed", { reasons: [{ code: "internal", detail: String(error?.message ?? error).slice(0, 300) }] });
    } finally {
      if (run.launcher) {
        run.launcher.stop();
        run.launcher = null;
      }
      if (copy) removeWorkCopy(copy.root, config.stateDir);
      else removeWorkCopy(path.join(runDir(run.runId), "work"), config.stateDir);
      if (locked) engine.unlockAgent(run.runId);
      if (active === run) active = null;
      persist(run);
      journalRun(run);
      prune();
      log.info(`AI run ${run.runId}: ${run.state}${run.reasons?.length ? ` (${run.reasons.map((r) => r.code).join(", ")})` : ""}${run.applyId ? ` as ${run.applyId}` : ""}`);
    }
  }

  // ---- routes' operations ---------------------------------------------------------------

  function submit(body) {
    const request = validateSubmission(body, config.limits);
    if (!config.agent.enabled) throw new ApiError("agent-disabled", "AI runs are not enabled in this project's binding");
    const ready = status();
    if (!ready.ready) {
      throw new ApiError(ready.reasons.some((r) => r.code === "binding-disabled" || r.code === "runner-file-missing") ? "agent-disabled" : "agent-not-ready", "AI runs are not ready", { reasons: ready.reasons });
    }
    if (active) throw new ApiError("agent-run-active", "another AI run is in progress", { runId: active.runId });
    const selected = sceneObjectOf(request.element.descriptor);
    const kind = request.kind ?? "edit";
    // The selection decides the request: a 3D object (or a part of one), or an element.
    const scope = selected.scene ? "scene" : "dom";
    if (scope === "scene" && !offers.scene) throw new ApiError("scene-selection-invalid", "AI requests for 3D objects need a binding with scene.write or scene.swap");
    if (scope === "dom" && !offers.dom) throw new ApiError("scene-selection-invalid", "select a 3D object in a story (or one of its parts) to ask for a change");
    if (kind === "swap" && (scope !== "scene" || !sceneKinds.swap)) throw new ApiError("scene-selection-invalid", "swapping objects needs a selected 3D object and a binding with scene.swap");
    if (kind === "edit" && scope === "scene" && !sceneKinds.edit) throw new ApiError("scene-edit-unavailable", "the binding has no scene.write: 3D objects can be swapped here, not edited");
    if (kind === "edit" && scope === "scene" && ready.sceneReasons?.length) throw new ApiError("agent-not-ready", "3D color edits are not ready", { reasons: ready.sceneReasons });
    if (scope === "scene") {
      // AI requests here change 3D objects: the selection must be one of the binding's objects or a part of one.
      if (!selected.scene || !selected.object) throw new ApiError("scene-selection-invalid", "select a 3D object in a story (or one of its parts) to ask for a change");
      let listed = false;
      try {
        listed = kind === "swap" ? listedNames(config).has(selected.object) : sceneObjects(config, config.workspaceRoot).has(selected.object);
      } catch {
        listed = false;
      }
      if (!listed) throw new ApiError("scene-selection-invalid", `${selected.object} is not in the binding's object list`, { object: selected.object });
    }
    // The rule lines of a reference ("CSS: <file> · <selector> …") name the element's stylesheets: each must be indexed,
    // with or without a selector after the file name.
    const known = scope === "scene" ? new Set() : knownStylesheets();
    const named = [...new Set(request.reference.split("\n").map((line) => /^CSS(?:\uFF1A|:)\s*(\S+\.css)(?:\s|$)/.exec(line.trim())?.[1]).filter(Boolean))];
    const unknown = named.filter((file) => !known.has(file));
    if (unknown.length) throw new ApiError("schema-invalid", "the reference names stylesheets that are not in the index", { stylesheets: unknown.slice(0, 5) });

    let followUp = null;
    let composedText = request.text;
    if (request.followUp) {
      const earlier = loadRun(request.followUp.runId);
      let originalText = null;
      try {
        originalText = fs.readFileSync(path.join(runDir(request.followUp.runId), "request.txt"), "utf8");
      } catch {
        originalText = null;
      }
      if (!earlier || earlier.state !== "needs-decision" || !earlier.result?.question || originalText === null) {
        throw new ApiError("schema-invalid", "that run did not end with a question that can still be answered");
      }
      followUp = { originalText, question: earlier.result.question };
      composedText = `${originalText.trim()}\n\n${earlier.result.question.trim()}\n\n${request.text.trim()}`;
    }

    // A swap: where the story places the object, and the files the agent may change (the story's own).
    let swap = null;
    if (kind === "swap") {
      const ts = loadTypeScript(config.projectRoot);
      if (!ts) throw new ApiError("swap-needs-typescript", "swapping objects needs the project's typescript package");
      const located = locate({ config, ts, graph, storyFile: request.swap.storyFile, object: selected.object });
      if (located.problem === "swap-story-file-unknown") throw new ApiError("swap-story-file-unknown", "the story's file is not loaded in the dev server; reload the story and try again");
      const allowedFiles = swapAllowedFiles(located);
      if (allowedFiles.length === 0) throw new ApiError("swap-not-found", "no file of this story is one of the files config.scene.swap.files allows");
      const to = request.swap.to ?? null;
      if (to !== null && (to === selected.object || !listedNames(config).has(to))) throw new ApiError("swap-target-invalid", `${to} is not another object of the binding's list`);
      swap = { object: selected.object, to, candidates: located.candidates.slice(0, 50).map(({ file, line, text, size }) => ({ file, line, text, size: size?.value ?? null })), allowed: allowedFiles };
    }

    const read = readRunnerFile(config.stateDir);
    const runId = newRunId();
    const requestHash = crypto.createHash("sha256").update(JSON.stringify([composedText, request.reference, request.element.label, request.element.storyId ?? null])).digest("hex");
    const dir = runDir(runId);
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeFileSync(path.join(dir, "request.txt"), composedText, { mode: 0o600 });
    const run = {
      runId,
      state: "awaiting-confirmation",
      createdAt: now(),
      updatedAt: now(),
      stateTimes: { "awaiting-confirmation": now() },
      startedAt: null,
      finishedAt: null,
      runner: read.data.runners[0].label,
      element: { label: request.element.label, storyId: request.element.storyId ?? null },
      requestHash,
      confirm: { mode: confirmer.mode, fallback: false },
      result: null,
      changes: null,
      checks: null,
      reasons: null,
      applyId: null,
      followUpOf: request.followUp?.runId ?? null,
      scope,
      kind,
      scene: null,
      swap,
      review: null,
      reviewUntil: null,
      followUp,
      composedText,
      pid: null,
      cancelRequested: false,
    };
    runs.set(runId, run);
    active = run;
    // The composed text lives in request.txt only; keep it out of state.json.
    Object.defineProperty(run, "composedText", { value: composedText, enumerable: false });
    Object.defineProperty(run, "followUp", { value: followUp, enumerable: false });
    Object.defineProperty(run, "answerText", { value: request.text, enumerable: false });
    Object.defineProperty(run, "sceneObject", { value: selected.object, enumerable: false });
    persist(run);
    void pipeline(run, { text: composedText, reference: request.reference, locale: request.locale ?? config.locale ?? "zh-Hant" });
    return { ok: true, runId, state: run.state, confirm: run.confirm };
  }

  function get(runId) {
    const run = loadRun(runId);
    if (!run) throw new ApiError("not-found", `no AI run ${runId}`);
    return publicView(run);
  }

  function confirmCode(runId, body) {
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some((k) => k !== "code") || typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
      throw new ApiError("schema-invalid", "body must be { code: six digits }");
    }
    const run = loadRun(runId);
    if (!run || run.state !== "awaiting-confirmation") throw new ApiError("agent-code-invalid", "this run is not waiting for a code");
    return { ...confirmer.submitCode(runId, body.code), runId };
  }

  /** Apply or discard a swap's diff (state review). */
  function decide(runId, answer) {
    const run = loadRun(runId);
    if (!run) throw new ApiError("not-found", `no AI run ${runId}`);
    if (run.state !== "review" || typeof run.decide !== "function") throw new ApiError("agent-not-in-review", "this run is not waiting for Apply or Discard", { state: run.state });
    run.decide(answer);
    return publicView(run);
  }

  function cancel(runId) {
    const run = loadRun(runId);
    if (!run) throw new ApiError("not-found", `no AI run ${runId}`);
    if (isFinal(run.state)) return publicView(run);
    // Cancelling while the diff waits is discarding it.
    if (run.state === "review" && typeof run.decide === "function") return decide(runId, "discard");
    if (run.state === "checking") throw new ApiError("agent-run-active", "the result is being checked and imported; it cannot be cancelled now", { runId });
    run.cancelRequested = true;
    if (run.state === "awaiting-confirmation") confirmer.abandon(runId);
    run.launcher?.stop();
    return publicView(run);
  }

  // ---- start-up and shutdown --------------------------------------------------------------

  function commandOf(pid) {
    try {
      const out = spawnSync("/bin/ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8", timeout: 3000 });
      return out.stdout.trim();
    } catch {
      return "";
    }
  }

  /** A run that never reached a final state (the dev server stopped): interrupted, its agent ended, its copy removed. */
  function recoverInterrupted() {
    let names = [];
    try {
      names = fs.readdirSync(area).filter((name) => ID_PATTERN.test(name));
    } catch {
      return;
    }
    for (const name of names) {
      const run = loadRun(name);
      if (!run || isFinal(run.state)) {
        fs.rmSync(path.join(runDir(name), "confirm.txt"), { force: true });
        continue;
      }
      if (Number.isInteger(run.pid) && commandOf(run.pid).includes(runDir(name))) {
        try {
          process.kill(-run.pid, "SIGKILL");
        } catch {
          // gone
        }
      }
      removeWorkCopy(path.join(runDir(name), "work"), config.stateDir);
      fs.rmSync(path.join(runDir(name), "confirm.txt"), { force: true });
      run.reasons = [{ code: "dev-server-stopped" }];
      run.pid = null;
      setState(run, "interrupted");
      journalRun(run);
      log.warn(`AI run ${name} was interrupted when the dev server stopped; nothing was imported`);
    }
    prune();
  }

  recoverInterrupted();
  process.once("exit", () => {
    // Synchronous: end the agent's process group; the copy is removed at the next start.
    active?.launcher?.kill();
  });

  return { status, settled, submit, get, confirmCode, cancel, decide, activeRunId: () => active?.runId ?? null, _runs: runs };
}
