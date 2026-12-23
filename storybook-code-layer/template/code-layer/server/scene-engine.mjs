// The write engine of a scene-only binding with `scene.write` or `scene.swap`:
// AI imports of 3D edits, swaps of placed objects, and their undo. No tokens,
// no PostCSS, no checks: what an import may contain was decided by the scene
// gates (scene-edits.mjs, scene-swap.mjs).
//
// It keeps the token engine's guarantees and formats: one dev server holds the
// state directory's lock; an unfinished transaction is recovered at start;
// every file is written through a synced temporary file and a rename after its
// backup and a pending journal record; only files of the writable set,
// enumerated now with their realpath chains, can be written; an import is
// undone as whole files. Journal records ("agent-import", "undo") are the
// token engine's, so the undo stack and recovery read them unchanged.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { ApiError } from "../shared/api-contract.mjs";
import { diskHash } from "./css-source.mjs";
import { Journal, newApplyId } from "./journal.mjs";
import { isInside, realpathChain, relativePosix, writableProblems } from "./paths.mjs";
import { acquireLock, recoverUnfinished } from "./recovery.mjs";
import { objectNames, objectPath, sceneRel } from "./scene-edits.mjs";
import { swapFiles } from "./scene-swap.mjs";

// Files the dev server does not serve first, then the ones a story loads.
const ROLE_ORDER = { palette: 0, "scene-source": 1, "scene-output": 2, "swap-source": 3 };

/**
 * shared (optional, combined-engine.mjs): the token engine's { serialize, agent: { runId }, readOnly }. With it this
 * engine writes through the same queue and AI lock, and leaves the state directory checks, the lock and the
 * recovery of an interrupted write to the token engine, which was created first and did them.
 */
export function createSceneEngine({ config, log = { info() {}, warn() {}, error() {} }, notifyChanged = () => {}, port = null, shared = null }) {
  const journal = new Journal(config.stateDir);
  const tmpDir = path.join(config.stateDir, "tmp");
  fs.mkdirSync(tmpDir, { recursive: true, mode: 0o700 });
  const readOnly = shared?.readOnly ?? [];
  const relW = (abs) => relativePosix(config.workspaceRoot, abs);
  const rel = sceneRel(config);

  // The closed writable set. With scene.write: the palette, and each listed object's source and outputs, plus the
  // shared outputs. With scene.swap: the source files the swap globs match now.
  const targets = new Set();
  if (config.scene.write) {
    targets.add(path.join(config.workspaceRoot, rel.palette));
    let names = [];
    try {
      names = objectNames(config, config.workspaceRoot);
    } catch (error) {
      log.warn(`scene objects could not be listed: ${error.message}`);
    }
    for (const name of names) {
      targets.add(path.join(config.workspaceRoot, objectPath(rel.source, name)));
      for (const output of rel.outputs) if (output.includes("{object}")) targets.add(path.join(config.workspaceRoot, objectPath(output, name)));
    }
    for (const output of rel.outputs) if (!output.includes("{object}")) targets.add(path.join(config.workspaceRoot, output));
  }
  if (config.scene.swap) for (const file of swapFiles(config)) targets.add(file);
  const chains = new Map();
  const stateDev = fs.statSync(config.stateDir).dev;
  for (const target of targets) {
    try {
      if (fs.statSync(path.dirname(target)).dev !== stateDev) {
        log.warn(`${relW(target)} is on another volume than the state directory; it stays read-only`);
        continue;
      }
      chains.set(target, realpathChain(target));
    } catch {
      // missing file: not writable
    }
  }

  const agent = shared?.agent ?? { runId: null };
  for (const dir of shared ? [] : [config.stateDir, tmpDir]) {
    if (fs.lstatSync(dir).isSymbolicLink()) readOnly.push({ code: "state-dir-symlink", message: `${dir} must not be a symlink` });
  }

  function rawWrite(target, bytes) {
    const { mode } = fs.statSync(target);
    const temp = path.join(tmpDir, `.${path.basename(target)}.${process.pid}.${crypto.randomUUID()}.tmp`);
    const fd = fs.openSync(temp, "wx", 0o600);
    try {
      fs.writeSync(fd, bytes);
      fs.fchmodSync(fd, mode & 0o7777);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, target);
    try {
      const dirFd = fs.openSync(path.dirname(target), "r");
      fs.fsyncSync(dirFd);
      fs.closeSync(dirFd);
    } catch {
      // directory fsync is best effort
    }
  }

  function scheduleNotify(paths) {
    const watched = [...new Set(paths)].filter((p) => isInside(config.projectRoot, p));
    if (watched.length === 0) return;
    setTimeout(() => notifyChanged(watched), 60).unref?.();
  }

  // With `shared` the token engine already holds the lock and has recovered any interrupted write.
  const lock = shared ? null : acquireLock(config.stateDir, { port });
  if (lock && !lock.ok) {
    readOnly.push({ code: "locked", message: `another dev server (pid ${lock.owner.pid}) holds ${lock.file}; run only one Storybook, or delete this file once that process has stopped` });
  } else if (lock) {
    const result = recoverUnfinished(journal, { writeFile: rawWrite, log: (m) => log.info(m) });
    if (result.restored.length) scheduleNotify(result.restored);
    if (result.conflicts.length) {
      readOnly.push({
        code: "recovery-required",
        message: "files of an interrupted write were changed afterwards; they are not overwritten. Compare them with the backups and resolve by hand.",
        details: result.conflicts.map((c) => ({ ...c, backup: path.join(config.stateDir, c.backup ?? "") })),
      });
    }
  }

  let queue = Promise.resolve();
  const serialize =
    shared?.serialize ??
    ((fn) => {
      const run = queue.then(fn, fn);
      queue = run.catch(() => undefined);
      return run;
    });

  function assertWritable(abs) {
    const chain = chains.get(abs);
    if (!chain) throw new ApiError("read-only", `${relW(abs)} is not in the writable set (objects added since Storybook started need a restart)`, { file: relW(abs) });
    const problems = writableProblems(abs, chain);
    if (problems.length) throw new ApiError("read-only", `${relW(abs)} cannot be written: ${problems.join(", ")}`, { file: relW(abs), problems });
  }

  function requireWritable() {
    if (readOnly.length) throw new ApiError("read-only", readOnly.map((r) => r.message).join(" "), { reasons: readOnly });
  }

  function requireNoAgentRun() {
    if (agent.runId) throw new ApiError("agent-run-active", "an AI run is in progress; try again when it has finished", { runId: agent.runId });
  }

  function writePlans(transactionId, plans) {
    const written = [];
    try {
      for (const plan of plans) {
        if (diskHash(fs.readFileSync(plan.abs)) !== plan.beforeHash) throw new ApiError("stale-before", `${relW(plan.abs)} changed while the transaction was running`);
        rawWrite(plan.abs, plan.newBytes);
        written.push(plan);
        if (diskHash(fs.readFileSync(plan.abs)) !== plan.afterHash) throw new ApiError("write-failed", `${relW(plan.abs)} did not read back as written`);
      }
    } catch (error) {
      const failedRestores = [];
      for (const plan of [...written].reverse()) {
        try {
          rawWrite(plan.abs, plan.beforeBytes);
          if (diskHash(fs.readFileSync(plan.abs)) !== plan.beforeHash) failedRestores.push(relW(plan.abs));
        } catch {
          failedRestores.push(relW(plan.abs));
        }
      }
      if (failedRestores.length) {
        journal.append({ type: "rollback-failed", applyId: transactionId, files: failedRestores });
        readOnly.push({ code: "rollback-failed", message: `rollback failed for ${failedRestores.join(", ")}; restore them from the backups by hand` });
      } else {
        journal.append({ type: "rolled-back", applyId: transactionId, reason: error.code ?? error.message });
      }
      scheduleNotify(written.map((p) => p.abs));
      throw error instanceof ApiError ? error : new ApiError("write-failed", error.message);
    }
  }

  async function lockForAgent(runId) {
    return serialize(async () => {
      requireWritable();
      requireNoAgentRun();
      agent.runId = runId;
    });
  }

  function unlockAgent(runId) {
    if (agent.runId === runId) agent.runId = null;
  }

  /**
   * Import what the scene gates accepted, as one transaction.
   * changes: [{ path (workspace-relative), role }]; snapshot: Map<path, sha256 hex> of the copy at creation.
   */
  async function importAgentChanges({ runId, copyRoot, snapshot, changes }) {
    return serialize(async () => {
      requireWritable();
      if (agent.runId !== runId) throw new ApiError("agent-run-active", "this AI run does not hold the write lock", { runId: agent.runId });
      const plain = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
      const plans = [];
      for (const change of changes) {
        const abs = path.join(config.workspaceRoot, change.path);
        assertWritable(abs);
        const current = fs.readFileSync(abs);
        if (plain(current) !== snapshot.get(change.path)) {
          throw new ApiError("stale-base", `${change.path} changed in the project while the AI was working; nothing was imported`, { file: change.path });
        }
        const newBytes = fs.readFileSync(path.join(copyRoot, change.path));
        plans.push({ abs, role: change.role, beforeBytes: current, beforeHash: diskHash(current), newBytes, afterHash: diskHash(newBytes) });
      }
      plans.sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9));
      const applyId = newApplyId("agent");
      const fileRecords = plans.map((p, i) => ({ path: p.abs, rel: relW(p.abs), role: p.role, beforeHash: p.beforeHash, afterHash: p.afterHash, backup: journal.backup(applyId, i, p.beforeBytes) }));
      journal.append({ type: "pending", applyId, kind: "agent-import", runId, files: fileRecords });
      writePlans(applyId, plans);
      journal.append({ type: "committed", applyId, checks: [] });
      scheduleNotify(plans.map((p) => p.abs));
      log.info(`imported AI run ${runId} as ${applyId}: ${fileRecords.map((f) => f.rel).join(", ")}`);
      return {
        applyId,
        files: fileRecords.map((f) => ({ file: f.rel, role: f.role, beforeHash: f.beforeHash, afterHash: f.afterHash, bytesBefore: plans.find((p) => p.abs === f.path).beforeBytes.length, bytesAfter: plans.find((p) => p.abs === f.path).newBytes.length })),
        checks: [],
        postApply: { status: "none", commands: [] },
      };
    });
  }

  /**
   * A direct swap (scene-swap.mjs planSwap): one file, recorded like an AI import (source "swap")
   * so the undo stack and recovery treat it the same way.
   */
  /** One direct write of a located place (a swap or a resize): whole-file backup, one undoable entry. The file's role is the same for both: a source file that places objects. */
  async function applyPlace(plan, source, record, said) {
    return serialize(async () => {
      requireWritable();
      requireNoAgentRun();
      assertWritable(plan.abs);
      const current = fs.readFileSync(plan.abs);
      if (!current.equals(plan.beforeBytes)) throw new ApiError("stale-file", `${plan.rel} changed after the object was located; locate it again`, { file: plan.rel });
      const step = { abs: plan.abs, role: "swap-source", beforeBytes: current, beforeHash: diskHash(current), newBytes: plan.newBytes, afterHash: diskHash(plan.newBytes) };
      const applyId = newApplyId(source);
      const files = [{ path: step.abs, rel: plan.rel, role: step.role, beforeHash: step.beforeHash, afterHash: step.afterHash, backup: journal.backup(applyId, 0, current) }];
      journal.append({ type: "pending", applyId, kind: "agent-import", source, [source]: record, files });
      writePlans(applyId, [step]);
      journal.append({ type: "committed", applyId, checks: [] });
      scheduleNotify([step.abs]);
      log.info(`${said} in ${plan.rel} as ${applyId}`);
      return { ok: true, applyId, file: plan.rel, line: plan.line, before: plan.before, after: plan.after };
    });
  }

  function applySwap(plan, { object, to }) {
    return applyPlace(plan, "swap", { object, to }, `swapped ${object} for ${to}`);
  }

  function applyResize(plan, { object, from, to }) {
    return applyPlace(plan, "resize", { object, from, to }, `resized ${object} from ${from} to ${to}`);
  }

  function latestUndoable(applyId, verb) {
    const stack = journal.undoStack();
    if (stack.length === 0) throw new ApiError("nothing-to-undo", `there is no apply to ${verb}`);
    const top = stack[stack.length - 1];
    if (applyId !== top) throw new ApiError("not-latest", `only the most recent apply can be ${verb === "skip" ? "skipped" : "undone"}`, { latest: top });
    return journal.transactions().get(top);
  }

  async function undo(body) {
    return serialize(async () => {
      requireWritable();
      requireNoAgentRun();
      const tx = latestUndoable(body?.applyId, "undo");
      const top = tx.applyId;
      const conflicts = [];
      for (const file of tx.pending.files) {
        let current = null;
        try {
          current = diskHash(fs.readFileSync(file.path));
        } catch {
          current = null;
        }
        if (current !== file.afterHash) conflicts.push({ file: file.rel, backup: path.join(config.stateDir, file.backup) });
      }
      if (conflicts.length) {
        throw new ApiError("undo-conflict", "files changed after the apply, so whole files cannot be restored; skip the entry (its backup is kept)", { conflicts, canReverse: false });
      }
      const plans = tx.pending.files.map((file) => {
        assertWritable(file.path);
        const current = fs.readFileSync(file.path);
        return { abs: file.path, role: file.role, beforeBytes: current, beforeHash: file.afterHash, newBytes: journal.readBackup(file.backup), afterHash: file.beforeHash };
      });
      const undoId = newApplyId("undo");
      journal.append({
        type: "pending",
        applyId: undoId,
        kind: "undo",
        undoes: top,
        files: plans.map((p, i) => ({ path: p.abs, rel: relW(p.abs), role: p.role, beforeHash: p.beforeHash, afterHash: p.afterHash, backup: journal.backup(undoId, i, p.beforeBytes) })),
      });
      writePlans(undoId, plans);
      journal.append({ type: "committed", applyId: undoId });
      journal.append({ type: "undone", applyId: top, by: undoId });
      scheduleNotify(plans.map((p) => p.abs));
      log.info(`undid ${top} (${undoId})`);
      return { ok: true, mode: "exact", undoId, undone: top, postApply: { status: "none", commands: [] }, files: plans.map((p) => ({ file: relW(p.abs), afterHash: p.afterHash })), expect: { css: [], tokens: [] } };
    });
  }

  async function skip(body) {
    return serialize(async () => {
      requireWritable();
      requireNoAgentRun();
      const stack = journal.undoStack();
      const top = stack[stack.length - 1];
      if (!top) throw new ApiError("nothing-to-undo", "there is no apply to skip");
      if (body?.applyId !== top) throw new ApiError("not-latest", "only the most recent apply can be skipped", { latest: top });
      journal.append({ type: "skipped", applyId: top });
      return { ok: true, skipped: top };
    });
  }

  function writableSet() {
    const unwritable = [];
    for (const target of targets) {
      const problems = chains.has(target) ? writableProblems(target, chains.get(target)) : ["not-enumerated"];
      if (problems.length) unwritable.push({ file: relW(target), problems });
    }
    return { files: targets.size, unwritable };
  }

  function applyReport(applyId) {
    const tx = journal.transactions().get(applyId);
    if (!tx?.pending) throw new ApiError("not-found", `no transaction ${applyId}`);
    return {
      ok: true,
      applyId,
      kind: tx.pending.kind,
      source: tx.pending.source ?? null,
      swap: tx.pending.swap ?? null,
      undoes: tx.pending.undoes ?? null,
      committedAt: tx.committed?.at ?? null,
      undoneBy: tx.undoneBy,
      skipped: tx.skipped,
      operations: [],
      files: tx.pending.files.map((f) => ({ file: f.rel, role: f.role })),
      documents: [],
      pending: [],
      verification: tx.verification,
      postApply: { status: "none", commands: [], results: [], stale: false },
    };
  }

  function state() {
    const transactions = journal.transactions();
    return {
      write: readOnly.length === 0,
      readOnlyReasons: readOnly,
      writableSet: writableSet(),
      pendingDocs: [],
      postApply: { commands: [], refused: [], running: false, last: null },
      governance: { componentSpecsDir: null, drift: null },
      undoStack: journal.undoStack().map((id) => {
        const tx = transactions.get(id);
        return { applyId: id, kind: tx.pending.kind, source: tx.pending.source ?? null, swap: tx.pending.swap ?? null, resize: tx.pending.resize ?? null, committedAt: tx.committed?.at ?? null, operations: [], files: tx.pending.files.map((f) => f.rel), verification: tx.verification };
      }),
      agentRunId: agent.runId,
      baseline: null,
    };
  }

  return { mode: "scene", undo, skip, applyReport, state, journal, readOnly, lockForAgent, unlockAgent, importAgentChanges, applySwap, applyResize, agentRunId: () => agent.runId };
}
