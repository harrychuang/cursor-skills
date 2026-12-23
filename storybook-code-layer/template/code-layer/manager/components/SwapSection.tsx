// "Swap for…": replace the selected 3D object, where the story's code places
// it, with another object of the binding's list. Swap writes that one place at
// once (undoable from the report below); Ask AI hands it to the agent, whose
// diff is shown before anything is written. Shown only with scene.swap.
import React, { useEffect, useState } from "react";

import { t, tCode } from "../../shared/i18n";
import type { ElementTrace } from "../../shared/protocol";
import { openAgentDialog } from "../agent";
import { CloseIcon } from "../icons";
import { store, useStore } from "../store";
import { storyFileOf } from "../storybook";
import { previewUrl, suggestedSize, swapCatalog, swapObject, undoSwap, type SwapCatalog } from "../swap";
import { Button, Detail, Headline, IconButton, MoreButton, Note, Option, Options, ReportBox, ReportLine, Search, Section, SectionHead, StatusIcon, Warn } from "../styles";
import { agentUnavailable } from "./AgentDialog";
import { placeLabel, uniformScale, useLocatedPlaces } from "./Places";

const number = (value: number) => String(Number(value.toFixed(2)));
/** A size as the code holds it: at most three decimals, as the server writes it. */
export const exactSize = (value: number) => String(Number(value.toFixed(3)));
const errorText = (code: string) => tCode("error", code, "error.unknown", { code });

function Preview({ name }: { name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void previewUrl(name).then((found) => {
      if (live) setUrl(found);
    });
    return () => {
      live = false;
    };
  }, [name]);
  return url ? <img src={url} alt="" width={24} height={24} style={{ objectFit: "contain", borderRadius: 4, display: "block" }} /> : <span />;
}

/** Choosable rows answer Enter and Space like a click. */
const pressable = (onPick: () => void) => ({
  tabIndex: 0,
  onClick: onPick,
  onKeyDown: (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPick();
    }
  },
});

export function SwapSection({ trace }: { trace: ElementTrace }) {
  const object = trace.scene?.component ?? null;
  const units = trace.scene?.units ?? null;
  const [catalog, setCatalog] = useState<SwapCatalog | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  // What the person typed in the size field, for one target and one place; otherwise the field shows the suggestion.
  const [edited, setEdited] = useState<{ key: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastSwap = useStore((s) => s.lastSwap);
  const status = useStore((s) => s.agent.status);
  const agentRunning = useStore((s) => Boolean(s.agent.run && !s.agent.run.final));
  const storyFile = storyFileOf(trace.storyId);
  // The selected object's own scale, when it is the same on every axis: the place whose size number equals it is likely the one.
  const uniform = uniformScale(trace);

  useEffect(() => {
    let live = true;
    void swapCatalog().then((found) => {
      if (live) setCatalog(found);
    });
    return () => {
      live = false;
    };
  }, []);

  // Where the story places the object: looked up when the section opens, and again after a swap, a resize or an undo changed the code.
  const { located, problem, chosen, setChosen, matched, round, locateAgain } = useLocatedPlaces({ open, object, storyFile, catalog, uniform });
  useEffect(() => {
    setError(null);
  }, [open, object, storyFile, catalog, lastSwap?.applyId, lastSwap?.undone, round]);

  // Another object selected: start over.
  useEffect(() => {
    setTarget(null);
    setQuery("");
  }, [object]);

  const objects = catalog?.objects ?? [];
  const candidate = located && chosen !== null ? located.candidates[chosen] ?? null : null;

  if (!object || !catalog) return null;

  // The size field: the suggestion that keeps the front area (or the current size) for this target and place, until the person types another.
  const sizeKey = candidate && target ? `${target}|${candidate.file}|${candidate.start}|${candidate.size?.value ?? ""}` : "";
  const suggestion = candidate?.size && target ? String(suggestedSize(candidate.size.value, objects.find((o) => o.name === object), objects.find((o) => o.name === target))) : "";
  const size = edited && edited.key === sizeKey ? edited.text : suggestion;

  const needle = query.trim().toLowerCase();
  const list = objects.filter((o) => o.name !== object && o.name.toLowerCase().includes(needle));
  const sizeValue = size.trim() === "" ? null : Number(size);
  const sizeBad = Boolean(candidate?.size) && sizeValue !== null && !(Number.isFinite(sizeValue) && sizeValue >= 0.01 && sizeValue <= 100);
  const several = (located?.candidates.length ?? 0) > 1;
  const swapBlocked = !target
    ? t("swap.chooseTarget")
    : problem
      ? errorText(problem)
      : !located
        ? t("swap.locating")
        : !candidate
          ? t("swap.chooseCandidate")
          : agentRunning
            ? errorText("agent-run-active")
            : sizeBad
              ? t("swap.sizeInvalid")
              : null;
  const agentBlocked = !target ? t("swap.chooseTarget") : status && status.ready && status.kinds && !status.kinds.swap ? t("swap.agentNoSwap") : agentUnavailable(status) ?? (problem && problem !== "swap-not-found" ? errorText(problem) : null);

  const swap = async () => {
    if (!candidate || !target || swapBlocked) return;
    setBusy(true);
    setError(null);
    const result = await swapObject(object, target, candidate, candidate.size ? sizeValue : null);
    setBusy(false);
    if (!result.ok) {
      setError(result.error.code);
      if (result.error.code === "stale-file") locateAgain();
    }
  };

  return (
    <Section data-code-layer-section="scene-swap" data-open={open ? "true" : "false"}>
      <SectionHead>
        <span>{t("swap.section")}</span>
        <MoreButton type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-code-layer-action="swap-toggle">
          {open ? t("swap.hide") : t("swap.show")}
        </MoreButton>
      </SectionHead>
      {open ? (
        <>
          <Search
            value={query}
            placeholder={t("swap.filter", { count: objects.length - 1 })}
            aria-label={t("swap.filter", { count: objects.length - 1 })}
            data-code-layer-swap-filter
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
            onKeyDown={(event: React.KeyboardEvent) => event.stopPropagation()}
          />
          <Options role="listbox" aria-label={t("swap.listLabel")} style={{ maxHeight: 186 }}>
            {list.map((o) => (
              <Option
                key={o.name}
                role="option"
                aria-selected={o.name === target}
                active={o.name === target}
                disabled={false}
                data-code-layer-swap-object={o.name}
                style={{ gridTemplateColumns: "24px minmax(0, 1fr) auto", height: 30 }}
                {...pressable(() => setTarget(o.name))}
              >
                {o.preview ? <Preview name={o.name} /> : <span />}
                <span>{o.name}</span>
                <span>{o.size ? `${number(o.size[0])} × ${number(o.size[1])}${units ? ` ${units}` : ""}` : ""}</span>
              </Option>
            ))}
            {list.length === 0 ? <Note>{t("swap.noMatch")}</Note> : null}
          </Options>
          {target ? (
            <>
              {located && located.candidates.length > 0 ? <Note>{t(several ? "swap.whereMany" : "swap.whereOne", { object, count: located.candidates.length })}</Note> : null}
              {matched !== null && chosen === matched && uniform !== null ? <Note data-code-layer-swap-matched>{t("swap.matchedScale", { size: number(uniform) })}</Note> : null}
              {located && located.candidates.length > 0 ? (
                <Options role="radiogroup" aria-label={t("swap.whereLabel", { object })} style={{ maxHeight: 132 }}>
                  {located.candidates.map((c, i) => (
                    <Option
                      key={`${c.file}:${c.start}`}
                      role="radio"
                      aria-checked={chosen === i}
                      active={chosen === i}
                      disabled={false}
                      title={`${c.file}:${c.line}\n${c.text}`}
                      data-code-layer-swap-candidate={`${c.file}:${c.line}`}
                      {...pressable(() => setChosen(i))}
                    >
                      <span aria-hidden>{chosen === i ? "●" : "○"}</span>
                      <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 10.5 }}>{c.text}</span>
                      <span>{placeLabel(located, i)}</span>
                    </Option>
                  ))}
                </Options>
              ) : null}
              {candidate?.size ? (
                <Note style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <label htmlFor="code-layer-swap-size">{t("swap.size")}</label>
                  <Search
                    id="code-layer-swap-size"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    value={size}
                    data-code-layer-swap-size
                    style={{ width: 76, margin: 0, height: 22 }}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => setEdited({ key: sizeKey, text: event.target.value })}
                    onKeyDown={(event: React.KeyboardEvent) => event.stopPropagation()}
                  />
                  <span>{t("swap.sizeWas", { size: number(candidate.size.value) })}</span>
                </Note>
              ) : null}
              {candidate?.size && objects.find((o) => o.name === object)?.size && objects.find((o) => o.name === target)?.size ? <Note>{t("swap.sizeHint")}</Note> : null}
              {candidate ? (
                <Note data-code-layer-swap-summary>
                  {candidate.size && sizeValue !== null && !sizeBad
                    ? t("swap.summarySize", { from: object, to: target, before: number(candidate.size.value), after: number(sizeValue) })
                    : t("swap.summary", { from: object, to: target })}
                </Note>
              ) : null}
            </>
          ) : null}
          {target && (problem || agentRunning || sizeBad) && swapBlocked ? (
            <Note data-code-layer-swap-blocked>
              <Warn>{swapBlocked}</Warn>
              {problem === "swap-not-found" && !agentBlocked ? ` ${t("swap.tryAgent")}` : ""}
            </Note>
          ) : null}
          {error ? (
            <Note data-code-layer-swap-error={error}>
              <Warn>{errorText(error)}</Warn>
            </Note>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, padding: "0 10px 8px" }}>
            <Button type="button" disabled={Boolean(agentBlocked)} title={agentBlocked ?? t("swap.agentHint")} onClick={() => openAgentDialog({ to: target })} data-code-layer-action="swap-agent">
              {t("swap.agent")}
            </Button>
            <Button type="button" primary disabled={Boolean(swapBlocked) || busy} title={swapBlocked ?? t("swap.swapHint")} onClick={() => void swap()} data-code-layer-action="swap-apply">
              {t("swap.apply")}
            </Button>
          </div>
        </>
      ) : null}
    </Section>
  );
}

/** The last direct swap or resize, at the bottom of the inspector whatever is selected: what changed, and its undo. */
export function SwapReport() {
  const done = useStore((s) => s.lastSwap);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!done) return null;
  const undo = async () => {
    setBusy(true);
    setError(null);
    const result = await undoSwap();
    setBusy(false);
    if (!result.ok) setError(result.error.code);
  };
  return (
    <ReportBox data-code-layer-swap-report={done.undone ? "undone" : "swapped"} data-kind={done.kind ?? "swap"} data-apply={done.applyId}>
      <ReportLine>
        <StatusIcon tone={done.undone ? "muted" : "verified"}>{done.undone ? "–" : "✓"}</StatusIcon>
        <Headline title={t("report.record", { id: done.applyId })}>
          {done.kind === "resize"
            ? done.undone
              ? t("resize.report.undone", { object: done.from, size: exactSize(done.sizeFrom ?? 0) })
              : t("resize.report.done", { object: done.from, from: exactSize(done.sizeFrom ?? 0), to: exactSize(done.sizeTo ?? 0) })
            : done.undone
              ? t("swap.report.undone", { from: done.from, to: done.to })
              : t("swap.report.done", { from: done.from, to: done.to })}
        </Headline>
        {!done.undone ? (
          <Button type="button" disabled={busy} onClick={() => void undo()} data-code-layer-action="swap-undo">
            {t("swap.report.undo")}
          </Button>
        ) : null}
        <IconButton type="button" aria-label={t("agent.dismiss")} title={t("agent.dismiss")} onClick={() => store.set({ lastSwap: null })} data-code-layer-action="swap-report-dismiss" style={{ width: 20, height: 20 }}>
          <CloseIcon />
        </IconButton>
      </ReportLine>
      <Detail data-code-layer-swap-file>{t("swap.report.where", { file: done.file, line: done.line })}</Detail>
      <Detail style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 10.5 }}>
        <div style={{ color: "#E8590C" }}>{`- ${done.before}`}</div>
        <div style={{ color: "#2F9E44" }}>{`+ ${done.after}`}</div>
      </Detail>
      {error ? (
        <Detail>
          <Warn>{errorText(error)}</Warn>
        </Detail>
      ) : null}
    </ReportBox>
  );
}
