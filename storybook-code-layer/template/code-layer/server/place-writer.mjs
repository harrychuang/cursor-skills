// One direct write of one place in one source file: a swapped or resized 3D object (scene-engine.mjs) or a
// component's variant (transaction.mjs). Each engine hands over its own queue, guards and journal, so the write
// follows the same rules as its others: whole-file backup, one undoable entry recorded like an AI import with a
// `source`, and recovery after an interruption.
import fs from "node:fs";

import { ApiError } from "../shared/api-contract.mjs";
import { diskHash } from "./css-source.mjs";
import { newApplyId } from "./journal.mjs";

export function createPlaceWriter({ serialize, requireWritable, requireNoAgentRun, assertWritable, journal, writePlans, scheduleNotify, log }) {
  /**
   * plan: { abs, rel, beforeBytes, newBytes, line, before, after }; role: the file's role in the journal;
   * source: "swap", "resize" or "variant", also the key `record` is kept under; said: for the log.
   */
  return async function applyPlace(plan, { role, source, record, said }) {
    return serialize(async () => {
      requireWritable();
      requireNoAgentRun();
      assertWritable(plan.abs);
      const current = fs.readFileSync(plan.abs);
      if (!current.equals(plan.beforeBytes)) throw new ApiError("stale-file", `${plan.rel} changed after the place was located; locate it again`, { file: plan.rel });
      const step = { abs: plan.abs, role, beforeBytes: current, beforeHash: diskHash(current), newBytes: plan.newBytes, afterHash: diskHash(plan.newBytes) };
      const applyId = newApplyId(source);
      const files = [{ path: step.abs, rel: plan.rel, role: step.role, beforeHash: step.beforeHash, afterHash: step.afterHash, backup: journal.backup(applyId, 0, current) }];
      journal.append({ type: "pending", applyId, kind: "agent-import", source, [source]: record, files });
      writePlans(applyId, [step]);
      journal.append({ type: "committed", applyId, checks: [] });
      scheduleNotify([step.abs]);
      log.info(`${said} in ${plan.rel} as ${applyId}`);
      return { ok: true, applyId, file: plan.rel, line: plan.line, before: plan.before, after: plan.after };
    });
  };
}
