// Token chains as the page actually resolves them: for each link, which rule
// wins on the scope element (:root unless the binding sets tokens.scope),
// compared with where the index says the token lives. A configured theme block
// that wins (since 1.14.0) is the link's block and its alias continues the
// chain; any other rule that wins marks the link "overridden".
import type { ChainLink, CssDecl, CssFileInfo, CssRuleInfo, IndexJson, ThemeDeclaration, TokenItem } from "../shared/protocol";
import { classifyValue, literalFallbackOf, normalizeValue } from "../shared/value-refs.mjs";
import { candidatesFor, type SheetEntry } from "./cascade";

/** `ordinal` is the rule's place among the sheet's style rules (null for a style attribute), as the index numbers them. */
export type EffectiveDecl = { entry: SheetEntry | null; selector: string; value: string; ordinal: number | null };

/**
 * What a custom property that is not a design token is for an element (since 1.15.0): an alias, declared in
 * an indexed component stylesheet as one var() of a design token (a literal fallback allowed), or why it
 * cannot be followed. Null when it is no alias at all (a literal, an expression, nothing declares it).
 */
export type AliasLookup =
  | { kind: "alias"; name: string; token: string; value: string; node: Element; file: CssFileInfo; rule: CssRuleInfo; decl: CssDecl; fallback: string | null }
  | { kind: "alias-of-alias" | "alias-not-indexed" | "var-with-fallback"; name: string; value: string; detail: string | null };

/** Marks a value that comes from an element's style attribute (translated where it is shown). */
export const STYLE_ATTRIBUTE = "style-attribute";

/**
 * The element a token of the scope is declared on for `element`: <html> for
 * `:root`, otherwise the nearest ancestor-or-self matching the scope (since
 * 1.13.0), or null when the element is outside every scope element.
 */
export function scopeElementOf(element: Element, scope: string): Element | null {
  return scope === ":root" ? document.documentElement : element.closest(scope);
}

/** A token's declaration in a block: a theme's, or the scope rule's (null when only themes declare it). */
export type BlockDeclaration = { theme: string | null; line: number; declaredValue: string | null; shape: string; alias: string | null; duplicate: boolean };

export function declarationIn(token: TokenItem, theme: string | null): BlockDeclaration | null {
  if (theme) {
    const found: ThemeDeclaration | undefined = (token.themes ?? []).find((d) => d.theme === theme);
    return found ? { theme, line: found.line, declaredValue: found.declaredValue, shape: found.shape, alias: found.alias, duplicate: found.duplicate } : null;
  }
  if (token.themeOnly) return null;
  return { theme: null, line: token.line, declaredValue: token.declaredValue, shape: token.shape, alias: token.alias, duplicate: token.duplicate };
}

/** The selector of a block: a theme's, or the scope (null for a theme the index does not list). */
export function blockSelector(index: IndexJson, theme: string | null | undefined): string | null {
  if (!theme) return index.tokens.scope ?? ":root";
  return (index.tokens.themes ?? []).find((t) => t.name === theme)?.selector ?? null;
}

export class TokenResolver {
  // Per trace (see beginTrace): the page may change classes between selections.
  private candidates = new WeakMap<Element, ReturnType<typeof candidatesFor>>();
  private found = new WeakMap<Element, Map<string, { decl: EffectiveDecl; node: Element } | null>>();
  private readonly scope: string;
  private readonly themes: Array<{ name: string; selector: string }>;

  constructor(
    private readonly index: IndexJson,
    readonly tokens: Map<string, TokenItem>,
    private readonly entries: SheetEntry[],
  ) {
    this.scope = index.tokens.scope ?? ":root";
    this.themes = index.tokens.themes ?? [];
  }

  /** Whether the binding lists theme blocks. */
  get hasThemes(): boolean {
    return this.themes.length > 0;
  }

  /** The configured themes active on `element`'s scope element, in binding order. */
  activeThemes(element: Element): string[] {
    const at = this.scopeElementOf(element);
    if (!at) return [];
    return this.themes.filter((theme) => at.matches(theme.selector)).map((theme) => theme.name);
  }

  /** Forget what the page looked like at the previous selection. */
  beginTrace(): void {
    this.candidates = new WeakMap();
    this.found = new WeakMap();
  }

  effectiveOn(element: Element, name: string): EffectiveDecl | null {
    const inline = (element as HTMLElement).style?.getPropertyValue?.(name);
    if (inline) return { entry: null, selector: STYLE_ATTRIBUTE, value: inline.trim(), ordinal: null };
    let candidates = this.candidates.get(element);
    if (!candidates) {
      candidates = candidatesFor(element, this.entries);
      this.candidates.set(element, candidates);
    }
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const value = candidates[i].flat.rule.style.getPropertyValue(name);
      if (value !== "") return { entry: candidates[i].entry, selector: candidates[i].flat.rule.selectorText, value: value.trim(), ordinal: candidates[i].flat.index };
    }
    return null;
  }

  /** The declaration that sets `name` at `start` or the nearest ancestor that declares it, and where. */
  private effectiveFrom(start: Element, name: string): { decl: EffectiveDecl; node: Element } | null {
    let byName = this.found.get(start);
    if (!byName) {
      byName = new Map();
      this.found.set(start, byName);
    }
    if (!byName.has(name)) {
      let hit: { decl: EffectiveDecl; node: Element } | null = null;
      for (let node: Element | null = start; node && !hit; node = node.parentElement) {
        const decl = this.effectiveOn(node, name);
        if (decl) hit = { decl, node };
      }
      byName.set(name, hit);
    }
    return byName.get(name) ?? null;
  }

  scopeElementOf(element: Element): Element | null {
    return scopeElementOf(element, this.scope);
  }

  /** A component or ancestor below the scope element (<html> for :root) re-declares the custom property. */
  scopedOverride(element: Element, name: string): EffectiveDecl | null {
    const stop = this.scopeElementOf(element) ?? document.documentElement;
    for (let node: Element | null = element; node && node !== stop && node !== document.documentElement; node = node.parentElement) {
      const found = this.effectiveOn(node, name);
      if (found) return found;
    }
    return null;
  }

  /**
   * Follow a custom property that is not a design token to the declaration `element` gets it from (its own
   * or its nearest declaring ancestor's). It is an alias when that declaration's value is one var() of a
   * design token; the declaration must then be in an indexed component stylesheet to be written.
   */
  aliasOf(element: Element, name: string): AliasLookup | null {
    if (this.tokens.has(name)) return null;
    const hit = this.effectiveFrom(element, name);
    if (!hit) return null;
    const value = normalizeValue(hit.decl.value);
    const shape = classifyValue(value);
    if (shape.kind !== "single-var" && shape.kind !== "var-with-fallback") return null;
    const target = shape.name;
    const fallback = shape.kind === "var-with-fallback" ? literalFallbackOf(value, 0) : null;
    if (fallback === false) return { kind: "var-with-fallback", name, value, detail: null };
    const token = this.tokens.get(target);
    if (!token) return { kind: "alias-of-alias", name, value, detail: target };
    // A read-only token source is not a design token: such a property behaves as before 1.15.0.
    if (token.source !== "tier") return null;
    const identity = hit.decl.entry?.identity ?? null;
    if (!identity || !identity.ok || hit.decl.ordinal === null) {
      return { kind: "alias-not-indexed", name, value, detail: hit.decl.selector === STYLE_ATTRIBUTE ? null : hit.decl.entry?.label ?? null };
    }
    const rule = identity.file.rules[hit.decl.ordinal];
    const decl = rule?.declarations.filter((d) => d.property === name).at(-1);
    if (!rule || !decl) return { kind: "alias-not-indexed", name, value, detail: identity.file.file };
    return { kind: "alias", name, token: target, value: decl.value, node: hit.node, file: identity.file, rule, decl, fallback: fallback ? fallback.text : null };
  }

  /** The chain of `name` as the page resolves it for `element`: read on its scope element, block by block. */
  chain(name: string, element: Element): ChainLink[] {
    const links: ChainLink[] = [];
    const scopeElement = this.scopeElementOf(element);
    const at = scopeElement ?? document.documentElement;
    const live = getComputedStyle(at);
    const seen = new Set<string>();
    let linkName: string | null = name;
    while (linkName !== null) {
      const token = this.tokens.get(linkName);
      if (!token) {
        links.push({ name: linkName, tier: null, file: null, line: null, value: null, status: "not-a-token", overriddenBy: null, theme: null });
        break;
      }
      // A design token is declared on the scope element itself; a read-only source may declare on :root or the scope.
      const hit = token.source === "tier" && !scopeElement ? null : this.effectiveFrom(at, linkName);
      const effective = hit?.decl ?? null;
      let status: ChainLink["status"] = "ok";
      let overriddenBy: ChainLink["overriddenBy"] = null;
      let theme: string | null = null;
      if (token.rootless || !effective) {
        status = "undefined";
      } else {
        const devId = effective.entry?.devId ?? "";
        const selector = normalizeValue(effective.selector);
        const block = selector === this.scope ? null : this.themes.find((t) => t.selector === selector)?.name;
        const expected =
          token.source === "tier"
            ? devId === this.index.tokens.entry.devId && hit!.node === scopeElement && block !== undefined && declarationIn(token, block) !== null
            : devId.endsWith(`/${token.file}`) && (selector === ":root" || selector === this.scope);
        if (expected) {
          theme = token.source === "tier" ? block ?? null : null;
        } else {
          status = "overridden";
          const known = token.shadowedBy.find((s) => s.selector === selector);
          overriddenBy = known
            ? { file: known.file, line: known.line, selector: known.selector }
            : { file: effective.entry?.label ?? STYLE_ATTRIBUTE, line: null, selector: effective.selector };
        }
      }
      // The block in effect names the line and the next link; an overridden link follows the scope rule as before.
      const declared = token.source === "tier" ? declarationIn(token, theme) : null;
      links.push({
        name: linkName,
        tier: token.tier,
        file: token.file,
        line: declared?.line ?? token.line,
        value: live.getPropertyValue(linkName).trim() || null,
        status,
        overriddenBy,
        theme,
      });
      if (status === "undefined") break;
      seen.add(linkName);
      const next: string | null = (declared ?? token).alias ?? null;
      linkName = next && !seen.has(next) ? next : null;
    }
    return links;
  }

  /** Live values of every indexed token at `element`'s scope element, for picker swatches. */
  liveValues(element: Element | null = null): Record<string, string> {
    const live = getComputedStyle((element && this.scopeElementOf(element)) ?? document.documentElement);
    const out: Record<string, string> = {};
    for (const name of this.tokens.keys()) out[name] = live.getPropertyValue(name).trim();
    return out;
  }
}
