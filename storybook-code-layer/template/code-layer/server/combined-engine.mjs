// The write engine of a binding with a CSS token system and 3D writes
// (`tokens` with `scene.write` or `scene.swap`, since 1.11.0): the token engine
// (transaction.mjs) and the 3D engine (scene-engine.mjs) side by side, sharing
// one queue, one AI lock and one list of read-only reasons, so they write one at
// a time and an AI run or a read-only reason stops both. The token engine is
// created first: it takes the state directory's lock and recovers an
// interrupted write, for both.
//
// Both engines append to the same journal, so there is one undo stack. Undo,
// skip and reports go to the engine that wrote the entry, known by the roles of
// its files; an AI import goes to the engine of the request's scope.
import { createSceneEngine } from "./scene-engine.mjs";
import { createEngine } from "./transaction.mjs";

/** File roles only the 3D engine writes. */
export const SCENE_ROLES = new Set(["palette", "scene-source", "scene-output", "swap-source"]);

export function createCombinedEngine({ config, postcss, log = { info() {}, warn() {}, error() {} }, notifyChanged = () => {}, port = null }) {
  let queue = Promise.resolve();
  const serialize = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };
  const shared = { serialize, agent: { runId: null }, readOnly: [] };
  const token = createEngine({ config, postcss, log, notifyChanged, port, shared });
  const scene = createSceneEngine({ config, log, notifyChanged, port, shared });
  const journal = token.journal;

  /** The engine that wrote an entry: the 3D engine when any of its files has a 3D role; otherwise, or for an unknown id, the token engine (which answers not-found, not-latest or nothing-to-undo). */
  function writerOf(applyId) {
    const files = journal.transactions().get(applyId)?.pending?.files ?? [];
    return files.some((f) => SCENE_ROLES.has(f.role)) ? scene : token;
  }

  function state(index = null) {
    const own = token.state(index);
    const set = scene.state().writableSet;
    return {
      ...own,
      writableSet: { files: own.writableSet.files + set.files, unwritable: [...own.writableSet.unwritable, ...set.unwritable] },
    };
  }

  return {
    mode: "combined",
    token,
    scene,
    readOnly: shared.readOnly,
    journal,
    apply: token.apply,
    reverse: token.reverse,
    syncMirror: token.syncMirror,
    resolvePending: token.resolvePending,
    recordVerification: token.recordVerification,
    postApply: token.postApply,
    ensureBaseline: token.ensureBaseline,
    // The two engines skip the same way: the latest entry of the shared stack is marked skipped.
    skip: token.skip,
    undo: (body) => writerOf(body?.applyId).undo(body),
    applyReport: (applyId) => writerOf(applyId).applyReport(applyId),
    /** scope: "scene" for a 3D request (palette, sources, outputs), otherwise a request about an element (stylesheets). */
    importAgentChanges: ({ scope, ...rest }) => (scope === "scene" ? scene : token).importAgentChanges(rest),
    lockForAgent: token.lockForAgent,
    unlockAgent: token.unlockAgent,
    agentRunId: token.agentRunId,
    applyVariant: token.applyVariant,
    applySwap: scene.applySwap,
    applyResize: scene.applyResize,
    state,
  };
}
