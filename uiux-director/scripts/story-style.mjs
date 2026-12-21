// The look of the product a story is about: its colors and its typefaces, as the project's own
// documents and code give them, so that a story's slides and its film look like the product and
// not like this skill. `findStyle` gathers what the project holds, each value with where it was
// found; `resolveStyle` turns the `style` of a story or film file into the page's CSS, keeping a
// color only where it can be read on the page. How the skill chooses among what was found is in
// references/story.md › The Project's Look.
import fs from "node:fs";
import path from "node:path";

// The roles a story page and a film give a color: the page, the cards on it, its text, quieter
// text, the one color of the record (the product's own accent), and the two marks a film draws
// (something to change, something waiting for a decision).
export const COLOR_ROLES = ["background", "surface", "text", "muted", "accent", "attention", "waiting"];
export const FONT_ROLES = ["font", "display", "mono"];
const TEXT_KEYS = ["source"];
const FONT_FILE = /\.(woff2|woff|ttf|otf)$/i;
const FONT_TYPES = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" };

// ---------- colors ----------

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isColor = (value) => typeof value === "string" && HEX.test(value.trim());
export function normalize(hex) {
  const value = hex.trim().toLowerCase();
  return value.length === 4 ? `#${[...value.slice(1)].map((digit) => digit + digit).join("")}` : value;
}
const channels = (hex) => [1, 3, 5].map((at) => parseInt(normalize(hex).slice(at, at + 2), 16));
const toHex = (rgb) => `#${rgb.map((value) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0")).join("")}`;
export function luminance(hex) {
  const [r, g, b] = channels(hex).map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
// `amount` of the way from one color to the other.
export function mix(from, to, amount) {
  const a = channels(from);
  const b = channels(to);
  return toHex(a.map((value, index) => value + (b[index] - value) * amount));
}
// The color furthest from `ink` toward `ground`, up to `most` of the way, that still reads at `ratio`.
function quietest(ink, ground, ratio, most) {
  let found = ink;
  for (let step = 1; step <= 40; step++) {
    const amount = (most * step) / 40;
    const candidate = mix(ink, ground, amount);
    if (contrast(candidate, ground) < ratio) break;
    found = candidate;
  }
  return found;
}

// A mark color moved toward the text, only as far as it takes to read at `ratio`, so that it keeps
// its hue; null when even most of the way does not reach it.
function deepen(color, text, ground, ratio) {
  for (let step = 1; step <= 30; step++) {
    const candidate = mix(color, text, step / 50);
    if (contrast(candidate, ground) >= ratio) return candidate;
  }
  return null;
}

// The page's own colors, used where the project gives none.
export const PAGE = {
  dark: { background: "#101214", surface: "#1b1e21", text: "#f3f4f5", muted: "#c0c6cc", outline: "#8d949b", mark: "#c0c6cc", attention: "#ff8a7a", waiting: "#ffd54d" },
  light: { background: "#f3f4f5", surface: "#ffffff", text: "#16191c", muted: "#454b51", outline: "#6c737a", mark: "#454b51", attention: "#d6453d", waiting: "#e0a800" },
};
const TEXT_CONTRAST = 4.5;
const MARK_CONTRAST = 3;
const CJK_FALLBACK = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

// ---------- what a story file may hold ----------

const SAFE_STACK = /^[^;{}<>\\()]{1,300}$/;
const STACK_GENERIC = /(?:^|,)\s*(sans-serif|serif|monospace|cursive|fantasy)\s*$/i;

// What is wrong with a `style`, one sentence each; `root` checks the font files.
export function validateStyle(style, root) {
  if (style === undefined) return [];
  if (style === null || typeof style !== "object" || Array.isArray(style)) return ["style is not an object"];
  const problems = [];
  for (const key of Object.keys(style)) {
    if (![...COLOR_ROLES, ...FONT_ROLES, ...TEXT_KEYS, "fonts"].includes(key)) problems.push(`style: ${key} is not a role a story knows (${[...COLOR_ROLES, ...FONT_ROLES, "fonts", "source"].join(", ")})`);
  }
  for (const role of COLOR_ROLES) {
    const value = style[role];
    if (value !== undefined && value !== "" && !isColor(value)) problems.push(`style: ${role} ${JSON.stringify(value)} is not a color written as #rgb or #rrggbb`);
  }
  for (const role of [...FONT_ROLES, ...TEXT_KEYS]) {
    const value = style[role];
    if (value !== undefined && typeof value !== "string") problems.push(`style: ${role} is not text`);
    else if (FONT_ROLES.includes(role) && value && !SAFE_STACK.test(value)) problems.push(`style: ${role} is not a font stack (names separated by commas, without ; { } < > ( ) or \\)`);
  }
  if (style.fonts !== undefined) {
    if (!Array.isArray(style.fonts)) problems.push("style: fonts is not a list");
    else
      style.fonts.forEach((face, index) => {
        const at = `style: fonts ${index + 1}`;
        if (face === null || typeof face !== "object") return problems.push(`${at} is not an object`);
        if (typeof face.family !== "string" || !/^[^;{}<>\\()"']{1,80}$/.test(face.family)) problems.push(`${at}: family is not a font name`);
        for (const key of ["weight", "style"]) if (face[key] !== undefined && !(typeof face[key] === "string" && /^[a-z0-9 ]{1,20}$/i.test(face[key]))) problems.push(`${at}: ${key} is not a CSS ${key} value`);
        if (typeof face.file !== "string" || !FONT_FILE.test(face.file)) return problems.push(`${at}: file is not a .woff2, .woff, .ttf, or .otf file`);
        if (root) {
          const file = path.resolve(root, face.file);
          const inside = path.relative(root, file);
          if (inside.startsWith("..") || path.isAbsolute(inside)) problems.push(`${at}: ${face.file} is outside the project`);
          else if (!fs.existsSync(file)) problems.push(`${at}: ${face.file} does not exist`);
        }
      });
  }
  return problems;
}

const filledColor = (style, role) => (style && isColor(style[role]) ? normalize(style[role]) : null);
function readable(candidates, ground, ratio) {
  const ranked = candidates.map((color) => [color, contrast(color, ground)]);
  return (ranked.find(([, value]) => value >= ratio) ?? ranked.sort((a, b) => b[1] - a[1])[0])[0];
}
// A project's stack, with Chinese faces put before its generic family, so that a Latin face from
// the project sets the Latin letters and Chinese text still gets a Chinese face.
function stack(value, fallback) {
  const text = (value ?? "").trim().replace(/,\s*$/, "");
  if (!text) return fallback;
  const generic = text.match(STACK_GENERIC);
  const names = generic ? text.slice(0, generic.index).replace(/,\s*$/, "").trim() : text;
  const tail = generic && /^serif$/i.test(generic[1]) ? '"Noto Serif TC", "Songti TC", serif' : CJK_FALLBACK;
  return names ? `${names}, ${tail}` : tail;
}

// The colors and the typefaces a page uses, from a `style` (or none), with a sentence for each
// value that was given and could not be used. `theme` is the page's own when no background is
// given; with one, its lightness decides. `accent` is a story file's older `accent` field.
export function resolveStyle(style = {}, { theme: asked = "dark", accent: olderAccent, root } = {}) {
  const notes = [];
  const given = style ?? {};
  const background = filledColor(given, "background");
  const theme = background ? (luminance(background) < 0.18 ? "dark" : "light") : asked;
  const base = PAGE[theme];
  const ground = background ?? base.background;
  const say = (role, value, ratio, against, used) => notes.push(`style: ${role} ${value} has a contrast of ${contrast(value, against).toFixed(2)} on the page, under ${ratio}; ${used} is used`);

  let text = filledColor(given, "text") ?? (background ? readable([base.text, theme === "dark" ? "#ffffff" : "#111111"], ground, TEXT_CONTRAST) : base.text);
  if (contrast(text, ground) < TEXT_CONTRAST) {
    const used = readable([base.text, "#111111", "#ffffff"], ground, TEXT_CONTRAST);
    say("text", text, TEXT_CONTRAST, ground, used);
    text = used;
  }
  const outline = background || filledColor(given, "text") ? quietest(text, ground, TEXT_CONTRAST, 0.62) : base.outline;
  let muted = filledColor(given, "muted") ?? (background || filledColor(given, "text") ? quietest(text, ground, TEXT_CONTRAST, 0.34) : base.muted);
  if (contrast(muted, ground) < TEXT_CONTRAST) {
    const used = quietest(text, ground, TEXT_CONTRAST, 0.34);
    say("muted", muted, TEXT_CONTRAST, ground, used);
    muted = used;
  }
  const surfaceGiven = filledColor(given, "surface");
  let surface = surfaceGiven && surfaceGiven !== ground ? surfaceGiven : background ? (theme === "light" ? mix(ground, "#ffffff", 0.75) : mix(ground, text, 0.07)) : base.surface;
  if (contrast(text, surface) < TEXT_CONTRAST) {
    notes.push(`style: surface ${surface} leaves the text at a contrast of ${contrast(text, surface).toFixed(2)}, under ${TEXT_CONTRAST}; the background is used for cards`);
    surface = ground;
  }
  const surfaceHigh = mix(surface, text, theme === "light" ? 0.09 : 0.12);
  const mark = background || filledColor(given, "text") ? quietest(text, ground, MARK_CONTRAST, 0.3) : base.mark;
  const accentGiven = filledColor(given, "accent") ?? (isColor(olderAccent) ? normalize(olderAccent) : null);
  // A mark too faint for the page keeps its hue, made only as much darker (or lighter) as it needs.
  const readableMark = (role, value, fallback) => {
    if (contrast(value, ground) >= MARK_CONTRAST) return value;
    const deeper = deepen(value, text, ground, MARK_CONTRAST);
    notes.push(`${role}: ${value} has a contrast of ${contrast(value, ground).toFixed(2)} on the page's background, under ${MARK_CONTRAST}; ${deeper ? `${deeper}, the same hue moved toward the text, is used` : "the neutral mark is used"}`);
    return deeper ?? fallback;
  };
  const accent = accentGiven ? readableMark("accent", accentGiven, mark) : mark;
  const attention = readableMark("attention", filledColor(given, "attention") ?? base.attention, text);
  const waiting = filledColor(given, "waiting") ?? base.waiting;
  const waitBackground = mix(waiting, ground, theme === "light" ? 0.62 : 0.7);
  const okBackground = mix(accent, ground, theme === "light" ? 0.84 : 0.78);
  const colors = {
    background: ground,
    surface,
    surfaceHigh,
    text,
    muted,
    outline,
    accent,
    attention,
    waiting,
    waitBackground,
    waitText: readable([text, mix(waiting, text, 0.7)], waitBackground, TEXT_CONTRAST),
    okBackground,
    okText: readable([mix(accent, text, 0.55), text], okBackground, TEXT_CONTRAST),
  };
  const fonts = {
    font: stack(given.font, `system-ui, ${CJK_FALLBACK}`),
    display: stack(given.display || given.font, `system-ui, ${CJK_FALLBACK}`),
    mono: given.mono && given.mono.trim() ? given.mono.trim() : MONO,
  };
  const faces = [];
  let fontBytes = 0;
  for (const face of Array.isArray(given.fonts) ? given.fonts : []) {
    if (!root) break;
    const file = path.resolve(root, face.file);
    const bytes = fs.readFileSync(file);
    fontBytes += bytes.length;
    const type = FONT_TYPES[path.extname(file).slice(1).toLowerCase()];
    faces.push(`@font-face { font-family: "${face.family}"; src: url(data:${type};base64,${bytes.toString("base64")}) format("${type.split("/")[1] === "ttf" ? "truetype" : type.split("/")[1] === "otf" ? "opentype" : type.split("/")[1]}"); font-weight: ${face.weight ?? "100 900"}; font-style: ${face.style ?? "normal"}; font-display: block; }`);
  }
  if (fontBytes > 4 * 1024 * 1024) notes.push(`fonts: ${(fontBytes / 1024 / 1024).toFixed(1)} MB of font files are inside the page; keep only the faces the page uses`);
  const variables = {
    "--md-sys-color-background": colors.background,
    "--md-sys-color-surface": colors.surface,
    "--md-sys-color-surface-high": colors.surfaceHigh,
    "--md-sys-color-on-background": colors.text,
    "--md-sys-color-on-surface-variant": colors.muted,
    "--md-sys-color-outline": colors.outline,
    "--md-sys-color-primary": colors.accent,
    "--story-attention": colors.attention,
    "--story-waiting": colors.waiting,
    "--story-wait-background": colors.waitBackground,
    "--story-wait-text": colors.waitText,
    "--story-ok-background": colors.okBackground,
    "--story-ok-text": colors.okText,
    "--font": fonts.font,
    "--font-display": fonts.display,
    "--font-mono": fonts.mono,
  };
  const css = `${faces.join("\n")}${faces.length ? "\n" : ""}:root, body[data-theme] { ${Object.entries(variables).map(([name, value]) => `${name}: ${value};`).join(" ")} }`;
  return { theme, colors, fonts, css, notes };
}

// ---------- finding the project's look ----------

// Folders that hold what was built, installed, or written by this skill, not the product's source.
const SKIP = new Set(["node_modules", "dist", "build", "out", "coverage", "storybook-static", "vendor", "Pods", "DerivedData", "product-design", "tmp", "temp", "target", "bin", "obj"]);
const STYLE_FILE = /\.(css|scss|sass|less|pcss|styl)$/i;
const CODE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|astro|html)$/i;
const MAX_FILES = 4000;
const MAX_BYTES = 512 * 1024;

function sourceFiles(root) {
  const found = [];
  const queue = [root];
  while (queue.length > 0 && found.length < MAX_FILES) {
    const dir = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP.has(entry.name) || (entry.name.startsWith(".") && entry.name !== ".storybook")) continue;
        queue.push(file);
      } else if (entry.isFile() && (STYLE_FILE.test(entry.name) || CODE_FILE.test(entry.name)) && !/\.(min|test|spec)\.[a-z]+$/i.test(entry.name)) {
        found.push(file);
      }
    }
  }
  return found;
}

const words = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/[_\s.]+/g, "-").toLowerCase();
// A color's role from its name: the first hint that matches. Names of a color drawn on another
// color, of a container, or of a line say nothing about the page.
const HINTS = [
  [null, /(^|-)on-(primary|secondary|tertiary|error|accent|brand)(-|$)|container|shadow|border|stroke|divider|overlay|scrim|hover|pressed|focus|disabled|selection/],
  ["muted", /(^|-)(muted|soft|subtle|variant|caption|hint|dim|faint|quiet|placeholder|secondary-text|text-secondary)(-|$)/],
  ["text", /(^|-)(on-background|on-surface|ink|text|fg|foreground|copy|heading)(-|$)/],
  ["attention", /(^|-)(error|danger|alert|critical|destructive)(-|$)/],
  ["waiting", /(^|-)(warning|warn|caution|pending)(-|$)/],
  ["accent", /(^|-)(primary|accent|brand|highlight|link|action|cta)(-|$)/],
  ["surface", /(^|-)(surface|card|panel|sheet|paper|tile)(-|$)/],
  ["background", /(^|-)(bg|background|page|canvas|backdrop)(-|$)/],
];
export function roleOf(name) {
  const key = words(name);
  for (const [role, pattern] of HINTS) if (pattern.test(key)) return role;
  return undefined;
}
const fontRoleOf = (name, value) => {
  const key = words(name);
  if (/mono|code/.test(key) || /monospace/i.test(value)) return "mono";
  if (/brand|display|heading|title|headline/.test(key)) return "display";
  return "font";
};
const lineAt = (text, index) => text.slice(0, index).split("\n").length;
const cleanStack = (value) => {
  const text = value.replace(/!important/i, "").replace(/\s+/g, " ").trim();
  // A whole stack written inside one pair of quotes loses them; a quoted face name keeps its own.
  const quote = text[0];
  return /['"`]/.test(quote) && text.endsWith(quote) && !text.slice(1, -1).includes(quote) ? text.slice(1, -1).trim() : text;
};
const usableStack = (value) => value && SAFE_STACK.test(value) && !/^(inherit|initial|unset|revert|var\b)/i.test(value) && !/\$\{|<|>/.test(value);

// Where the evidence came from, strongest first: the recorded direction; what the page itself is
// painted with (the background, color, and font-family of html, body, :root, or the app's root)
// and the project's named tokens; named values in its code; a value used without a name.
const RANK = { direction: 1, base: 2, token: 2, code: 3, used: 4 };
const BASE_SELECTOR = /(^|[\s,>])(html|body|:root|#root|#app|#stage|#__next|main)(?=$|[\s,.:#[>{])/i;

// A value with every var(--name) in it replaced by what the stylesheets give that name.
function expand(value, variables, depth = 0) {
  if (depth > 6) return value;
  return value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/g, (whole, name, fallback) => (variables.has(name) ? expand(variables.get(name), variables, depth + 1) : (fallback ?? "").trim()));
}
// A font stack without repeated names, with one generic family, at its end.
function tidyStack(value) {
  const names = [];
  let generic = null;
  for (const raw of value.split(",")) {
    const name = raw.trim();
    if (!name) continue;
    if (/^(sans-serif|serif|monospace|cursive|fantasy)$/i.test(name)) generic = generic ?? name;
    else if (!names.some((seen) => seen.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  return [...names, ...(generic ? [generic] : [])].join(", ");
}

// The direction's own colors and faces: Key Colors, System Color Roles (light column), the
// typeface plan's font stacks, and the font files it says the product ships.
const DIRECTION_ROLE = { primary: "accent", error: "attention", surface: "surface", background: "background", "on-surface": "text", "on-background": "text", "on-surface-variant": "muted", warning: "waiting" };
function fromDirection(root, variables, add) {
  const file = path.join(root, "product-design", "DESIGN_DIRECTION.md");
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const where = "product-design/DESIGN_DIRECTION.md";
  const files = [];
  text.split("\n").forEach((line, index) => {
    if (!line.startsWith("|")) return;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const name = (cells[0] ?? "").replace(/`/g, "").toLowerCase();
    const role = DIRECTION_ROLE[name];
    if (role) {
      const value = resolveValue(cells[1] ?? "", variables);
      if (value) add({ kind: "color", role, name, value, file: where, line: index + 1, rank: RANK.direction });
    }
    if (/^font stacks/.test(name)) {
      for (const [label, role] of [["brand", "display"], ["plain", "font"]]) {
        const match = (cells[1] ?? "").match(new RegExp(`${label}:\\s*\`([^\`]+)\``));
        if (match && !/^</.test(match[1]) && usableStack(cleanStack(match[1]))) add({ kind: "font", role, name: `${label} stack`, value: cleanStack(match[1]), file: where, line: index + 1, rank: RANK.direction });
      }
    }
    if (/^delivery/.test(name)) for (const found of (cells[1] ?? "").match(/[\w./@-]+\.(woff2?|ttf|otf)\b/gi) ?? []) files.push(found);
  });
  return files;
}

function resolveValue(raw, variables, depth = 0) {
  const value = raw.replace(/`/g, "").trim();
  const hex = value.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i);
  if (hex && /^#/.test(value)) return normalize(hex[0]);
  const reference = value.match(/var\(\s*(--[\w-]+)/);
  if (reference && depth < 6 && variables.has(reference[1])) return resolveValue(variables.get(reference[1]), variables, depth + 1);
  return hex ? normalize(hex[0]) : null;
}

// Everything the project says about its look, with where each value was found, and the style a
// story would take from it: for each role, the strongest evidence, then the most used.
export function findStyle(root) {
  const files = sourceFiles(root);
  const texts = [];
  for (const file of files) {
    try {
      if (fs.statSync(file).size > MAX_BYTES) continue;
      texts.push([path.relative(root, file).split(path.sep).join("/"), fs.readFileSync(file, "utf8"), STYLE_FILE.test(file) || /\.(vue|svelte|astro|html)$/i.test(file)]);
    } catch {
      // A file that cannot be read tells nothing.
    }
  }
  const variables = new Map();
  for (const [, text, styled] of texts) {
    if (!styled) continue;
    for (const match of text.matchAll(/(--[\w-]+)\s*:\s*([^;}{]+)[;}]/g)) if (!variables.has(match[1])) variables.set(match[1], match[2].trim());
  }

  const evidence = [];
  const add = (item) => evidence.push(item);
  const directionFiles = fromDirection(root, variables, add);
  const faces = [];
  const used = new Map();
  for (const [file, text, styled] of texts) {
    if (styled) {
      for (const match of text.matchAll(/(--[\w-]+)\s*:\s*([^;}{]+)[;}]/g)) {
        const name = match[1].slice(2);
        const value = resolveValue(match[2], variables);
        if (value && /^(#|var\()/.test(match[2].trim())) {
          const role = roleOf(name);
          if (role) add({ kind: "color", role, name: match[1], value, file, line: lineAt(text, match.index), rank: RANK.token });
        } else if (!/size|weight|style|line|tracking|spacing|feature|variation|shadow|ease|duration/i.test(name) && (/font|typeface|family/i.test(name) || /["'][^"']+["']\s*,|,\s*(sans-serif|serif|monospace)\s*$/i.test(match[2])) && usableStack(tidyStack(cleanStack(expand(match[2], variables))))) {
          add({ kind: "font", role: fontRoleOf(name, match[2]), name: match[1], value: tidyStack(cleanStack(expand(match[2], variables))), file, line: lineAt(text, match.index), rank: RANK.code });
        }
      }
      for (const match of text.matchAll(/font-family\s*:\s*([^;{}]+)[;}]/g)) {
        const value = tidyStack(cleanStack(expand(match[1], variables)));
        if (usableStack(value) && !/@font-face/.test(text.slice(Math.max(0, match.index - 200), match.index).split("}").pop())) add({ kind: "font", role: fontRoleOf("", value), name: "font-family", value, file, line: lineAt(text, match.index), rank: RANK.used });
      }
      // What the page itself is painted with.
      for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = match[1].trim().split("\n").pop().trim();
        if (selector.startsWith("@") || !BASE_SELECTOR.test(selector)) continue;
        const line = lineAt(text, match.index + match[0].indexOf("{"));
        for (const declaration of match[2].split(";")) {
          const [property, ...rest] = declaration.split(":");
          const name = (property ?? "").trim().toLowerCase();
          const value = expand(rest.join(":").trim(), variables);
          if (name === "background" || name === "background-color" || name === "color") {
            const hex = value.match(/^#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i);
            if (hex) add({ kind: "color", role: name === "color" ? "text" : "background", name: `${selector} ${name}`, value: normalize(hex[0]), file, line, rank: RANK.base });
          } else if (name === "font-family") {
            const stackValue = tidyStack(cleanStack(value));
            if (usableStack(stackValue)) add({ kind: "font", role: fontRoleOf("", stackValue), name: `${selector} font-family`, value: stackValue, file, line, rank: RANK.base });
          }
        }
      }
      for (const match of text.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
        const family = match[1].match(/font-family\s*:\s*['"]?([^;'"]+)['"]?\s*;/);
        const sources = [...match[1].matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((found) => found[1]).filter((url) => !/^(https?:|data:|\/\/)/.test(url) && FONT_FILE.test(url.split(/[?#]/)[0]));
        const weight = match[1].match(/font-weight\s*:\s*([^;]+);/);
        const style = match[1].match(/font-style\s*:\s*([^;]+);/);
        for (const url of sources) {
          const candidates = [path.resolve(root, path.dirname(file), url.split(/[?#]/)[0]), path.resolve(root, url.replace(/^\//, "").split(/[?#]/)[0]), path.resolve(root, "public", url.replace(/^\//, "").split(/[?#]/)[0])];
          const real = candidates.find((candidate) => fs.existsSync(candidate) && !path.relative(root, candidate).startsWith(".."));
          if (family && real) {
            faces.push({ family: family[1].trim(), file: path.relative(root, real).split(path.sep).join("/"), ...(weight ? { weight: weight[1].trim() } : {}), ...(style ? { style: style[1].trim() } : {}), from: `${file}:${lineAt(text, match.index)}` });
            break;
          }
        }
      }
    }
    if (!STYLE_FILE.test(file)) {
      // Named values in code: `const INK = '#3B3340'`, `primary: "#1f5c4d"`, `FONT = 'Inter, sans-serif'`.
      for (const match of text.matchAll(/\b([A-Za-z_$][\w$]*)\s*[:=]\s*(['"`])(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))\2/g)) {
        const role = roleOf(match[1]);
        if (role) add({ kind: "color", role, name: match[1], value: normalize(match[3]), file, line: lineAt(text, match.index), rank: RANK.code });
      }
      for (const match of text.matchAll(/\b([A-Za-z_$][\w$]*)\s*[:=]\s*(['"`])((?:(?!\2)[^\n\\]){2,200})\2/g)) {
        const name = match[1];
        if (!/^(font|fontFamily|FONT\w*|\w*Font|\w*FONT\w*|font\w*)$/.test(name) || /size|weight|style|url|path|file/i.test(name)) continue;
        const value = cleanStack(match[3]);
        if (usableStack(value) && /,|sans|serif|mono|system-ui|^[A-Z][\w ]+$/.test(value)) add({ kind: "font", role: fontRoleOf(name, value), name, value, file, line: lineAt(text, match.index), rank: RANK.code });
      }
    }
    // Every color written out, for the palette in use.
    for (const match of text.matchAll(/(?:['"`:\s(,])(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))(?![0-9a-fA-F\w])/g)) {
      const value = normalize(match[1]);
      const entry = used.get(value) ?? { value, count: 0, file, line: lineAt(text, match.index) };
      entry.count++;
      used.set(value, entry);
    }
  }
  for (const found of directionFiles) {
    const real = path.resolve(root, found);
    if (fs.existsSync(real) && !faces.some((face) => face.file === found)) faces.push({ family: "", file: found, from: "product-design/DESIGN_DIRECTION.md" });
  }

  // For each role: the strongest kind of evidence, then the value found most often, then the first.
  const pick = (kind, role) => {
    const items = evidence.filter((item) => item.kind === kind && item.role === role);
    if (items.length === 0) return null;
    const grouped = new Map();
    for (const item of items) {
      const group = grouped.get(item.value) ?? { ...item, count: 0, rank: item.rank };
      group.count++;
      if (item.rank < group.rank) Object.assign(group, { rank: item.rank, name: item.name, file: item.file, line: item.line });
      grouped.set(item.value, group);
    }
    const usage = (value) => used.get(value)?.count ?? 0;
    return [...grouped.values()].sort((a, b) => a.rank - b.rank || b.count - a.count || usage(b.value) - usage(a.value))[0];
  };
  const style = {};
  const chosen = {};
  for (const role of COLOR_ROLES) {
    const best = pick("color", role);
    if (best) {
      style[role] = best.value;
      chosen[role] = best;
    }
  }
  for (const role of FONT_ROLES) {
    const best = pick("font", role);
    if (best) {
      style[role] = best.value;
      chosen[role] = best;
    }
  }
  // A card the color of the page is no card: the page then makes its own.
  if (style.surface && style.surface === style.background) {
    delete style.surface;
    delete chosen.surface;
  }
  const named = [style.font, style.display].filter(Boolean).join(",").toLowerCase();
  const fonts = faces.filter((face) => face.family && named.includes(face.family.toLowerCase())).map(({ family, file, weight, style: faceStyle }) => ({ family, file, ...(weight ? { weight } : {}), ...(faceStyle ? { style: faceStyle } : {}) }));
  if (fonts.length > 0) style.fonts = fonts;
  const sources = [...new Set(Object.values(chosen).map((item) => item.file))];
  if (sources.length > 0) style.source = sources.join(", ");
  const palette = [...used.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  return { style, chosen, evidence, palette, faces, scanned: texts.length };
}

// What `style` prints: the style a story would take, each value with where it was found, then the
// other candidates, the colors used most, and what was not found.
export function formatStyle(found) {
  const lines = [`style: ${found.scanned} files read`];
  const roles = [...COLOR_ROLES, ...FONT_ROLES];
  for (const role of roles) {
    const best = found.chosen[role];
    if (!best) {
      lines.push(`- ${role}: not found${role === "background" ? " (the page keeps its own)" : role === "accent" ? " (the page uses a quiet mark)" : ""}`);
      continue;
    }
    const others = [...new Set(found.evidence.filter((item) => item.role === role && item.value !== best.value).map((item) => `${item.value} (${item.name}, ${item.file}:${item.line})`))].slice(0, 3);
    lines.push(`- ${role}: ${best.value}  ${best.name} at ${best.file}:${best.line}${best.count > 1 ? `, ${best.count} places` : ""}${others.length ? `; also ${others.join("; ")}` : ""}`);
  }
  if (found.faces.length > 0) lines.push(`font files: ${found.faces.map((face) => `${face.family || "?"} ${face.file}`).join("; ")}`);
  if (found.palette.length > 0) lines.push(`colors used most: ${found.palette.map((entry) => `${entry.value}×${entry.count}`).join(" ")}`);
  lines.push("style block for the story or film file (check it against a kept picture of the product first; story.md › The Project's Look):");
  lines.push(JSON.stringify(found.style, null, 2));
  return lines.join("\n");
}
