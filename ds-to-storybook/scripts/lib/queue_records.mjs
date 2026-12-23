// Markdown helpers shared by the planner, the gate audit, and the resume brief.
// Cells keep their inline formatting; use plain() when comparing values.

export function splitRow(line) {
  const trimmed = line.trim();
  if (trimmed.length < 2 || !trimmed.startsWith("|") || !trimmed.endsWith("|")) return null;
  return trimmed
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((value) => value.trim().replace(/\\\|/g, "|"));
}

export function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((value) => /^:?-{3,}:?$/.test(value));
}

export function plain(value) {
  return String(value || "").replace(/[`*]/g, "").trim();
}

export function normalizeKey(value) {
  return plain(value)
    .replace(/^<|>$/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// "text-field (extension)" and "text-field" are the same component.
export function componentKey(value) {
  return normalizeKey(plain(value).replace(/\s*\([^)]*\)\s*$/, "")) || normalizeKey(value);
}

export function isBlank(value) {
  return /^[-–—]?$/.test(plain(value));
}

export function escapeCell(value) {
  return String(value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

// Splits a document into the text before the first "## " heading and its level-two sections.
export function parseSections(markdown) {
  const preamble = [];
  const sections = [];
  let current = null;
  let fence = "";

  for (const line of String(markdown || "").split(/\r?\n/)) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch && !fence) fence = fenceMatch[1][0];
    else if (fenceMatch && fence === fenceMatch[1][0]) fence = "";

    const heading = fence ? null : line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      current = { heading: heading[1], lines: [] };
      sections.push(current);
    } else {
      (current ? current.lines : preamble).push(line);
    }
  }

  return { preamble: trimBlankLines(preamble), sections: sections.map((section) => ({ ...section, lines: trimBlankLines(section.lines) })) };
}

export function findSection(sections, heading) {
  const wanted = heading.toLowerCase();
  return sections.find((section) => section.heading.toLowerCase() === wanted) || null;
}

// Reads the first table; `rest` holds every line that is not part of it.
export function parseTable(lines) {
  const start = lines.findIndex((line) => splitRow(line));
  if (start < 0) return { headers: [], keys: [], rows: [], rest: trimBlankLines(lines) };

  let end = start;
  while (end < lines.length && splitRow(lines[end])) end += 1;

  const headers = splitRow(lines[start]);
  const keys = headers.map(normalizeKey);
  const rows = lines
    .slice(start + 1, end)
    .map(splitRow)
    .filter((cells) => !isSeparatorRow(cells))
    .map((cells) => Object.fromEntries(keys.map((key, index) => [key, cells[index] || ""])));

  return { headers, keys, rows, rest: trimBlankLines([...lines.slice(0, start), ...lines.slice(end)]) };
}

export function trimBlankLines(lines) {
  const copy = [...lines];
  while (copy.length > 0 && copy[0].trim() === "") copy.shift();
  while (copy.length > 0 && copy[copy.length - 1].trim() === "") copy.pop();
  return copy;
}
