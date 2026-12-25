// Preview runtime controller. A singleton per main preview frame; dormant in
// any other frame (nested route previews, iframe.html opened directly).
import { applyBindingLocale, setViewerLocale, t } from "../shared/i18n";
import { buildReference } from "../shared/reference";
import {
  API_BASE,
  EVENTS,
  GLOBAL_KEY,
  type ChildrenPayload,
  type ComponentPropsPayload,
  type Descriptor,
  type EffectiveState,
  type ElementTrace,
  type IndexJson,
  type LayoutPayload,
  type NavigatePayload,
  type PreviewStatePayload,
  type ScopeId,
  type SelectionPayload,
  type SyncPayload,
  type VariantCommand,
} from "../shared/protocol";
import { missingCapabilities } from "./capabilities";
import { emitToManager, getChannel, onManager, onOwnCore, type Channel } from "./channel";
import { describe, labelFor, resolve } from "./descriptor";
import { Guards, type ClickInfo } from "./events";
import { isMainPreviewFrame, storyRoot } from "./frame";
import { clickTarget, pickAt, pickDeepAt } from "./hitTest";
import { LivePreview } from "./livePreview";
import { ancestry, childContaining, levelOf, selectableAt, selectableChildren, selectableParent, siblingOf } from "./navigate";
import { Overlay } from "./overlay";
import { flattenStyleRules } from "./sheets";
import { specificity } from "./cascade";
import { buildContext, probeScope, traceElement, type ProbeResult, type TraceContext } from "./tracer";
import { ReactProps } from "./react-props";
import { scopeElementOf } from "./tokens";
import { measure, runVerification, saveArmed, type VerifyRequest, type Witness } from "./verify";
import { installSceneCapture, sceneViews, viewOfCanvas } from "./scene/capture";
import * as scene from "./scene/model";
import { meshAt } from "./scene/pick";
import { formatDimensions } from "../shared/labels";
import { SceneTarget } from "./scene/target";
import { traceSceneNode } from "./scene/trace";
import type { Obj3D, SceneView } from "./scene/types";

type Globals = Record<string, unknown>;
type AnyPayload = Record<string, unknown> | undefined;

const RUNTIME_KEY = "__CODE_LAYER_RUNTIME__";

/** Vite-managed style texts changed (our own preview resets keep the same text). */
const styleTexts = new WeakMap<Element, string>();
function styleTextsChanged(): boolean {
  let changed = false;
  for (const style of Array.from(document.querySelectorAll("style[data-vite-dev-id]"))) {
    const text = style.textContent ?? "";
    if (styleTexts.get(style) !== text) {
      styleTexts.set(style, text);
      changed = true;
    }
  }
  return changed;
}

export class Runtime {
  readonly channel: Channel = getChannel();
  globals: Globals = {};
  storyId: string | null = null;
  viewMode = "story";
  index: IndexJson | null = null;
  indexState: "loading" | "ok" | "error" = "loading";
  serverReadOnly = false;
  /** Workspace-relative paths the server cannot write right now. */
  unwritable = new Set<string>();
  /** Required browser features that are missing; non-empty keeps the tool suspended. */
  readonly missing: string[] = missingCapabilities();
  effective: EffectiveState = { state: "off", reason: null };
  selected: Element | null = null;
  /** A selected scene node (then `selected` is null). */
  selected3d: SceneTarget | null = null;
  selectedDescriptor: Descriptor | null = null;
  lastTrace: ElementTrace | null = null;
  context: TraceContext | null = null;
  private overlay: Overlay | null = null;
  private guards: Guards | null = null;
  private active = false;
  private disposers: Array<() => void> = [];
  private observer: MutationObserver | null = null;
  private refreshTimer = 0;
  private moveFrame = 0;
  private pendingMove: { x: number; y: number } | null = null;
  private readonly storyMeta = new Map<string, { title: string; name: string }>();
  private traceSeq = 0;
  readonly live = new LivePreview(
    () => this.index,
    () => this.storyId,
    (payload: PreviewStatePayload) => emitToManager(this.channel, EVENTS.previewState, payload),
  );
  /** The React components around the selection and the preview of a variant (since 1.17.0). */
  readonly variants = new ReactProps({
    dropped: () => emitToManager(this.channel, EVENTS.variantResult, { kind: "dropped" }),
    followed: (id, reached, element) => {
      emitToManager(this.channel, EVENTS.variantResult, { kind: "followed", id, reached });
      if (!this.active) return;
      // The values changed after the selection was read last, and a story rendered anew replaced the element.
      if (this.selected?.isConnected) this.select(this.selected, "hmr");
      else if (element && !this.selected3d) this.select(element, "restore");
    },
  });
  /** Exposed for the scripted browser checks. */
  readonly debug = { flattenStyleRules, specificity, sceneViews };

  get prefixes(): string[] {
    return this.index?.components?.classPrefixes ?? [];
  }

  start(): void {
    const c = this.channel;
    this.disposers.push(
      onOwnCore(c, "globalsUpdated", (p) => this.setGlobals((p as AnyPayload)?.globals as Globals)),
      onOwnCore(c, "setGlobals", (p) => this.setGlobals((p as AnyPayload)?.globals as Globals)),
      onOwnCore(c, "currentStoryWasSet", (p) =>
        this.setStory(((p as AnyPayload)?.storyId as string) ?? null, ((p as AnyPayload)?.viewMode as string) ?? "story"),
      ),
      onOwnCore(c, "storyRenderPhaseChanged", (p) => {
        const phase = (p as AnyPayload)?.newPhase;
        if (phase === "completing" || phase === "completed") this.afterRender();
      }),
      onOwnCore(c, "storyRendered", () => this.afterRender()),
      onOwnCore(c, "docsRendered", () => {
        this.viewMode = "docs";
        this.evaluate();
      }),
      onManager<{ clear?: boolean; descriptor?: Descriptor }>(c, EVENTS.select, (p) => {
        if (p.clear) this.clearSelection("cleared");
        else if (p.descriptor) this.restoreFrom(p.descriptor, "restore");
      }),
      onManager<NavigatePayload>(c, EVENTS.navigate, (p) => {
        if (!this.active) return;
        if ("descriptor" in p && scene.isSceneDescriptor(p.descriptor)) {
          const found = scene.resolve(p.descriptor);
          if (found) this.select3d(found.node, found.view, "panel");
        } else if ("descriptor" in p) {
          const element = resolve(p.descriptor);
          if (element) this.select(element, "panel");
        } else this.navigate(p.action, "panel");
      }),
      onManager<{ descriptor: Descriptor | null }>(c, EVENTS.highlight, (p) => {
        const descriptor = this.active ? p.descriptor : null;
        if (descriptor && scene.isSceneDescriptor(descriptor)) {
          const found = scene.resolve(descriptor);
          this.overlay?.setHighlight(found ? new SceneTarget(found.node, found.view) : null, found ? scene.labelFor(found.node) : "");
          return;
        }
        const element = descriptor ? resolve(descriptor) : null;
        this.overlay?.setHighlight(element, element ? labelFor(element, this.prefixes) : "");
      }),
      onManager<SyncPayload>(c, EVENTS.sync, (p) => this.live.sync(p)),
      // The viewer's language choice comes from the manager; the chrome already on screen is relabelled, the story is not reloaded.
      onManager<{ locale: string | null }>(c, EVENTS.locale, (p) => {
        if (setViewerLocale(p.locale ?? null)) this.overlay?.relabel();
      }),
      onManager<{ ready: boolean; scope?: "dom" | "scene" | "both" }>(c, EVENTS.agent, (p) => {
        this.agentReady = Boolean(p.ready);
        this.agentScope = p.scope === "scene" || p.scope === "both" ? p.scope : "dom";
        this.overlay?.setAgentReady(this.agentOffered());
      }),
      // An AI import replaced model files: the story's loaders cache them, so the page loads again; the selection is restored from its descriptor.
      onManager(c, EVENTS.reload, () => window.location.reload()),
      onManager<{ phase?: "expect" | "written" | "cancel"; object: string; to: string }>(c, EVENTS.selectSwapped, (p) => this.swapEvent(p.phase ?? "written", p.object, p.to)),
      onManager<{ armId: string; draftIds: string[] }>(c, EVENTS.applyArm, (p) => void this.arm(p.armId, p.draftIds)),
      onManager<{ armId: string; draftIds: string[] }>(c, EVENTS.applyCancel, (p) => {
        this.live.unsettleLocal(p.draftIds);
        void this.live.reconcile();
      }),
      onManager<VariantCommand>(c, EVENTS.variant, (p) => {
        if (p.phase === "clear") this.variants.clear();
        else if (p.phase === "follow") this.variants.followWrite(p.id, p.component, p.prop, p.value);
        // A choice made for an earlier selection is not shown on this one.
        else if (!this.active || p.traceId !== this.componentsFor || !this.variants.show(p.candidate, p.prop, p.to)) emitToManager(c, EVENTS.variantResult, { kind: "dropped" });
      }),
      onManager<VerifyRequest>(c, EVENTS.applyWritten, (p) => void this.verify(p)),
      onManager<{ rowId: string; scope: ScopeId; traceId: string }>(c, EVENTS.probe, (p) => {
        void this.probe(p.rowId, p.scope).then((result) =>
          emitToManager(c, EVENTS.probeResult, { rowId: p.rowId, scope: p.scope, traceId: p.traceId, result }),
        );
      }),
    );
    const globals = (c.last("globalsUpdated") ?? c.last("setGlobals")) as AnyPayload[] | undefined;
    if (globals?.[0]?.globals) this.globals = globals[0].globals as Globals;
    const story = c.last("currentStoryWasSet") as AnyPayload[] | undefined;
    if (story?.[0]) {
      this.storyId = (story[0].storyId as string) ?? null;
      this.viewMode = (story[0].viewMode as string) ?? "story";
    }
    this.observer = new MutationObserver((records) => {
      if (records.some((r) => r.type === "attributes")) this.evaluate();
      if (records.some((r) => r.type !== "attributes") && styleTextsChanged()) this.scheduleRefresh();
    });
    styleTextsChanged();
    this.observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    this.observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    const hot = import.meta.hot;
    if (hot) {
      const onUpdate = () => this.scheduleRefresh();
      hot.on("vite:afterUpdate", onUpdate);
      this.disposers.push(() => hot.off?.("vite:afterUpdate", onUpdate));
    }
    emitToManager(c, EVENTS.ready, {});
    void this.loadIndex();
    this.evaluate();
  }

  destroy(): void {
    for (const dispose of this.disposers.splice(0)) dispose();
    this.observer?.disconnect();
    clearTimeout(this.refreshTimer);
    this.deactivate();
  }

  // ---- index ---------------------------------------------------------------

  async loadIndex(): Promise<void> {
    try {
      const [indexResponse, stateResponse] = await Promise.all([
        fetch(`${API_BASE}/index`, { credentials: "same-origin", cache: "no-store" }),
        fetch(`${API_BASE}/state`, { credentials: "same-origin", cache: "no-store" }),
      ]);
      if (!indexResponse.ok) throw new Error(`index ${indexResponse.status}`);
      this.index = (await indexResponse.json()) as IndexJson;
      const state = stateResponse.ok
        ? ((await stateResponse.json()) as { readOnly?: { active?: boolean }; writableSet?: { unwritable?: Array<{ file: string }> } })
        : null;
      this.serverReadOnly = Boolean(state?.readOnly?.active);
      this.unwritable = new Set((state?.writableSet?.unwritable ?? []).map((entry) => entry.file));
      this.indexState = "ok";
      scene.setComponentNames(this.index.scene?.components.names);
      // The binding's language wins over the browser's (the viewer's choice wins over both); chrome already on screen is relabelled.
      if (applyBindingLocale(this.index.locale ?? null)) this.overlay?.relabel();
    } catch {
      this.index = null;
      this.indexState = "error";
    }
    this.context = null;
    this.evaluate(true);
    if (this.missing.length === 0) void this.live.reconcile();
    if (this.active) {
      this.emitTokenValues();
      this.scheduleLayout();
      if (this.selectedDescriptor && !this.swapPending()) this.restoreFrom(this.selectedDescriptor, "hmr");
    }
  }

  scheduleRefresh(): void {
    this.context = null;
    if (this.missing.length === 0) void this.live.reconcile();
    clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => void this.loadIndex(), 150);
  }

  // ---- effective state -----------------------------------------------------

  computeEffective(): EffectiveState {
    if (this.globals[GLOBAL_KEY] !== true) return { state: "off", reason: null };
    // Without a required platform feature nothing of the tool runs.
    if (this.missing.length > 0) return { state: "suspended", reason: "unsupported-browser", detail: this.missing.join(", ") };
    if (this.viewMode !== "story") return { state: "suspended", reason: "docs" };
    if (this.globals.figmaExport === "on") return { state: "suspended", reason: "figma-export" };
    if (typeof this.globals.prototypeMode === "string" && this.globals.prototypeMode !== "story") {
      return { state: "suspended", reason: "prototype-mode" };
    }
    if (storyRoot()?.querySelector(".prototype-inspector")) return { state: "suspended", reason: "prototype-mode" };
    if (document.body.classList.contains("sb-show-errordisplay")) return { state: "suspended", reason: "story-error" };
    if (this.indexState === "error") return { state: "suspended", reason: "index-unavailable" };
    return { state: "active", reason: null };
  }

  evaluate(forceStatus = false): void {
    const next = this.computeEffective();
    const changed = next.state !== this.effective.state || next.reason !== this.effective.reason;
    if (next.state !== "active") this.overlay?.setHighlight(null, "");
    this.effective = next;
    if (next.state === "active") this.activate();
    else this.deactivate();
    if (changed || forceStatus) this.emitStatus();
  }

  private activate(): void {
    if (this.active) return;
    this.active = true;
    this.overlay ??= new Overlay(
      () => void this.copyReference(),
      () => emitToManager(this.channel, EVENTS.request, { action: "agent" }),
    );
    this.overlay.setAgentReady(this.agentOffered());
    this.guards ??= new Guards({
      onMove: (x, y) => this.onMove(x, y),
      onClick: (info) => this.onClick(info),
      onKeyDown: (event) => this.onKeyDown(event),
    });
    this.overlay.mount();
    this.guards.attach();
    window.addEventListener("resize", this.onResize);
    this.live.setActive(true);
    this.emitTokenValues();
    this.emitLayout();
    if (this.selectedDescriptor && !this.swapPending()) this.restoreFrom(this.selectedDescriptor, "restore");
  }

  private deactivate(): void {
    if (!this.active) return;
    this.active = false;
    this.variants.stop();
    this.live.setActive(false);
    this.guards?.detach();
    window.removeEventListener("resize", this.onResize);
    window.clearTimeout(this.layoutTimer);
    window.clearTimeout(this.restoreTimer);
    this.overlay?.unmount();
    cancelAnimationFrame(this.moveFrame);
  }

  private layoutTimer = 0;
  private lastLayout = "";
  private readonly onResize = () => this.scheduleLayout();

  private scheduleLayout(): void {
    window.clearTimeout(this.layoutTimer);
    this.layoutTimer = window.setTimeout(() => this.emitLayout(), 120);
  }

  /** Tell the manager where the story's components are, so the inspector can keep out of their way. */
  private emitLayout(): void {
    const root = storyRoot();
    if (!root || !this.active) return;
    const obstacles: LayoutPayload["obstacles"] = [];
    for (const element of Array.from(root.querySelectorAll("[data-component]"))) {
      if (element.parentElement?.closest("[data-component]")) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) obstacles.push([Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)]);
      if (obstacles.length >= 24) break;
    }
    const payload: LayoutPayload = { obstacles, viewport: [window.innerWidth, window.innerHeight] };
    const key = JSON.stringify(payload);
    if (key === this.lastLayout) return;
    this.lastLayout = key;
    emitToManager(this.channel, EVENTS.layout, payload);
  }

  emitStatus(): void {
    emitToManager(this.channel, EVENTS.status, {
      effective: this.effective,
      storyId: this.storyId,
      indexRevision: this.index?.revision ?? null,
      serverReadOnly: this.serverReadOnly,
    });
  }

  /** Token values for picker swatches, read on the selected element's scope element (since 1.13.0). */
  emitTokenValues(): void {
    if (!this.index) return;
    const scope = this.index.tokens.scope ?? ":root";
    const at =
      (this.selected ? scopeElementOf(this.selected, scope) : null) ?? (scope === ":root" ? null : document.querySelector(scope)) ?? document.documentElement;
    const live = getComputedStyle(at);
    const values: Record<string, string> = {};
    for (const token of this.index.tokens.items) values[token.name] = live.getPropertyValue(token.name).trim();
    emitToManager(this.channel, EVENTS.tokenValues, { revision: this.index.revision, values });
  }

  // ---- story & globals -----------------------------------------------------

  private setGlobals(globals: Globals | undefined): void {
    if (!globals) return;
    this.globals = globals;
    this.context = null;
    this.evaluate();
    if (this.active) {
      this.emitTokenValues();
      if (this.selectedDescriptor && !this.swapPending()) this.restoreFrom(this.selectedDescriptor, "restore");
    }
  }

  private setStory(storyId: string | null, viewMode: string): void {
    const changed = storyId !== this.storyId;
    if (changed) {
      this.storyId = storyId;
      this.clearSelection("story-change");
    }
    this.viewMode = viewMode;
    this.evaluate(changed);
  }

  private afterRender(): void {
    this.context = null;
    this.evaluate();
    this.lastLayout = "";
    this.scheduleLayout();
    if (this.active && this.selectedDescriptor && !this.swapPending()) this.restoreFrom(this.selectedDescriptor, "hmr");
  }

  private async storyMetaFor(storyId: string | null): Promise<{ title: string; name: string } | null> {
    if (!storyId) return null;
    if (!this.storyMeta.has(storyId)) {
      try {
        const response = await fetch("/index.json", { credentials: "same-origin" });
        const json = (await response.json()) as { entries: Record<string, { title: string; name: string }> };
        for (const [id, entry] of Object.entries(json.entries)) this.storyMeta.set(id, { title: entry.title, name: entry.name });
      } catch {
        return null;
      }
    }
    return this.storyMeta.get(storyId) ?? null;
  }

  // ---- selection -----------------------------------------------------------

  private onMove(x: number, y: number): void {
    this.pendingMove = { x, y };
    if (this.moveFrame) return;
    this.moveFrame = requestAnimationFrame(() => {
      this.moveFrame = 0;
      const move = this.pendingMove;
      if (!move || !this.overlay) return;
      // The hover outline shows what a plain click here would select.
      const hit = pickAt(move.x, move.y, this.overlay.host);
      const inScene = this.sceneHit(move.x, move.y, hit);
      const node = inScene ? scene.clickTarget(inScene.mesh, this.selected3d?.node ?? null) : null;
      if (inScene && node) {
        this.overlay.setHover(new SceneTarget(node, inScene.view), scene.labelFor(node));
        return;
      }
      const target = hit ? clickTarget(hit, this.selected, this.selected ? levelOf(this.selected) : null) : null;
      this.overlay.setHover(target, target ? labelFor(target, this.prefixes) : "");
    });
  }

  /** The selection before the first click of a possible double-click. */
  private clickBase: Element | null = null;

  private clickBase3d: Obj3D | null = null;

  /** A pointer selection; a click that resolves to the current selection changes nothing. */
  private pick(target: Element): void {
    if (target !== this.selected) this.select(target, "pointer");
  }

  private pick3d(node: Obj3D, view: SceneView): void {
    if (node !== this.selected3d?.node) this.select3d(node, view, "pointer");
  }

  /** The mesh under the point when the element hit there is a canvas that draws an observed scene. */
  private sceneHit(x: number, y: number, hit: Element | null): { mesh: Obj3D; view: SceneView } | null {
    const view = hit instanceof HTMLCanvasElement ? viewOfCanvas(hit) : null;
    const found = view ? meshAt(view, x, y) : null;
    return view && found ? { mesh: found.object, view } : null;
  }

  /** The scene drawn on this element, or on a canvas inside it. */
  private viewInside(element: Element): SceneView | null {
    return sceneViews().find((view) => view.canvas === element || element.contains(view.canvas)) ?? null;
  }

  private onClick(info: ClickInfo): void {
    if (!this.overlay) return;
    const host = this.overlay.host;
    // Deep select: the deepest selectable element, whatever the current level,
    // including elements that do not receive pointer events.
    // A scene is found with the plain hit test: layers over a canvas that take no
    // pointer events (a flash, a vignette) are decoration, not what is pointed at.
    const sceneAt = () => this.sceneHit(info.x, info.y, pickAt(info.x, info.y, host));
    if (info.primaryModifier) {
      const inScene = sceneAt();
      const node = inScene ? scene.selectableAt(inScene.mesh) : null;
      if (inScene && node) {
        this.pick3d(node, inScene.view);
        return;
      }
      const deep = pickDeepAt(info.x, info.y, host);
      const target = deep ? selectableAt(deep) : null;
      if (target) this.pick(target);
      return;
    }
    // The second click of a double-click goes one level down. An element that
    // receives no pointer events loses the first click to what lies under it,
    // so the level is taken from the selection before that click when the
    // pointer is inside it, and from the current selection otherwise.
    if (info.detail >= 2) {
      const inScene = sceneAt();
      if (inScene) {
        for (const base of [this.clickBase3d, this.selected3d?.node ?? null]) {
          const child = base ? scene.childContaining(base, inScene.mesh) : null;
          if (child) {
            this.pick3d(child, inScene.view);
            return;
          }
        }
        return;
      }
      const deep = pickDeepAt(info.x, info.y, host);
      for (const base of [this.clickBase, this.selected]) {
        const child = deep && base?.isConnected ? childContaining(base, deep) : null;
        if (child) {
          this.pick(child);
          return;
        }
      }
      return;
    }
    this.clickBase = this.selected;
    this.clickBase3d = this.selected3d?.node ?? null;
    const hit = pickAt(info.x, info.y, host);
    if (!hit) {
      this.clearSelection("cleared");
      return;
    }
    const inScene = this.sceneHit(info.x, info.y, hit);
    const node = inScene ? scene.clickTarget(inScene.mesh, this.selected3d?.node ?? null) : null;
    if (inScene && node) {
      this.pick3d(node, inScene.view);
      return;
    }
    this.pick(clickTarget(hit, this.selected, this.selected ? levelOf(this.selected) : null));
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") this.clearSelection("cleared");
    else if (event.key === "Enter") this.navigate(event.shiftKey ? "parent" : "first-child", "keyboard");
    else if (event.key === "Tab") this.navigate(event.shiftKey ? "previous" : "next", "keyboard");
  }

  /** Move the selection one step; a step without a target leaves it unchanged. */
  navigate(action: "parent" | "first-child" | "next" | "previous", reason: SelectionPayload["reason"]): void {
    const current3d = this.selected3d;
    if (current3d) {
      const node = current3d.node;
      if (action === "parent") {
        // Above the outermost scene node is the canvas that draws it.
        const parent = scene.selectableParent(node);
        const canvas = parent ? null : selectableAt(current3d.view.canvas);
        if (parent) this.select3d(parent, current3d.view, reason);
        else if (canvas) this.select(canvas, reason);
        return;
      }
      const target = action === "first-child" ? scene.selectableChildren(node)[0] ?? null : scene.siblingOf(node, action === "next" ? 1 : -1);
      if (target) this.select3d(target, current3d.view, reason);
      return;
    }
    const current = this.selected;
    if (!current) return;
    if (action === "first-child" && selectableChildren(current).length === 0) {
      // Below a canvas that draws a scene are the scene's objects.
      const view = this.viewInside(current);
      const first = view ? scene.firstNode(view) : null;
      if (view && first) this.select3d(first, view, reason);
      return;
    }
    const target =
      action === "parent"
        ? selectableParent(current)
        : action === "first-child"
          ? selectableChildren(current)[0] ?? null
          : siblingOf(current, action === "next" ? 1 : -1);
    if (target) this.select(target, reason);
  }

  select(element: Element, reason: SelectionPayload["reason"]): void {
    this.selected = element;
    this.selected3d = null;
    if (!this.variants.holds(element)) this.variants.clear();
    this.overlay?.setAgentReady(this.agentOffered());
    this.selectedDescriptor = describe(element, this.storyId, this.prefixes);
    const html = element as HTMLElement;
    const width = html.offsetWidth ?? Math.round(element.getBoundingClientRect().width);
    const height = html.offsetHeight ?? Math.round(element.getBoundingClientRect().height);
    this.overlay?.setSelection(element, labelFor(element, this.prefixes), `${width} × ${height}`);
    // Swatches follow the scope element of the selection (a page may hold more than one).
    if (this.active && this.index && (this.index.tokens.scope ?? ":root") !== ":root") this.emitTokenValues();
    void this.traceSelected(reason);
  }

  /** Select a scene node; its label offers the AI control only when AI runs change 3D objects. */
  select3d(node: Obj3D, view: SceneView, reason: SelectionPayload["reason"]): void {
    const target = new SceneTarget(node, view);
    this.variants.clear();
    this.selected = null;
    this.selected3d = target;
    this.selectedDescriptor = scene.describe(node, this.storyId);
    this.overlay?.setSelection(target, scene.labelFor(node), formatDimensions(target.dimensions(), this.index?.scene?.units ?? null));
    this.overlay?.setAgentReady(this.agentOffered());
    void this.traceSelected(reason);
  }

  /** The AI control is offered for the kind of selection AI runs change: elements, or 3D objects that belong to a listed object. */
  private agentOffered(): boolean {
    if (!this.agentReady) return false;
    // A 3D selection needs a listed object (a canvas without one is not offered); an element needs a scope with elements.
    if (this.selected3d) return this.agentScope !== "dom" && Boolean(this.selectedDescriptor?.anchor.component);
    return this.agentScope !== "scene";
  }

  clearSelection(reason: SelectionPayload["reason"]): void {
    const had = this.selected !== null || this.selected3d !== null || this.selectedDescriptor !== null;
    window.clearTimeout(this.restoreTimer);
    this.variants.clear();
    this.selected = null;
    this.selected3d = null;
    this.overlay?.setAgentReady(this.agentOffered());
    this.selectedDescriptor = null;
    this.lastTrace = null;
    this.traceSeq += 1;
    this.overlay?.setSelection(null, "", "");
    if (had) {
      emitToManager(this.channel, EVENTS.selection, { trace: null, reason });
      emitToManager(this.channel, EVENTS.children, { traceId: null, breadcrumb: [], children: [] } satisfies ChildrenPayload);
    }
  }

  private breadcrumbOf(element: Element): ChildrenPayload["breadcrumb"] {
    return ancestry(element).flatMap((node) => {
      const descriptor = describe(node, this.storyId, this.prefixes);
      return descriptor ? [{ label: labelFor(node, this.prefixes), descriptor, componentRoot: node.hasAttribute("data-component") }] : [];
    });
  }

  /** Breadcrumb (selectable ancestors) and children of the selection, for the panel. */
  private relatives(element: Element, traceId: string): ChildrenPayload {
    return {
      traceId,
      breadcrumb: this.breadcrumbOf(element),
      children: selectableChildren(element).flatMap((node) => {
        const descriptor = describe(node, this.storyId, this.prefixes);
        return descriptor ? [{ label: labelFor(node, this.prefixes), descriptor }] : [];
      }),
    };
  }

  /** For a scene node: the elements down to its canvas, then the scene nodes down to it; its children, at most 60. */
  private relatives3d(target: SceneTarget, traceId: string): ChildrenPayload {
    const canvas = selectableAt(target.view.canvas);
    return {
      traceId,
      breadcrumb: [
        ...(canvas ? this.breadcrumbOf(canvas) : []),
        ...scene.ancestry(target.node).map((node) => ({ label: scene.labelFor(node), descriptor: scene.describe(node, this.storyId), componentRoot: scene.isComponentRoot(node) })),
      ],
      children: scene
        .selectableChildren(target.node)
        .slice(0, 60)
        .map((node) => ({ label: scene.labelFor(node), descriptor: scene.describe(node, this.storyId) })),
    };
  }

  private restoreTimer = 0;

  /** Models load after the story renders: a scene selection is looked for again, for up to 10 seconds. */
  private restore3d(descriptor: Descriptor, reason: SelectionPayload["reason"], attempt = 0): void {
    window.clearTimeout(this.restoreTimer);
    const found = scene.resolve(descriptor);
    if (found) {
      this.select3d(found.node, found.view, reason);
      return;
    }
    this.selected = null;
    this.selected3d = null;
    this.selectedDescriptor = descriptor;
    this.overlay?.setSelection(null, "", "");
    if (descriptor.storyId !== null && descriptor.storyId !== this.storyId) return;
    if (attempt >= 40) {
      this.clearSelection("lost");
      return;
    }
    this.restoreTimer = window.setTimeout(() => {
      if (this.active && this.selectedDescriptor === descriptor) this.restore3d(descriptor, reason, attempt + 1);
    }, 250);
  }

  private swapTimer = 0;
  /**
   * Where the swapped object was, taken before the write: hot reload can replace it before the write is answered.
   * For a resize (`from === to`) also the object itself and its scale: hot reload may keep it and only rescale it.
   */
  private swapWas: {
    from: string;
    to: string;
    at: number;
    before: Set<Obj3D>;
    near: [number, number, number] | null;
    path: string | null;
    rect: [number, number, number, number] | null;
    node: Obj3D | null;
    scale: [number, number, number] | null;
  } | null = null;

  /** While a swap is written and its hot reload lands, the old selection is not restored: the swap selects the new object. */
  private swapPending(): boolean {
    return this.swapWas !== null && Date.now() - this.swapWas.at < 15000;
  }

  private static canvasRect(canvas: HTMLCanvasElement): [number, number, number, number] {
    const r = canvas.getBoundingClientRect();
    return [r.left + window.scrollX, r.top + window.scrollY, r.width, r.height];
  }

  /** Where a canvas sits in the page's element tree: hot reload replaces the canvas but builds the same tree. */
  private static canvasPath(canvas: HTMLCanvasElement): string {
    const steps: number[] = [];
    for (let node: Element | null = canvas; node && node.parentElement; node = node.parentElement) steps.push([...node.parentElement.children].indexOf(node));
    return steps.reverse().join("/");
  }

  /**
   * A placed object is swapped or resized (`expect` before the write, `written` after it, `cancel` when nothing was written).
   * The story updates through hot reload, without a story render: wait (up to 10 seconds) for an object named `to`
   * that was not there before, on the canvas where the old one was (found again by its place in the page's element
   * tree, since hot reload may replace every canvas and shift the page while they load), and select the one nearest
   * to where the old one was; when none appears, the selection is lost. World positions are only compared on one
   * canvas: each has its own world. A resize names the same object twice: when hot reload keeps the object, it is
   * selected again once its scale changed (so the inspector reads the new one), or after the wait when it is still
   * in a scene.
   */
  private swapEvent(phase: "expect" | "written" | "cancel", from: string, to: string): void {
    window.clearTimeout(this.swapTimer);
    if (phase === "cancel") {
      this.swapWas = null;
      return;
    }
    if (phase === "expect" || !this.swapWas || this.swapWas.from !== from || this.swapWas.to !== to) {
      const root = this.selected3d ? scene.nearestRoot(this.selected3d.node) : null;
      const own = root && root.name === from ? root : null;
      const canvas = own && this.selected3d ? this.selected3d.view.canvas : null;
      this.swapWas = {
        from,
        to,
        at: Date.now(),
        before: new Set(scene.rootsNamed(to)),
        near: own ? scene.worldPosition(own) : null,
        path: canvas ? Runtime.canvasPath(canvas) : null,
        rect: canvas ? Runtime.canvasRect(canvas) : null,
        node: from === to ? own : null,
        scale: from === to && own ? [own.scale.x, own.scale.y, own.scale.z] : null,
      };
    }
    if (phase === "written") this.followSwap(0);
  }

  private followSwap(attempt: number): void {
    const was = this.swapWas;
    if (!was) return;
    const views = sceneViews();
    const fresh = scene
      .rootsNamed(was.to)
      .filter((node) => !was.before.has(node))
      .map((node) => ({ node, view: views.find((v) => v.scene === scene.sceneOf(node)) ?? null }))
      .filter((c): c is { node: Obj3D; view: SceneView } => c.view !== null);
    const pool = was.path ? fresh.filter((c) => Runtime.canvasPath(c.view.canvas) === was.path) : fresh;
    if (pool.length > 0) {
      const distance = (node: Obj3D) => {
        const at = scene.worldPosition(node);
        return was.near && at ? Math.hypot(at[0] - was.near[0], at[1] - was.near[1], at[2] - was.near[2]) : 0;
      };
      const best = pool.reduce((a, b) => (distance(b.node) < distance(a.node) ? b : a));
      this.swapWas = null;
      this.select3d(best.node, best.view, "restore");
      return;
    }
    // A resize that hot reload applied to the same object: select it again once it is rescaled, or at the end of the wait.
    const kept = was.node ? views.find((v) => v.scene === scene.sceneOf(was.node!)) ?? null : null;
    if (was.node && kept) {
      const now = was.node.scale;
      const rescaled = !was.scale || Math.abs(now.x - was.scale[0]) > 1e-6 || Math.abs(now.y - was.scale[1]) > 1e-6 || Math.abs(now.z - was.scale[2]) > 1e-6;
      if (rescaled || attempt >= 40 || !this.active) {
        this.swapWas = null;
        this.select3d(was.node, kept, "restore");
        return;
      }
    }
    if (attempt >= 40 || !this.active) {
      this.swapWas = null;
      // The page was built differently: the canvas nearest to where the old one was on the page, when it overlaps
      // that place; one new object anywhere is still the one; otherwise the selection is lost.
      const away = (canvas: HTMLCanvasElement) => {
        if (!was.rect) return Infinity;
        const r = Runtime.canvasRect(canvas);
        return Math.hypot(r[0] + r[2] / 2 - (was.rect[0] + was.rect[2] / 2), r[1] + r[3] / 2 - (was.rect[1] + was.rect[3] / 2));
      };
      const placed = was.rect ? fresh.filter((c) => away(c.view.canvas) <= Math.max(was.rect![2], was.rect![3]) / 2) : [];
      const last = placed.length > 0 ? placed.reduce((a, b) => (away(b.view.canvas) < away(a.view.canvas) ? b : a)) : fresh.length === 1 ? fresh[0] : null;
      if (last) {
        this.select3d(last.node, last.view, "restore");
        return;
      }
      this.clearSelection("lost");
      return;
    }
    this.swapTimer = window.setTimeout(() => this.followSwap(attempt + 1), 250);
  }

  private restoreFrom(descriptor: Descriptor, reason: SelectionPayload["reason"]): void {
    if (scene.isSceneDescriptor(descriptor)) {
      this.restore3d(descriptor, reason);
      return;
    }
    const element = resolve(descriptor);
    if (element) {
      this.select(element, reason);
      return;
    }
    const root = storyRoot();
    const rendered = !!root && root.childElementCount > 0 && !document.body.classList.contains("sb-show-preparing-story");
    if (!rendered || (descriptor.storyId !== null && descriptor.storyId !== this.storyId)) {
      // The story is not on screen yet: keep the descriptor and retry after render.
      this.selected = null;
      this.selectedDescriptor = descriptor;
      return;
    }
    this.clearSelection("lost");
  }

  async ensureContext(): Promise<TraceContext | null> {
    if (!this.index) return null;
    if (!this.context) this.context = await buildContext(this.index, this.unwritable);
    return this.context;
  }

  private async traceSelected(reason: SelectionPayload["reason"]): Promise<void> {
    const sequence = ++this.traceSeq;
    const target3d = this.selected3d;
    if (target3d) {
      const meta = await this.storyMetaFor(this.storyId);
      const descriptor = this.selectedDescriptor;
      if (sequence !== this.traceSeq || target3d !== this.selected3d || !descriptor) return;
      const trace = traceSceneNode(target3d, this.index, {
        storyId: this.storyId,
        storyTitle: meta?.title ?? null,
        storyName: meta?.name ?? null,
        traceId: `t${sequence}`,
        descriptor,
      });
      this.lastTrace = trace;
      emitToManager(this.channel, EVENTS.selection, { trace, reason });
      emitToManager(this.channel, EVENTS.children, this.relatives3d(target3d, trace.traceId));
      return;
    }
    const element = this.selected;
    if (!element || !this.index) return;
    const context = await this.ensureContext();
    const meta = await this.storyMetaFor(this.storyId);
    if (sequence !== this.traceSeq || !context || element !== this.selected) return;
    const trace = traceElement(element, context, {
      storyId: this.storyId,
      storyTitle: meta?.title ?? null,
      storyName: meta?.name ?? null,
      traceId: `t${sequence}`,
    });
    this.lastTrace = trace;
    emitToManager(this.channel, EVENTS.selection, { trace, reason });
    if (trace) emitToManager(this.channel, EVENTS.children, this.relatives(element, trace.traceId));
    if (trace && this.index.components?.variants) {
      this.componentsFor = trace.traceId;
      emitToManager(this.channel, EVENTS.componentProps, { traceId: trace.traceId, ...this.variants.around(element) } satisfies ComponentPropsPayload);
    }
  }

  /** The selection the last component report was for. */
  private componentsFor: string | null = null;

  /** Whether the manager said agent runs are ready (the label's AI control). */
  private agentReady = false;
  private agentScope: "dom" | "scene" | "both" = "dom";

  /** The last text handed to the clipboard (kept for scripted checks). */
  lastCopied: string | null = null;

  async copyReference(): Promise<void> {
    if (!this.lastTrace) return;
    const text = buildReference(this.lastTrace);
    this.lastCopied = text;
    try {
      await navigator.clipboard.writeText(text);
      this.overlay?.showToast(t("overlay.copied"));
    } catch {
      emitToManager(this.channel, EVENTS.request, { action: "copy", text });
      this.overlay?.showToast(t("overlay.copiedViaPanel"));
    }
  }

  /** Before an apply: measure each witness with previews on (B) and off (A). */
  private async arm(armId: string, draftIds: string[]): Promise<void> {
    const drafts = this.live.currentDrafts().filter((d) => draftIds.includes(d.id));
    const targets = drafts.map((draft) => ({
      draft,
      element: draft.witness && draft.storyId === this.storyId ? resolve(draft.witness.descriptor) : null,
    }));
    const previewed = new Map<string, string>();
    for (const { draft, element } of targets) if (element && draft.witness) previewed.set(draft.id, measure(element, draft.witness.property));
    this.live.settleLocal(draftIds);
    this.live.clearAll();
    const witnesses: Witness[] = [];
    for (const { draft, element } of targets) {
      if (!element || !draft.witness) continue;
      witnesses.push({
        draftId: draft.id,
        storyId: draft.storyId,
        descriptor: draft.witness.descriptor,
        property: draft.witness.property,
        A: measure(element, draft.witness.property),
        B: previewed.get(draft.id) ?? "",
      });
    }
    void this.live.reconcile();
    saveArmed({ armId, draftIds, drafts, witnesses, armedAt: Date.now() });
    emitToManager(this.channel, EVENTS.applyArmed, { armId, witnesses: witnesses.length });
  }

  private async waitReady(timeout: number): Promise<void> {
    const started = Date.now();
    for (;;) {
      const root = storyRoot();
      const rendered = !!root && root.childElementCount > 0 && !document.body.classList.contains("sb-show-preparing-story");
      if ((this.index && rendered) || Date.now() - started > timeout) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  private async verify(request: VerifyRequest): Promise<void> {
    await this.waitReady(15000);
    const result = await runVerification(request, {
      index: () => this.index,
      storyId: () => this.storyId,
      settleAndClear: async () => {
        this.live.settleLocal(request.draftIds);
        await this.live.reconcile();
      },
      onSoftTimeout: () => emitToManager(this.channel, EVENTS.verifyProgress, { applyId: request.applyId, message: "verify.waiting" }),
    });
    emitToManager(this.channel, EVENTS.verifyResult, { applyId: request.applyId, mode: request.mode, ...result });
  }

  /** Probe one scope of a row of the current trace: does its target drive the selected element? */
  async probe(rowId: string, scopeId: ScopeId | null = null): Promise<ProbeResult | "no-trace"> {
    const context = await this.ensureContext();
    const row = this.lastTrace?.rows.find((r) => r.id === rowId);
    if (!context || !row || !this.selected) return "no-trace";
    const scope = row.scopes.find((s) => s.id === (scopeId ?? row.defaultScope ?? row.scopes[0]?.id));
    if (!scope) return "no-target";
    const result = probeScope(this.selected, row, scope, context);
    // A probe may have rebuilt a sheet from its text: put the previews back.
    void this.live.reconcile();
    return result;
  }
}

export function bootRuntime(): Runtime | null {
  if (!isMainPreviewFrame()) return null;
  // Before any story renders, so the scenes three.js creates are announced to Code Layer.
  installSceneCapture();
  const scope = globalThis as unknown as Record<string, Runtime | undefined>;
  const existing = scope[RUNTIME_KEY];
  if (existing) return existing;
  const runtime = new Runtime();
  scope[RUNTIME_KEY] = runtime;
  (window as unknown as Record<string, unknown>).__CODE_LAYER__ = runtime;
  runtime.start();
  return runtime;
}

export function disposeRuntime(): void {
  const scope = globalThis as unknown as Record<string, Runtime | undefined>;
  scope[RUNTIME_KEY]?.destroy();
  delete scope[RUNTIME_KEY];
}
