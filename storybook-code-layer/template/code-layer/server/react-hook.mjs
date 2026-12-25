// The early script of component variants (since 1.17.0). React announces itself to its developer tools' hook
// when it is loaded, so the hook has to be listened to before that: the preset puts this script in the
// preview's head, only in development and only with `components.variants` in the binding.
//
// A hook that others put there is joined, never lost: React Refresh adds to it, and Storybook's own preview page
// replaces it with the one of the window around it (the React DevTools extension's, or none). That one is shared
// with other windows, so it is not changed: this window gets a layer of its own over it, which passes every call on.
import { configPathFor, loadConfig } from "./config.mjs";
import path from "node:path";

function listen() {
  const NAME = "__REACT_DEVTOOLS_GLOBAL_HOOK__";
  const state = (window.__CODE_LAYER_REACT__ ??= { hooked: false, renderers: new Map(), roots: new Map(), listeners: new Set() });
  if (state.hooked) return;
  state.hooked = true;
  const nothing = () => {};
  let next = 0;
  const own = () => ({
    renderers: new Map(),
    supportsFiber: true,
    inject: () => next++,
    onScheduleFiberRoot: nothing,
    onCommitFiberRoot: nothing,
    onCommitFiberUnmount: nothing,
  });
  const join = (hook, target) => {
    const { inject, onCommitFiberRoot } = hook;
    target.inject = function (renderer) {
      const id = inject.apply(this, arguments);
      state.renderers.set(id, renderer);
      return id;
    };
    target.onCommitFiberRoot = function (id, root) {
      if (root?.current?.child) state.roots.set(root, id);
      else state.roots.delete(root);
      const result = onCommitFiberRoot?.apply(this, arguments);
      for (const listener of [...state.listeners]) {
        try {
          listener();
        } catch {
          // A listener of Code Layer never breaks the story's render.
        }
      }
      return result;
    };
    return target;
  };
  const there = Object.getOwnPropertyDescriptor(window, NAME);
  if (there && !there.configurable) {
    // The extension's hook of this window cannot be replaced, by Storybook's page either: listen on it directly.
    const hook = window[NAME];
    if (hook?.inject) join(hook, hook);
    return;
  }
  const layer = (hook) => (hook?.inject ? join(hook, Object.create(hook)) : join(own(), own()));
  let source = window[NAME];
  let current = layer(source);
  Object.defineProperty(window, NAME, {
    configurable: true,
    enumerable: true,
    get: () => current,
    set: (hook) => {
      if (hook === current || hook === source) return;
      source = hook;
      current = layer(hook);
    },
  });
}

/** The script element, or "" when the binding does not switch variants (or cannot be read: the server says why). */
export function reactHookHead(configDir) {
  try {
    const config = loadConfig({ projectRoot: path.dirname(configDir), configFile: configPathFor(configDir) });
    return config.components.variants ? `<script data-code-layer-react>(${listen})();</script>` : "";
  } catch {
    return "";
  }
}
