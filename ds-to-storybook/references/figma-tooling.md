# Figma Export Addon And Import Plugin

Read this before installing, configuring, checking, or reporting on the bundled Figma export addon or the Storybook Code To Design importer. Skip it when neither tool is in scope. The binding rules are the Figma gates in `SKILL.md`; this file holds the steps and the rules that matter only while working on the tooling.

## Contents

- Figma Export Addon
- Rules For The Export Addon
- Figma Import Plugin
- Rules For The Importer
- Sync Back From Figma

## Figma Export Addon

Auto-install and configure the bundled `@harrychuang/storybook-addon-figma-export` only when its verified baseline requirements are met:

- Storybook exists and is `^10`
- renderer and builder signals are unambiguous, or the user supplies an explicit `--renderer` override
- package manager is detectable
- `.storybook/main.*` has a safe ESM default-export shape; `.storybook/preview.*` is either absent or can be wrapped safely

If the bundled `storybook-template` was installed in this pass, treat its vendored addon package, `.storybook/figma-export.config.ts`, and review server wiring as the addon baseline. Update the template config and source URL mappings as needed; do not run `install_figma_export_addon.mjs` unless the vendored addon package is missing or the template wiring has been removed.

The addon package is vendored in this skill at `assets/figma-export-addon/`, sourced from `harrychuang/storybook-addons#main:packages/figma-export`. Do not install it from GitHub during normal use. On verified React or Vue 3 Vite Story view, its additive visual-comments workflow may persist trusted-LAN/no-auth meeting data and portable reports under `design-system/figma-export-review/`; keep `visualComments` and `commentsDir` project-local, treat screenshots as durable state evidence rather than state replay, and never delete that directory during addon rollback. From addon 0.10.0 each comment has a kind, Visual fix or Tracking: a Tracking comment marks an analytics requirement on the Story, its report card's `Copy AI prompt` yields a `# Tracking Instrumentation Request` (event name, parameters, recording timing, value definitions; unstated fields stay `unspecified`), and `Copy tracking prompts` copies every Open Tracking comment of a meeting in one request. The addon only copies text and never calls an AI service. From addon 0.11.0 commenting needs no meeting first (the first comment creates `Notes YYYY-MM-DD`), the composer opens beside the pin on the Story, `C` starts a comment and `Cmd/Ctrl+Enter` saves it (`visualComments.shortcuts: false` disables both), and saving does not reload the preview. From addon 0.13.0 the panel's **Meetings** section gives each meeting with comments on the current Story a **View** switch: one meeting at a time is laid over the Story with its comments, pins (same numbers as its report), Edit, Delete, and `Copy tracking prompts`, closed meetings included; every switch starts off, and saving a comment views the meeting that stored it. Hovering a saved pin shows the comment with its original screenshot. From addon 0.14.0 the preview calls `configureFigmaExportReview(figmaExportOptions, reviewOptions)` once at module level instead of adding a review decorator, and the addon must be listed before the Prototype Inspector preset in `addons`, so the panel and comments also work in UI Flow; host pages can declare comment views and anchors (`data-sbfx-view`, `data-sbfx-anchor`, `data-sbfx-canvas`) so pins stay on a frame, a connection line, or a canvas point through panning and zooming, and comments of each view are listed and reported separately. From addon 0.15.0 saved pins can be dragged (or moved with the Arrow keys) to move their comments, with Undo, and Edit opens beside the pin; a comment moved off its captured frame is marked Moved since the screenshot. See `references/figma-export-review-setup.md`. DOM-to-image does not promise framebuffer-perfect capture for video, WebGL, nested iframes, or cross-origin images without CORS.

Install it with the bundled installer:

```sh
node <skill-root>/scripts/install_figma_export_addon.mjs <product-repo-root>
```

The installer first reads package dependencies and static `.storybook/main.*` references, then reports `renderer`, `builder`, `storybookMajor`, `confidence`, `signals`, and independent `coreExport`, `reviewWorkspace`, `visualComments`, and `persistence` states. Conflicting or unknown renderer evidence fails before package, lockfile, tarball, or Storybook config mutation. `--renderer <react|vue3|angular|svelte|web-components>` resolves a known conflict; it does not override an unsupported builder/version matrix. `--json` emits one machine-readable report on stdout.

After preflight, the installer packs the vendored addon into a versioned tarball at `.storybook/vendor/harrychuang-storybook-addon-figma-export-<version>.tgz`, detects the package manager, and installs it as a local `file:` dependency plus `@storybook/icons` when needed. It generates renderer-neutral `.storybook/figma-export.main.mjs` and `.storybook/figma-export.preview.mjs` wrappers and wraps safe ESM default exports without replacing existing config objects. React + Vite and Vue 3 + Vite on Storybook 10 or 11 receive full review/server wiring; other supported combinations receive core export wiring only. A config that uses CSF factories (`defineMain`/`definePreview`) stops the installer before it changes anything, because Storybook then ignores the addon's preview code. Ask the user before converting an existing project: its `preview.meta()` stories must change too. Use `--skip-configure` when equivalent project-owned wiring already exists, or `--configure-only` to regenerate wrappers without changing dependencies.

Commit the tarball together with `package.json`, the lockfile, generated wiring, and the modified Storybook config files so teammates and CI install the same version. Re-running upgrades in place; `--check` reports bundled vs installed versions; `--copy-only` only produces the tarball. Older copied-directory installs are migrated to `figma-export-addon-legacy-backup` until verified and deleted. If the bundled asset is missing/incomplete or config cannot be wrapped safely, mark `figma-export-addon` as `blocked`; do not fall back to GitHub or overwrite project-owned wiring.

To ship an addon update through this skill, refresh `assets/figma-export-addon/` with new `dist/` output and a version bump in its `package.json`, then re-run the installer in each product repo. The installer keys upgrades off that version, so never change `dist/` without bumping the version. Read `references/tooling-updates.md` for the full machine/project/Figma update journey and the user-facing reporting checklist.

If Storybook is missing or not version 10 or 11, do not auto-install or force the addon; mark `figma-export-addon` as `unavailable` or `blocked` with the reason and continue core Storybook implementation. For Storybook 10 and 11, trust the per-capability report: `supported` may be wired, `unsupported` must be omitted, and `unverified` requires a separate validation pass. Do not install, upgrade, or migrate the app solely for this addon. Do not create a full Vue template; validate Vue through the product-native Storybook and the addon's real Vue fixture.

Generate a project-local addon config before editing `.storybook/main.*` or `.storybook/preview.*`:

```sh
node <skill-root>/scripts/generate_figma_export_config.mjs <design-system-package-root> --product-root <product-repo-root> --write
```

Default output is `<product-repo-root>/.storybook/figma-export.config.ts`; keep project-specific URLs, node IDs, class prefixes, theme globals, local graphics, token imports, review API settings, and source fallbacks there or in product code, never inside the bundled addon package.

Read `references/figma-export-review-setup.md` before wiring `.storybook/main.*` or `.storybook/preview.*`, and again if the toolbar, review overlay, Open source action, visual meeting API, or capture flow is missing. Record the vendored tarball path, installed addon version, installed package spec, generated config path, config values, config files, options, and review helper usage in the implementation map.

Read `references/figma-export-readiness.md` before implementing or changing a component/story with the addon installed. The component DOM, CSS, tokens, story metadata, and layout choices should be optimized for editable Figma JSON/importer output while preserving the extracted design. Prefer fixing DOM/CSS/token usage over patching generated export payloads.

## Rules For The Export Addon

Do not silently skip addon setup when React or Vue 3 with Vite is detected coherently on Storybook 10 or 11. Install and configure the same package before component implementation unless the user opts out. For other combinations on those versions, install core export only when the detector marks `coreExport=supported`; never wire unsupported review, comments, or persistence capabilities.

Treat unknown or conflicting renderer signals as a pre-mutation blocker. Use `--renderer` only after resolving which detected target is authoritative. Preserve the product framework: the addon has one renderer-neutral preview runtime and does not justify a React/Vue migration or a renderer-specific fork.

Use the bundled addon installer instead of GitHub dependency specs. If `@storybook/icons` is missing and package-manager install cannot reach the registry, record the addon as blocked with that dependency reason.

Keep project-specific addon settings in `.storybook/figma-export.config.ts`. Do not patch the bundled addon with product Figma file URLs, node overrides, token prefixes, theme globals, local image imports, or story sorting rules.

Do not hand-edit the installed tarball, its lockfile entry, or a legacy vendored addon directory to change addon behavior. Ship addon changes by refreshing the skill's vendored asset with a version bump and re-running the installer; use `--check` to detect outdated installs.

## Figma Import Plugin

Confirm the paired Figma importer only when the Figma export addon, bundled template, or another validated exporter produces a compatible payload. The importer consumes export JSON; it does not make an otherwise incompatible renderer export-ready.

The importer is machine-level Figma tooling, not a runtime project dependency. It ships inside this skill at `assets/figma-plugin-code-to-design/`, so on any machine with the skill installed the manifest physically lives in that machine's skill folder (for example `~/.claude/skills/design-system-to-storybook/assets/figma-plugin-code-to-design/manifest.json`); the skills repo checkout is the canonical source when present. A Figma dev plugin re-reads its built runtime on every run, so updating a loaded plugin never needs a re-import — only the files behind the imported manifest path must be refreshed.

Pick the distribution channel by audience:

- **Solo developer machine (skill installed):** load the skill-folder manifest once in Figma Desktop. Agent skill folders are hidden directories, so the Figma file dialog will not show them — press `Cmd+Shift+G` and paste the full path (or `Cmd+Shift+.` to toggle hidden files). Updates arrive by refreshing the skill copy in place (`git pull` in the skills repo checkout, or `install_agent_skill.mjs --force` for installed skill folders) — same path, no re-import.
- **Team with designers (default for shared repos):** commit a repo copy. Designer machines usually have no agent skill folder at all, and hidden paths are hard to select, so the product repo is the distribution channel: designers `git pull` and import a visible, stable manifest path. Also use this for air-gapped or deliberately self-contained workspaces.

Confirm and report the bundled plugin with:

```sh
node <skill-root>/scripts/install_figma_import_plugin.mjs [product-repo-root]
```

The default mode validates the bundled plugin (manifest, built runtime, and that the stamped `PLUGIN_VERSION` matches the plugin `package.json`), prints the plugin version, the skill-folder manifest path with the hidden-folder dialog hint, and the update flow. With a product root it also reports whether a repo copy at `figma/storybook-code-to-design/` matches the bundled plugin, is outdated (refresh with `--copy-to ... --force` and commit), or is absent.

If the bundled `storybook-template` was installed in this pass and `figma/storybook-code-to-design/manifest.json` exists, treat that importer as the template workspace's baseline: the template stays self-contained. Record the manifest path and loading instructions instead of duplicating another importer.

Create or refresh a repo copy with:

```sh
node <skill-root>/scripts/install_figma_import_plugin.mjs <product-repo-root> --copy-to figma/storybook-code-to-design [--dry-run] [--force]
```

Repo copies must include the plugin source and built runtime — `manifest.json`, `ui.html`, `code.ts`, `code.js`, `package.json`, and lock/config files — while skipping `.git`, `node_modules`, and local OS artifacts. Commit the copy together with the rest of the pass. If `code.js` is missing, mark `figma-import-plugin` as `blocked`; the Figma manifest points to that built runtime. Use `--dry-run` before copying into a non-empty target and `--force` only after explicit approval because it overwrites changed plugin files.

Report the setup steps for the chosen channel, which run once per designer machine rather than once per project:

```text
Figma importer plugin (once per machine):
1. Open Figma Desktop.
2. Go to Plugins > Development > Import plugin from manifest...
3. Select the manifest for the chosen channel:
   - repo copy: <product-repo>/figma/storybook-code-to-design/manifest.json
   - skill folder: <skill-root>/assets/figma-plugin-code-to-design/manifest.json
     (hidden folder — press Cmd+Shift+G in the file dialog and paste the path)
4. In Storybook, export JSON, then import it with Storybook Code To Design.
5. To update later: git pull (repo copy) or refresh the skill copy — no re-import needed.
```

Record the plugin version, the chosen distribution channel with its manifest path, machine setup status, and any blocked reason in the implementation map. The plugin version constant and UI badge are stamped from the plugin `package.json` by its `prebuild` script; never hand-edit `PLUGIN_VERSION` or the badge, and never patch the bundled plugin asset for a single product. Read `references/tooling-updates.md` for the full update journey across machine, project, and Figma layers.

## Rules For The Importer

Do not present the Storybook-to-Figma workflow as ready without both a compatible exporter payload and an importer that is confirmed via the skill-folder manifest, a committed repo copy, the template workspace, or explicitly blocked with a reason. The importer alone does not provide renderer compatibility.

Choose the importer distribution channel by audience and record it: the skill-folder manifest serves a solo developer machine; a committed repo copy (`--copy-to figma/storybook-code-to-design`) is the default for teams whose designers have no agent skill folder — never point a designer at a hidden skill path without the file-dialog hint. Keep an existing repo copy current: when the script reports it outdated, refresh with `--copy-to ... --force` and commit rather than leaving stale plugin files as the team channel; delete a repo copy only when every designer on that repo loads a skill-folder manifest instead. If the bundled template already provides `figma/storybook-code-to-design/manifest.json`, record that path instead of duplicating another importer.

Do not copy `.git`, `node_modules`, Storybook build output, or unrelated local artifacts when making a fallback copy, and do not omit `code.js` because `manifest.json` uses it as the Figma runtime entry. Do not hand-edit `PLUGIN_VERSION` or the UI version badge; they are stamped from the plugin `package.json` by its `prebuild` script.

## Sync Back From Figma

This skill's export pipeline is one-directional: Storybook to Figma. When a user refines imported components or pages in Figma and asks which stories need updating from those edits, switch to the `figma-storybook-sync` skill instead of comparing by eye. That skill builds the story-to-node mapping (plugin ≥ 1.10.0 writes shared plugin data `storybook/storyId` on every import for this), runs a deterministic three-way comparison against the synced baseline, and produces a routed report — token differences go to the design-system-extractor Late-Arriving Authoritative Source Pass, visual differences to `ui-visual-parity`, structural differences to manual handling. It never edits product code. The review-server baseline endpoints (`POST /__figma-export/payloads/<storyId>/promote`, `GET .../baseline`) belong to that loop: promote a story's payload only after the user confirms Figma and Storybook match again, so the frozen baseline stays the honest reference for the next comparison.
