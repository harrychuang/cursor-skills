// "Size": change the selected 3D object's size where the story's code places
// it. Only that place's size number is rewritten, at once, undoable from the
// report below; the canvas keeps the object selected. Shown with scene.swap,
// whose locator and files it shares.
import React, { useEffect, useState } from "react";

import { t, tCode } from "../../shared/i18n";
import type { ElementTrace } from "../../shared/protocol";
import { useStore } from "../store";
import { storyFileOf } from "../storybook";
import { resizeObject, swapCatalog, type SwapCatalog } from "../swap";
import { Button, MoreButton, Note, Option, Options, Search, Section, SectionHead, Warn } from "../styles";
import { placeLabel, uniformScale, useLocatedPlaces } from "./Places";
import { exactSize } from "./SwapSection";

const errorText = (code: string) => tCode("error", code, "error.unknown", { code });

export function ResizeSection({ trace }: { trace: ElementTrace }) {
  const object = trace.scene?.component ?? null;
  const [catalog, setCatalog] = useState<SwapCatalog | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  // What the person typed, for one place and its current size; otherwise the field shows the current size.
  const [edited, setEdited] = useState<{ key: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastSwap = useStore((s) => s.lastSwap);
  const agentRunning = useStore((s) => Boolean(s.agent.run && !s.agent.run.final));
  const storyFile = storyFileOf(trace.storyId);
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

  const { located, problem, chosen, setChosen, matched, round, locateAgain } = useLocatedPlaces({ open, object, storyFile, catalog, uniform });
  useEffect(() => {
    setError(null);
  }, [open, object, storyFile, catalog, lastSwap?.applyId, lastSwap?.undone, round]);

  if (!object || !catalog) return null;

  const candidate = located && chosen !== null ? located.candidates[chosen] ?? null : null;
  const sizeKey = candidate ? `${candidate.file}|${candidate.start}|${candidate.size?.value ?? ""}` : "";
  const current = candidate?.size ? exactSize(candidate.size.value) : "";
  const typed = Boolean(edited && edited.key === sizeKey);
  const size = typed ? edited!.text : current;
  const sizeValue = size.trim() === "" ? null : Number(size);
  const sizeBad = sizeValue === null || !(Number.isFinite(sizeValue) && sizeValue >= 0.01 && sizeValue <= 100);
  const unchanged = Boolean(candidate?.size) && !sizeBad && Number(sizeValue!.toFixed(3)) === candidate!.size!.value;
  const several = (located?.candidates.length ?? 0) > 1;
  const blocked = problem
    ? errorText(problem)
    : !located
      ? t("swap.locating")
      : !candidate
        ? t("swap.chooseCandidate")
        : !candidate.size
          ? t("resize.noSize")
          : agentRunning
            ? errorText("agent-run-active")
            : sizeBad
              ? t("swap.sizeInvalid")
              : unchanged
                ? t("resize.unchanged")
                : null;
  // Said under the field when it is a reason to act on; "the same size" is the field's starting state and stays in the button's tooltip.
  const showBlocked = Boolean(blocked) && (Boolean(problem) || (candidate !== null && !candidate.size) || agentRunning || (typed && sizeBad));

  const apply = async () => {
    if (!candidate || blocked || busy || sizeValue === null) return;
    setBusy(true);
    setError(null);
    const result = await resizeObject(object, candidate, sizeValue);
    setBusy(false);
    if (!result.ok) {
      setError(result.error.code);
      if (result.error.code === "stale-file") locateAgain();
    } else setEdited(null);
  };

  return (
    <Section data-code-layer-section="scene-resize" data-open={open ? "true" : "false"}>
      <SectionHead>
        <span>{t("resize.section")}</span>
        <MoreButton type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-code-layer-action="resize-toggle">
          {open ? t("swap.hide") : t("swap.show")}
        </MoreButton>
      </SectionHead>
      {open ? (
        <>
          {located && located.candidates.length > 0 ? <Note>{t(several ? "resize.whereMany" : "resize.whereOne", { object, count: located.candidates.length })}</Note> : null}
          {matched !== null && chosen === matched && uniform !== null ? <Note data-code-layer-resize-matched>{t("swap.matchedScale", { size: exactSize(uniform) })}</Note> : null}
          {located && located.candidates.length > 0 ? (
            <Options role="radiogroup" aria-label={t("swap.whereLabel", { object })} style={{ maxHeight: 132 }}>
              {located.candidates.map((c, i) => (
                <Option
                  key={`${c.file}:${c.start}`}
                  role="radio"
                  aria-checked={chosen === i}
                  active={chosen === i}
                  disabled={false}
                  tabIndex={0}
                  title={`${c.file}:${c.line}\n${c.text}`}
                  data-code-layer-resize-candidate={`${c.file}:${c.line}`}
                  data-size={c.size ? String(c.size.value) : ""}
                  onClick={() => setChosen(i)}
                  onKeyDown={(event: React.KeyboardEvent) => {
                    event.stopPropagation();
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setChosen(i);
                    }
                  }}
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
              <label htmlFor="code-layer-resize-size">{t("swap.size")}</label>
              <Search
                id="code-layer-resize-size"
                type="number"
                step="0.01"
                min="0.01"
                max="100"
                value={size}
                data-code-layer-resize-size
                style={{ width: 76, margin: 0, height: 22 }}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => setEdited({ key: sizeKey, text: event.target.value })}
                onKeyDown={(event: React.KeyboardEvent) => {
                  event.stopPropagation();
                  if (event.key === "Enter") void apply();
                }}
              />
              <span>{t("swap.sizeWas", { size: exactSize(candidate.size.value) })}</span>
            </Note>
          ) : null}
          {candidate?.size && !blocked && sizeValue !== null ? (
            <Note data-code-layer-resize-summary>{t("resize.summary", { object, before: exactSize(candidate.size.value), after: exactSize(sizeValue) })}</Note>
          ) : null}
          {showBlocked ? (
            <Note data-code-layer-resize-blocked>
              <Warn>{blocked}</Warn>
            </Note>
          ) : null}
          {error ? (
            <Note data-code-layer-resize-error={error}>
              <Warn>{errorText(error)}</Warn>
            </Note>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, padding: "0 10px 8px" }}>
            <Button type="button" primary disabled={Boolean(blocked) || busy} title={blocked ?? t("resize.applyHint")} onClick={() => void apply()} data-code-layer-action="resize-apply">
              {t("resize.apply")}
            </Button>
          </div>
        </>
      ) : null}
    </Section>
  );
}
