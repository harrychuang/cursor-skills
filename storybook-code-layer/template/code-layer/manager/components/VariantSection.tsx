// The selected component's variants: a list for a choice between strings, a switch for a boolean. A choice shows
// on the canvas at once; what it would change in the code, and how many components with it, is shown before
// Apply writes it. A prop that cannot be changed here is listed with the reason.
import React, { useEffect, useState } from "react";

import { t, tCode } from "../../shared/i18n";
import type { PropValue } from "../../shared/protocol";
import { CloseIcon } from "../icons";
import { useStore } from "../store";
import { argChangedInControls } from "../storybook";
import { ACCENT, Button, Detail, Headline, IconButton, LinkButton, Note, ReportBox, ReportLine, RowLabel, Section, SectionHead, Select, StatusIcon, Switch, VariantRow, Warn } from "../styles";
import { applyVariant, cancelVariant, chooseVariant, dismissVariant, reloadPreview, shownValue, undoVariant, type VariantProp } from "../variants";

const errorText = (code: string) => tCode("error", code, "error.unknown", { code });
const valueText = (value: PropValue | null) => (value === null ? t("variant.unset") : typeof value === "boolean" ? t(value ? "variant.on" : "variant.off") : value);
const mono = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 10.5, whiteSpace: "pre-wrap" as const, wordBreak: "break-word" as const };

function Diff({ before, after }: { before: string; after: string }) {
  return (
    <div style={mono}>
      <div style={{ color: "#E8590C" }}>{before.split("\n").map((line) => `- ${line}`).join("\n")}</div>
      <div style={{ color: "#2F9E44" }}>{after.split("\n").map((line) => `+ ${line}`).join("\n")}</div>
    </div>
  );
}

function PropRow({ prop, draft, reason }: { prop: VariantProp; draft: PropValue | null; reason: string | null }) {
  const now = shownValue(prop);
  const value = draft ?? now;
  const id = `code-layer-variant-${prop.name}`;
  const inherits = prop.value === null && prop.defaultValue !== null && draft === null;
  return (
    <>
      <VariantRow data-code-layer-variant-prop={prop.name} data-value={String(value)} data-blocked={prop.blocked ?? (reason ? "controls" : "")} data-default={inherits ? "true" : "false"} data-staged={draft === null ? "false" : "true"}>
        <RowLabel title={prop.name} style={draft === null ? undefined : { color: ACCENT }}>
          <label htmlFor={id}>{prop.name}</label>
        </RowLabel>
        {prop.kind === "options" ? (
          <Select id={id} value={value === null ? "" : String(value)} disabled={Boolean(reason)} title={reason ?? undefined} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => chooseVariant(prop, event.target.value)} onKeyDown={(event: React.KeyboardEvent) => event.stopPropagation()}>
            {value === null ? (
              <option value="" disabled>
                {t("variant.unset")}
              </option>
            ) : null}
            {(prop.options ?? []).map((option) => (
              <option key={option} value={option}>
                {option === prop.defaultValue ? t("variant.default", { value: option }) : option}
              </option>
            ))}
          </Select>
        ) : (
          <Switch id={id} type="button" role="switch" aria-checked={value === true} on={value === true} disabled={Boolean(reason)} title={reason ?? undefined} onClick={() => chooseVariant(prop, value !== true)}>
            <span />
          </Switch>
        )}
      </VariantRow>
      {reason ? (
        <Note data-code-layer-variant-reason={prop.name} style={{ paddingLeft: 12, paddingBottom: 4 }}>
          {reason}
        </Note>
      ) : null}
    </>
  );
}

export function VariantSection() {
  const { report, inspection, loading, error, draft, busy } = useStore((s) => s.variant);
  const storyId = useStore((s) => s.status?.storyId ?? null);
  const writable = useStore((s) => Boolean(s.session?.capabilities.write) && !s.session?.readOnly && !s.server?.readOnly?.active);
  const agentRunning = useStore((s) => Boolean(s.agent.run && !s.agent.run.final));
  const [slow, setSlow] = useState(false);

  // The first look reads the project's types; a short wait says nothing, so the section does not flash by.
  const waiting = loading && !inspection;
  useEffect(() => {
    setSlow(false);
    if (!waiting) return undefined;
    const timer = window.setTimeout(() => setSlow(true), 300);
    return () => window.clearTimeout(timer);
  }, [waiting, report?.traceId]);

  if (!report || report.support === "none") return null;
  const head = (name: string | null) => (
    <SectionHead>
      <span>{t("variant.section")}</span>
      {name ? <span style={{ fontWeight: 400 }}>{name}</span> : null}
    </SectionHead>
  );
  if (report.support === "unsupported") {
    return (
      <Section data-code-layer-section="variants" data-state="unsupported">
        {head(null)}
        <Note>{t("variant.unsupported")}</Note>
      </Section>
    );
  }
  if (error && !inspection) {
    return (
      <Section data-code-layer-section="variants" data-state="error">
        {head(null)}
        <Note data-code-layer-variant-error={error}>
          <Warn>{errorText(error)}</Warn>{" "}
          {error === "variant-place-outdated" ? (
            <LinkButton type="button" onClick={reloadPreview} data-code-layer-action="variant-reload">
              {t("variant.reload")}
            </LinkButton>
          ) : null}
        </Note>
      </Section>
    );
  }
  if (waiting && slow) {
    return (
      <Section data-code-layer-section="variants" data-state="loading">
        {head(null)}
        <Note>{t("variant.loading")}</Note>
      </Section>
    );
  }
  if (!inspection || inspection.props.length === 0) return null;

  const reasonOf = (prop: VariantProp) =>
    (prop.place?.kind === "story-args" || prop.blocked === "variant-not-found") && argChangedInControls(storyId, prop.name) ? t("variant.blocked.controls") : prop.blocked ? tCode("variant.blocked", prop.blocked, "variant.blocked.unknown") : null;
  const chosen = draft ? inspection.props.find((p) => p.name === draft.prop) ?? null : null;
  const change = chosen?.changes.find((c) => c.to === draft?.to) ?? null;
  const same = inspection.candidate === null ? 1 : report.candidates[inspection.candidate]?.same ?? 1;
  const applyBlocked = !writable ? t("apply.hintReadOnly") : agentRunning ? errorText("agent-run-active") : chosen && reasonOf(chosen);

  return (
    <Section data-code-layer-section="variants" data-state="ready" data-component={inspection.component ?? ""}>
      {head(inspection.component)}
      {inspection.props.map((prop) => (
        <PropRow key={prop.name} prop={prop} draft={draft?.prop === prop.name ? draft.to : null} reason={reasonOf(prop)} />
      ))}
      {chosen?.place && change ? (
        <div data-code-layer-variant-draft={chosen.name} style={{ paddingTop: 4 }}>
          <Note data-code-layer-variant-place={`${chosen.place.file}:${chosen.place.line}`} style={{ wordBreak: "break-word" }}>
            {t(chosen.place.kind === "story-args" ? "variant.whereStory" : "variant.where", { file: chosen.place.file, line: chosen.place.line })}
            <Diff before={change.before} after={change.after} />
          </Note>
          <Note data-code-layer-variant-same={same}>{chosen.place.kind === "story-args" ? t("variant.sameStory") : same > 1 ? <Warn>{t("variant.sameMany", { count: same })}</Warn> : t("variant.sameOne")}</Note>
          {error || applyBlocked ? (
            <Note data-code-layer-variant-error={error ?? "blocked"}>
              <Warn>{error ? errorText(error) : applyBlocked}</Warn>
            </Note>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, padding: "0 10px 8px" }}>
            <Button type="button" onClick={cancelVariant} data-code-layer-action="variant-cancel">
              {t("variant.cancel")}
            </Button>
            <Button type="button" primary disabled={busy || loading || Boolean(applyBlocked)} title={applyBlocked || t("variant.applyHint")} onClick={() => void applyVariant()} data-code-layer-action="variant-apply">
              {t("variant.apply")}
            </Button>
          </div>
        </div>
      ) : null}
    </Section>
  );
}

/** The last variant written, at the bottom of the inspector whatever is selected: what changed, whether the canvas shows it, and its undo. */
export function VariantReport() {
  const last = useStore((s) => s.variant.last);
  const busy = useStore((s) => s.variant.busy);
  if (!last) return null;
  const waiting = last.canvas === "waiting";
  const tone = last.undone ? "muted" : last.canvas === "shown" ? "verified" : waiting ? "muted" : "error";
  return (
    <ReportBox data-code-layer-variant-report={last.undone ? "undone" : "applied"} data-canvas={last.canvas} data-apply={last.applyId}>
      <ReportLine>
        <StatusIcon tone={tone}>{last.undone ? "–" : last.canvas === "shown" ? "✓" : waiting ? "…" : "!"}</StatusIcon>
        <Headline title={t("report.record", { id: last.applyId })}>
          {last.undone ? t("variant.report.undone", { component: last.component, prop: last.prop }) : t("variant.report.done", { component: last.component, prop: last.prop, from: valueText(last.from), to: valueText(last.to) })}
        </Headline>
        {!last.undone ? (
          <Button type="button" disabled={busy} onClick={() => void undoVariant()} data-code-layer-action="variant-undo">
            {t("variant.report.undo")}
          </Button>
        ) : null}
        <IconButton type="button" aria-label={t("agent.dismiss")} title={t("agent.dismiss")} onClick={dismissVariant} data-code-layer-action="variant-report-dismiss" style={{ width: 20, height: 20 }}>
          <CloseIcon />
        </IconButton>
      </ReportLine>
      {waiting ? <Detail>{t("variant.report.waiting")}</Detail> : null}
      {last.canvas === "not-shown" ? (
        <Detail>
          <Warn>{t(last.undone ? "variant.report.undoneNotShown" : "variant.report.notShown")}</Warn>{" "}
          <LinkButton type="button" onClick={reloadPreview}>
            {t("variant.reload")}
          </LinkButton>
        </Detail>
      ) : null}
      <Detail data-code-layer-variant-file>{t("variant.report.where", { file: last.file, line: last.line })}</Detail>
      <Detail>
        <Diff before={last.undone ? last.after : last.before} after={last.undone ? last.before : last.after} />
      </Detail>
      {last.error ? (
        <Detail>
          <Warn>{errorText(last.error)}</Warn>
        </Detail>
      ) : null}
    </ReportBox>
  );
}
