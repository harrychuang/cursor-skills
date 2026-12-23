// Where the story's own code places the selected 3D object, for "Swap for…"
// and the size section: located when a section opens, and again after a swap,
// a resize or an undo changed the code. One place is chosen at once: the one
// chosen before the code changed, when it is still there; else, among several,
// the one whose size number equals the object's uniform scale.
import { useEffect, useRef, useState } from "react";

import type { ElementTrace } from "../../shared/protocol";
import { useStore } from "../store";
import { locateObject, type Located, type SwapCatalog } from "../swap";

/** The selected object's own scale when it is the same on every axis, else null. */
export function uniformScale(trace: ElementTrace): number | null {
  const scale = trace.scene?.scale ?? null;
  return scale && Math.abs(scale[0] - scale[1]) < 0.001 && Math.abs(scale[0] - scale[2]) < 0.001 ? scale[0] : null;
}

/** Which place this is, kept across a change to the code: its file, its line, and its order on that line. */
function placeKey(located: Located, i: number): string {
  const c = located.candidates[i];
  const same = located.candidates.filter((d) => d.file === c.file && d.line === c.line);
  return `${c.file}:${c.line}:${same.indexOf(c)}`;
}

/** "Village.tsx:6", with "#2" when several places share a line. */
export function placeLabel(located: Located, i: number): string {
  const c = located.candidates[i];
  const same = located.candidates.filter((d) => d.file === c.file && d.line === c.line);
  const name = c.file.split("/").pop() ?? c.file;
  return same.length > 1 ? `${name}:${c.line} #${same.indexOf(c) + 1}` : `${name}:${c.line}`;
}

export function useLocatedPlaces({ open, object, storyFile, catalog, uniform }: { open: boolean; object: string | null; storyFile: string | null; catalog: SwapCatalog | null | undefined; uniform: number | null }) {
  const lastSwap = useStore((s) => s.lastSwap);
  const [located, setLocated] = useState<Located | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [matched, setMatched] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  // Read when the places arrive, not when they were asked for: a resize changes the scale while they are located.
  const latestUniform = useRef(uniform);
  latestUniform.current = uniform;
  const kept = useRef<{ object: string; storyFile: string; key: string } | null>(null);
  if (located && chosen !== null && object && storyFile && located.candidates[chosen]) kept.current = { object, storyFile, key: placeKey(located, chosen) };

  useEffect(() => {
    setLocated(null);
    setProblem(null);
    setChosen(null);
    setMatched(null);
    if (!open || !object || !catalog) return undefined;
    if (!catalog.typescript) {
      setProblem("swap-needs-typescript");
      return undefined;
    }
    if (!storyFile) {
      setProblem("swap-story-file-unknown");
      return undefined;
    }
    let live = true;
    void locateObject(storyFile, object).then((result) => {
      if (!live) return;
      if (!result.ok) {
        setProblem(result.error.code);
        return;
      }
      setLocated(result.located);
      setProblem(result.located.problem);
      const found = result.located.candidates;
      const before = kept.current && kept.current.object === object && kept.current.storyFile === storyFile ? kept.current.key : null;
      const again = before === null ? -1 : found.findIndex((_, i) => placeKey(result.located, i) === before);
      const scale = latestUniform.current;
      if (found.length === 1) setChosen(0);
      else if (again >= 0) setChosen(again);
      else if (scale !== null) {
        const same = found.flatMap((c, i) => (c.size && Math.abs(c.size.value - scale) < 0.005 ? [i] : []));
        if (same.length === 1) {
          setChosen(same[0]);
          setMatched(same[0]);
        }
      }
    });
    return () => {
      live = false;
    };
  }, [open, object, storyFile, catalog, lastSwap?.applyId, lastSwap?.undone, round]);

  return { located, problem, chosen, setChosen, matched, round, locateAgain: () => setRound((n) => n + 1) };
}
