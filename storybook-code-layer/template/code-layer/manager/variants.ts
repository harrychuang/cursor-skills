// Switching a component's variant (since 1.17.0): what the preview reports about the components around the
// selection, what the server says each of the nearest one's props may be and where it is written, the choice
// being previewed, and the last one written with its undo. One prop of one component at a time.
import { EVENTS, type ComponentPropsPayload, type PropValue, type VariantCommand, type VariantResultPayload } from "../shared/protocol";
import { refreshServer } from "./actions";
import { postJson } from "./api";
import { emitToPreview } from "./channel";
import { store } from "./store";
import { storyFileOf } from "./storybook";
import type { VariantInspection, VariantProp, VariantState } from "./variant-state";

export type { VariantProp } from "./variant-state";

const set = (patch: Partial<VariantState>) => store.set({ variant: { ...store.get().variant, ...patch } });
const send = (command: VariantCommand) => emitToPreview(EVENTS.variant, command);

/** The place an inspection is about: a new one keeps the choice being previewed only when it is the same. */
const placeKey = (report: ComponentPropsPayload | null, inspection: VariantInspection | null) => {
  const candidate = report && inspection?.candidate !== null && inspection?.candidate !== undefined ? report.candidates[inspection.candidate] : null;
  return candidate ? JSON.stringify([candidate.component, candidate.frame, inspection!.fileHash]) : null;
};

const request = (report: ComponentPropsPayload) => {
  const storyId = store.get().status?.storyId ?? "";
  return { storyId, storyFile: storyFileOf(storyId), candidates: report.candidates.map(({ component, frame, values }) => ({ component, frame, values })) };
};

let sequence = 0;

/** The selection changed, or was read again after a render. */
export async function componentPropsArrived(report: ComponentPropsPayload): Promise<void> {
  const mine = ++sequence;
  const before = store.get().variant;
  if (report.support !== "ok") {
    set({ report, inspection: null, loading: false, error: null, draft: null });
    return;
  }
  set({ report, loading: true });
  const result = await postJson<VariantInspection>("/variants/inspect", request(report));
  if (mine !== sequence) return;
  if (!result.ok) {
    if (store.get().variant.draft) send({ phase: "clear" });
    // A server without the routes (read-only from the start) offers nothing here.
    set({ inspection: null, loading: false, draft: null, error: result.error.code === "not-found" ? null : result.error.code });
    return;
  }
  const inspection = result.data;
  const draft = store.get().variant.draft;
  const same = placeKey(before.report, before.inspection) !== null && placeKey(before.report, before.inspection) === placeKey(report, inspection);
  if (draft && !same) send({ phase: "clear" });
  set({ inspection, loading: false, error: null, draft: same ? draft : null });
}

export function selectionCleared(): void {
  sequence += 1;
  set({ report: null, inspection: null, loading: false, error: null, draft: null });
}

export const shownValue = (prop: VariantProp): PropValue | null => prop.value ?? prop.defaultValue ?? (prop.kind === "boolean" ? false : null);

/** Preview another value; the value the source gives ends the preview. */
export function chooseVariant(prop: VariantProp, to: PropValue): void {
  const { report, inspection } = store.get().variant;
  if (!report || inspection?.candidate === null || inspection?.candidate === undefined) return;
  if (to === shownValue(prop)) {
    cancelVariant();
    return;
  }
  set({ draft: { prop: prop.name, to }, error: null });
  send({ phase: "show", traceId: report.traceId, candidate: inspection.candidate, prop: prop.name, to });
}

export function cancelVariant(): void {
  send({ phase: "clear" });
  set({ draft: null, error: null });
}

export async function applyVariant(): Promise<void> {
  const { report, inspection, draft, busy } = store.get().variant;
  if (!report || !inspection?.component || !inspection.fileHash || !draft || busy) return;
  const from = inspection.props.find((p) => p.name === draft.prop)?.value ?? null;
  set({ busy: true, error: null });
  const result = await postJson<{ applyId: string; file: string; line: number; before: string; after: string }>("/variants/apply", { ...request(report), prop: draft.prop, to: draft.to, fileHash: inspection.fileHash });
  if (!result.ok) {
    set({ busy: false, error: result.error.code });
    return;
  }
  const { applyId, file, line, before, after } = result.data;
  set({ busy: false, draft: null, last: { applyId, component: inspection.component, prop: draft.prop, from, to: draft.to, file, line, before, after, canvas: "waiting", undone: false, error: null } });
  send({ phase: "follow", id: applyId, component: inspection.component, prop: draft.prop, value: draft.to });
  void refreshServer();
}

export async function undoVariant(): Promise<void> {
  const { last, busy } = store.get().variant;
  if (!last || last.undone || busy) return;
  set({ busy: true });
  const result = await postJson<{ undoId: string }>("/undo", { applyId: last.applyId });
  if (!result.ok) {
    set({ busy: false, last: { ...last, error: result.error.code } });
    return;
  }
  set({ busy: false, last: { ...last, undone: true, canvas: "waiting", error: null } });
  send({ phase: "follow", id: result.data.undoId, component: last.component, prop: last.prop, value: last.from });
  void refreshServer();
}

export function variantResultArrived(result: VariantResultPayload): void {
  const { last } = store.get().variant;
  if (result.kind === "dropped") {
    set({ draft: null });
    return;
  }
  if (last && (last.undone || last.applyId === result.id)) set({ last: { ...last, canvas: result.reached ? "shown" : "not-shown" } });
}

export function dismissVariant(): void {
  set({ last: null });
}

export function reloadPreview(): void {
  emitToPreview(EVENTS.reload, {});
}
