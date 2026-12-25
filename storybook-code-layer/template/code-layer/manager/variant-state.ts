// The state of component variants in the manager (since 1.17.0), apart from its logic (variants.ts), which uses the store.
import type { ComponentPropsPayload, PropValue } from "../shared/protocol";

export type VariantChange = { to: PropValue; before: string; after: string };
export type VariantProp = {
  name: string;
  kind: "options" | "boolean";
  options?: string[];
  defaultValue: PropValue | null;
  /** What the canvas shows; null when the prop is not set. */
  value: PropValue | null;
  /** Why it cannot be changed here, or null. */
  blocked: string | null;
  place: { file: string; line: number; kind: "jsx" | "story-args" } | null;
  changes: VariantChange[];
};
export type VariantInspection = { component: string | null; candidate: number | null; props: VariantProp[]; fileHash: string | null };

export type VariantState = {
  /** The preview's report for the current selection. */
  report: ComponentPropsPayload | null;
  inspection: VariantInspection | null;
  loading: boolean;
  error: string | null;
  draft: { prop: string; to: PropValue } | null;
  busy: boolean;
  /** The last one written: `canvas` says whether the canvas shows it yet. */
  last: {
    applyId: string;
    component: string;
    prop: string;
    from: PropValue | null;
    to: PropValue;
    file: string;
    line: number;
    before: string;
    after: string;
    canvas: "waiting" | "shown" | "not-shown";
    undone: boolean;
    error: string | null;
  } | null;
};

export const IDLE_VARIANT: VariantState = { report: null, inspection: null, loading: false, error: null, draft: null, busy: false, last: null };
