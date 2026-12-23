// Swapping a placed 3D object for another listed one, or resizing it: the
// object list (names, front sizes, previews), where the story's code places
// the selected object, the direct swap or resize and its undo. After each, the
// canvas follows: the story updates through hot reload and the new (or the
// rescaled) object is selected.
import { EVENTS } from "../shared/protocol";
import { refreshServer } from "./actions";
import { getJson, postJson, type ApiError } from "./api";
import { emitToPreview } from "./channel";
import { store } from "./store";

export type SwapObject = { name: string; size: [number, number] | null; preview: boolean };
export type SwapCatalog = { objects: SwapObject[]; typescript: boolean; maxLines: number };
export type SwapCandidate = { file: string; hash: string; start: number; end: number; line: number; text: string; size: { start: number; end: number; value: number } | null };
export type Located = { problem: string | null; candidates: SwapCandidate[]; files: string[] };
/** The last direct swap or resize (`kind`; a resize has `from === to` and the sizes), for the report and its undo. */
export type SwapDone = { applyId: string; file: string; line: number; before: string; after: string; from: string; to: string; undone: boolean; kind?: "swap" | "resize"; sizeFrom?: number; sizeTo?: number };

let catalog: Promise<SwapCatalog | null> | null = null;

/** GET /scene/objects, once per page: null when the binding has no scene.swap. */
export function swapCatalog(): Promise<SwapCatalog | null> {
  catalog ??= getJson<SwapCatalog>("/scene/objects").then((result) => {
    if (!result.ok) catalog = null;
    return result.ok ? result.data : null;
  });
  return catalog;
}

const previews = new Map<string, Promise<string | null>>();

/** An object's preview image as a data URL, or null. */
export function previewUrl(name: string): Promise<string | null> {
  let found = previews.get(name);
  if (!found) {
    found = getJson<{ type: string; data: string }>(`/scene/preview/${encodeURIComponent(name)}`).then((result) => (result.ok ? `data:${result.data.type};base64,${result.data.data}` : null));
    previews.set(name, found);
  }
  return found;
}

export async function locateObject(storyFile: string, object: string): Promise<{ ok: true; located: Located } | { ok: false; error: ApiError }> {
  const result = await postJson<Located>("/scene/locate", { storyFile, object });
  return result.ok ? { ok: true, located: result.data } : { ok: false, error: result.error };
}

/**
 * The size that keeps the area seen from the front: old × √(old width × old height) ÷ √(new width × new height),
 * two decimals. Without both sizes, the current size.
 */
export function suggestedSize(current: number, from: SwapObject | undefined, to: SwapObject | undefined): number {
  if (!from?.size || !to?.size) return current;
  const value = (current * Math.sqrt(from.size[0] * from.size[1])) / Math.sqrt(to.size[0] * to.size[1]);
  return Math.round(value * 100) / 100;
}

/** Tell the canvas about a swap: before the write (it notes where the object is), after it, or that nothing was written. */
export function followSwap(phase: "expect" | "written" | "cancel", from: string, to: string): void {
  // `object`, not `from`: the envelope's own `from` says which side sent it.
  emitToPreview(EVENTS.selectSwapped, { phase, object: from, to });
}

/** A direct swap: one place, the name and, when given, its size. Written at once, undoable. */
export async function swapObject(from: string, to: string, candidate: SwapCandidate, size: number | null): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  const body = { object: from, to, candidate: { file: candidate.file, start: candidate.start, end: candidate.end, hash: candidate.hash }, ...(size !== null ? { size } : {}) };
  followSwap("expect", from, to);
  const result = await postJson<{ applyId: string; file: string; line: number; before: string; after: string }>("/scene/swap", body);
  if (!result.ok) {
    followSwap("cancel", from, to);
    return { ok: false, error: result.error };
  }
  const { applyId, file, line, before, after } = result.data;
  store.set({ lastSwap: { applyId, file, line, before, after, from, to, undone: false, kind: "swap" } });
  followSwap("written", from, to);
  void refreshServer();
  return { ok: true };
}

/** A direct resize: only that place's size number. Written at once, undoable; the canvas keeps the object selected. */
export async function resizeObject(object: string, candidate: SwapCandidate, size: number): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  const body = { object, candidate: { file: candidate.file, start: candidate.start, end: candidate.end, hash: candidate.hash }, size };
  followSwap("expect", object, object);
  const result = await postJson<{ applyId: string; file: string; line: number; before: string; after: string }>("/scene/resize", body);
  if (!result.ok) {
    followSwap("cancel", object, object);
    return { ok: false, error: result.error };
  }
  const { applyId, file, line, before, after } = result.data;
  store.set({ lastSwap: { applyId, file, line, before, after, from: object, to: object, undone: false, kind: "resize", sizeFrom: candidate.size?.value, sizeTo: Number(size.toFixed(3)) } });
  followSwap("written", object, object);
  void refreshServer();
  return { ok: true };
}

/** Undo the last direct swap or resize: the whole file back; the canvas follows the old object again. */
export async function undoSwap(): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  const done = store.get().lastSwap;
  if (!done || done.undone) return { ok: true };
  followSwap("expect", done.to, done.from);
  const result = await postJson<{ undoId: string }>("/undo", { applyId: done.applyId });
  if (!result.ok) {
    followSwap("cancel", done.to, done.from);
    return { ok: false, error: result.error };
  }
  store.set({ lastSwap: { ...done, undone: true } });
  followSwap("written", done.to, done.from);
  void refreshServer();
  return { ok: true };
}

/** An AI swap's import or its undo (`undone`), in the same phases. */
export function followAgentSwap(phase: "expect" | "written" | "cancel", from: string | null | undefined, to: string | null | undefined, undone = false): void {
  if (!from || !to) return;
  if (undone) followSwap(phase, to, from);
  else followSwap(phase, from, to);
}
