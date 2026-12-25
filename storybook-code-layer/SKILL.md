---
name: storybook-code-layer
description: >-
  Install, check, update and remove Code Layer in a Vite-based Storybook: a
  Figma-like design mode where a person selects a rendered element, re-binds
  its design tokens, sets its flex layout or switches its React component's
  variant in an inspector with a live preview, and applies the change to the
  token files, stylesheets, spec tables or code, with verification and undo.
  Optional AI requests (off until enabled) ask a local AI CLI for changes
  the inspector cannot make: approved outside the browser, run on a copy of
  the workspace, imported as one undoable apply. three.js scenes are
  inspected read-only (size, placement, each material's palette token);
  with Blender sources, AI requests can also recolor palette entries or change
  a part's material. Use to install, check, upgrade or remove it, to
  derive or review its project binding, or to enable, check or disable AI
  requests. Editing needs a three-tier ref → sys → comp token system in CSS
  custom properties; a three project without one gets read-only 3D inspection.
---

# Storybook Code Layer

Code Layer is a local Storybook addon. This skill carries its template and the
scripts that put it into a project, keep it current and take it out again. The
skill does not edit design tokens itself: people do that in the running
Storybook, through the inspector.

What the inspector can write is narrow on purpose, and worth saying when a
person asks what they are installing:

- Values, colors and type: only swapping the token a `var(--…)` references for
  another existing token of the same kind. It never invents a number or a
  color and never creates a token.
- Literal values (since 1.4.0): a literal component of a component stylesheet
  declaration (`margin: 0`, `max-inline-size: 70%`, `#000` in a border) can be
  replaced by `var(--an existing token)` whose kind the property accepts, at
  that declaration only. The server writes only `var(`, an indexed token name
  and `)`; it never writes another literal, except when a reverse apply puts
  back the literal it recorded. Keywords, `calc()`, comma or slash lists and
  literals with no token of an accepted kind stay read-only with a reason.
- Fallbacks and aliases (since 1.15.0): in `var(--token, #fff)` the literal
  fallback is replaced with the new token's resolved value when the token is
  swapped (the only other literal the server writes). A custom property of a
  component stylesheet whose value is one `var()` of a design token
  (`--proto-accent: var(--md-sys-color-primary, #6750a4)`) is an alias: a
  row that uses it shows the token, and its default scope "This alias"
  rewrites the alias declaration, which changes every use of the alias in
  every theme; the note says how many. The declaration scope is not offered
  there. An alias of an alias, an alias in a style attribute or an unindexed
  stylesheet, and a fallback that holds another `var()` stay read-only.
- Layout (since 1.2.0): on a flex container, the direction, alignment,
  distribution and wrapping can be set to one of a fixed list of CSS keywords.
  These are not tokens, so they are written straight into the component
  stylesheet: an existing keyword is replaced, or one declaration is appended
  to the rule that declares the element's `display`. `display` itself, grid
  layout and resizing are not editable.
- Component variants (since 1.17.0, off until the binding has
  `components.variants`, see section 8): in a React 19 project, the selected
  component's own properties that are a choice between strings, or a switch,
  can be changed. The canvas shows the choice first; Apply writes that one
  value where the code sets it, and undo puts every byte back.

- AI requests (since 1.3.0, off until enabled, see section 6): the person
  describes a change in a dialog beside the inspector; a local agent command
  line tool makes it on a copy of the workspace. Only modifications of
  existing files in an allowed set are imported, as one apply that undo puts
  back byte for byte.
- 3D objects through AI requests (since 1.7.0, off until enabled, see
  section 6): in a project whose objects are built from Blender sources, a
  request may change only the color of existing
  palette entries and which token's material a part uses. Blender applies it
  to the affected objects' `.blend` files in the copy, the project's export
  runs there, and the sources, models and pictures come back as one apply.
- Swapping a placed 3D object for another (since 1.8.0, off until the
  binding has `scene.swap`, see section 7): the inspector finds where the
  story's own code places the selected object by name and offers the other
  listed objects. Swap replaces that one name (and its size number) at once;
  "Ask AI…" lets the agent change the placing code when a name alone is not
  enough, shown as a diff that is written only when the person applies it.
  Either is one apply that undo puts back byte for byte.
- Resizing a placed 3D object (since 1.10.0, with the same `scene.swap`):
  "Size" finds the same places and, where the code writes the size as one
  number, rewrites only that number at once; the canvas keeps the object
  selected, and undo puts every byte back.
- Tokens and 3D objects in one binding (since 1.11.0): a binding with
  `tokens` may also have `scene.write` and `scene.swap`. An AI request
  follows what is selected: a request about an element is checked by the
  token rules, a request about a 3D object by the 3D rules. Token applies,
  swaps, resizes and AI results share one undo history (newest first,
  whatever their kind), one write lock and one AI request at a time.

Anything else (adding a token, creating files, restructuring markup) is for a
person or an AI assistant to do in the source; the inspector's "copy object
reference" produces the text to hand over.

Paths below are relative to this skill's folder (`<skill-root>`). The scripts
read the template that sits next to them, so they work from the repository and
from any installed copy of the skill.

## What an installed project looks like

```
<storybook root>/
  .storybook/
    main.ts                      one added element at the end of `addons`
    code-layer/                  the addon (managed template files)
      preset.js, annotations.ts, manager.tsx, manager/, runtime/, server/, shared/
      code-layer.config.json     the project binding — the project's file
      INSTALL_RECEIPT.json       what the installer did
  tsconfig.json                  ".storybook/code-layer/**" in `exclude` (only when its include list covers the addon)
<workspace root>/.code-layer/    journal, backups, pending documents (location set by the binding; outside the Storybook root);
                                 with AI requests also agent-runners.json (this machine's runners) and agent/<runId>/ (the last 20 runs)
```

In `storybook dev` a toolbar toggle named "Code Layer" turns on a selection
mode and an inspector that floats over the canvas (draggable, collapsible;
Storybook's own addon panel is neither moved nor switched). `storybook build`
output contains nothing of it.

## Who owns which file

| File | Owner | The installer… |
| --- | --- | --- |
| template files in `.storybook/code-layer/` | this skill (managed) | installs, updates and deletes them, tracked by the receipt |
| `code-layer.config.json` | the project | never overwrites it; creates it only from a binding the person confirmed |
| `INSTALL_RECEIPT.json` | the installer | writes it last on install and update, deletes it last on uninstall |
| the `addons` element, the `resolve` import, the tsconfig entry | the project's files | adds them; removes only what the receipt says it added |
| the state directory | Code Layer at run time | never touches it |
| `<stateDir>/agent-runners.json` | the person, through `enable_agent.mjs` | never touches it; `--check` reads it |

## Safety boundary

- Treat the target project as the user's. Read its `AGENTS.md`, `CLAUDE.md` and editor rules first and follow them.
- Run every writing mode with `--dry-run` first and show the plan before running it for real.
- Stop the project's Storybook dev server before `--update` or `--uninstall`. The installer refuses while Code Layer's write lock is held or its journal has an unfinished write; do not delete the lock to get past that.
- Never edit files in `.storybook/code-layer/` by hand, and never pass `--force-managed` unless the person has seen which files it would overwrite and agreed.
- Never write or rewrite `code-layer.config.json` except through `derive_binding.mjs --write` with a binding the person confirmed, or by adding its `agent` key (and, for 3D objects, `scene.write`) when the person asked for AI requests and agreed to what section 6 says, or its `scene.swap` key when the person asked for object swaps or resizing and agreed to what section 7 says.
- Do not commit, push or open a pull request unless asked.
- None of the scripts starts an AI agent process or makes a network request: `enable_agent.mjs` runs the command line tools with `--version` and their help only. An agent process starts only when a person submits a request in the running Storybook and approves it outside the browser. Never submit or approve a request yourself, and never add an agent to a check or post-apply command.
- A conflict or a failed prerequisite means zero writes. Report it; do not work around it by editing the project.

## Prerequisites

- Storybook 10 or 11 with a Vite-based framework (`@storybook/*-vite`), not using CSF factories (`defineMain` / `definePreview`). Since 1.16.0 every CSS write is verified on Storybook 11.0.5 as on 10 (token, declaration and alias re-binds, theme blocks, literals, layout keywords, reverse apply); another major version is reported as `storybook-version-unverified`.
- For editing: design tokens as CSS custom properties in three tiers, `--<prefix>-ref-*`, `--<prefix>-sys-*`, `--<prefix>-comp-*`, either one file per tier, imported in that order by one entry stylesheet that the Storybook preview loads, or (since 1.12.0) all tiers in the one top-level `:root` rule of a single file, told apart by the prefix, which the preview or a component module may import; since 1.13.0 that one top-level rule may instead be on the selector the binding names as `tokens.scope` (one compound selector such as `.sv-theme`); since 1.14.0 it may be followed by theme blocks, one rule per theme the binding lists in `tokens.themes` (a compound selector the scope element matches while the theme is on, such as `.sv-theme.sv-theme--dark`); component stylesheets that reference them with `var(--…)`; component markup that marks its root with `data-component`. The ref tier is never writable in either layout.
- For 3D inspection (since 1.6.0): `three` among the project's dependencies. Nothing in the project changes: Code Layer finds the scenes through three's own developer-tools hook. A project with three and no token system gets a scene-only binding: everything is read-only, and the server has no write route.
- For 3D edits through AI requests (since 1.7.0): a binding with `scene` (scene-only, or since 1.11.0 beside `tokens`), a Blender executable on the machine, one `.blend` source per listed object, and an export script that Blender runs in the background (`-P <script> -- <object names>`) and that regenerates each object's `.glb` from its source. Material names must follow `^prefix(.+)suffix$` so a token's material can be named. Everything the export reads or writes must be inside the workspace root.
- For swapping and resizing 3D objects (since 1.8.0 and 1.10.0): a binding with `scene.components` (scene-only, or since 1.11.0 beside `tokens`), the project's own `typescript` package (Code Layer parses the story's modules with it; it bundles no parser), and stories that place objects by their listed names as string literals (`['sheep', 0.95]`, `{ name: 'bed', scale: 1.5 }`, `<Model name="sheep" scale={0.9} />`).
- For switching component variants (since 1.17.0): a binding with `tokens`, React 19 or later, TypeScript components under `components.roots`, and the project's own `typescript` package (Code Layer reads the options from the components' types). An older React shows a note in the inspector instead of the list.
- A Chromium-based browser for the people who use the inspector. Other browsers are decided by a capability check at run time: when a required platform feature is missing the tool stays suspended and says which one.
- Node.js 20.19 or newer for the scripts (verified with 24).

The installer checks the first of these and the binding; it reports what fails and writes nothing.

## 1. Derive the binding

Skip this when `.storybook/code-layer/code-layer.config.json` already exists.

```sh
node <skill-root>/scripts/derive_binding.mjs --project-root <storybook root> --json
```

The output has `binding` (a draft that already validates), `evidence` (where each value comes from), `needsConfirmation` (what the evidence does not settle), `candidates` (check and post-apply commands found in the project, listed only) and `notes`.

Go through **every** item of `needsConfirmation` with the person, in plain language, one at a time, showing the proposed value and the facts:

- `tokens.sourceOfTruth` — when token files exist in two directories: which one people edit and which one is the served copy. A wrong direction makes the copy the truth on every apply. Never decide this yourself.
- `workspaceRoot`, `stateDir` — the state directory must be outside the Storybook root and on the same volume as the files Code Layer writes; suggest adding it to `.gitignore`.
- `checks` — which candidate should gate token changes. A check runs inside a copy of the workspace that holds the proposed token files, before anything is written, so it must read the token files relative to its working directory. With no check, token changes are written without an audit: say so. If the project uses `design-system-extractor`, its `scripts/audit_tokens.mjs <candidateRoot> --strict` is the usual choice; record the script's absolute path and `sha256`.
- `postApply` — commands that regenerate derived documents after each apply. Each needs an `id`, `writes` (paths outside the Storybook root) and a `cwd`. They run after the write; a failure does not undo it.
- `components.roots`, `components.classPrefixes`, `tokens.prefix` — when listed.
- `scene.materialToken`, `scene.palette`, `scene.components` — in a project that depends on three. `materialToken` is a regular expression whose first group is the token name read from a material name (`^clay-(.+)$`); `palette` is the file (and, for a file with several, the named block: a Python dict, a JS object or a CSS rule) holding the named colors; `components` is the list naming the objects (a JSON file whose keys are object names, or `names` inline). The facts list the alternatives the derivation found; a wrong palette shows wrong tokens, never writes.
- `scene.write` — in a proposal with a scene (scene-only, or since 1.11.0 beside tokens), when a folder holds a `.blend` for most listed objects and a `package.json` script runs Blender with a Python script. It is **never in the drafted binding**: it belongs only beside the `agent` key, after the person agreed to section 6. The proposal adds `-b --factory-startup --disable-autoexec` to the script's arguments and ends them with `-- {objects}`; the facts say which were added and why. Ask whether the export regenerates exactly the listed outputs (the per-object `.glb`, pictures, and the object list it rewrites) and whether it needs a user add-on (then `--factory-startup` must go).

- `scene.swap` — in a proposal with `scene.components` (scene-only, or since 1.11.0 beside tokens), when `typescript` resolves from the project and a `src`, `app` or `stories` folder holds code. Like `scene.write` it is **never in the drafted binding**: add it only after the person agreed to section 7. `files` covers the code extensions found there; `preview` is a per-object picture folder when one exists; `size` (`key`, `width`, `height`: which numbers of each object's size are its front width and height) is proposed when most object entries have a size of three numbers. Ask whether the axes are right: they only shape the size suggestion. When it is not proposed, a note says why.
- `components.variants` (since 1.17.0) — in a proposal with tokens, when the project has React 19 or later, `typescript` resolves and at least one component has a property that is a choice between strings. **Never in the drafted binding**: add it only after the person agreed to section 8. `files` covers the `.ts` and `.tsx` files of `src`, `app` and `stories`. A React project for which it is not proposed gets a note that says why.

Only token files that belong to this Storybook are proposed: inside it, loaded by its preview, or the twin of one it serves. Token files of other projects in the same parent folder are never candidates. Without any, the proposal is scene-only (three present) or refused (`token-entry-not-found`).

Since 1.12.0 a stylesheet inside the Storybook that imports nothing and declares at least two tiers of one prefix in a top-level `:root` rule is proposed as a single token file, after any entry with tier files (more than one candidate is a `tokens.entry` question). The draft's `tokens.entry.source` is that file and its tiers name no `source` (comp writable); a tier without `source` takes the entry's file and mirror, and naming `source` on some tiers but not others is `config-invalid`. The `tokens.entry` evidence names the modules that import it and whether the preview does: when only a page or a component imports it, tokens can be edited only in stories that render one of those, and a token change in another story says the token stylesheet is not loaded. In the index, a declaration whose prefix names no tier is left out with the diagnostic `token-without-tier`; a second top-level rule in the file turns token editing off and is listed as a problem. An AI result that changes a declaration of a closed tier in the file is refused whole (`tier-not-writable`).

Since 1.13.0 a token file whose one top-level rule is on a compound selector other than `:root` (an element name, classes and ids, such as `.sv-theme`) is a candidate too, in either layout. When every token file of the proposal shares that one selector, the draft adds `tokens.scope` after `prefix`, with evidence naming the files; without the key the scope is `:root`. Tokens are then read and written in that rule: an element inside a scope element shows them and can re-bind them, and an element outside every scope element sees them undefined. A `tokens.scope` that is not one compound selector (`.a .b`, `:is(…)`, a selector list) is `config-invalid`. Tier files whose first top-level rules differ get a note instead of a scope.

Since 1.14.0 the scope rule is the file's first top-level rule, and every later rule that is the scope selector plus classes or ids (`.sv-theme.sv-theme--dark`, once per file) is a theme block: the draft lists them under `tokens.themes` in file order, each named after the last class it adds without the scope class and `--` in front (`sv-theme--dark` → `dark`), lowercased and made unique, with evidence naming the selectors; tell the person a theme can be renamed. Any other later rule (another selector, a descendant selector, `@media`) leaves `tokens.themes` out with a note, and token editing stays off until it is removed or made a theme block. A theme is active while the scope element also matches its selector; the inspector header then says `Theme: dark`, the chain follows the block in effect, and a re-bind writes that block when it declares the token (only that theme changes) and otherwise the base rule, saying under the scopes which themes change with it. No declaration is ever added to a theme block. Preview, verify, undo and the AI result check use the same block. A token declared only in a theme block can be re-bound in that theme only. Component specs and pairing are not rewritten for a theme change. Since 1.15.0 a value with a literal `var()` fallback (`var(--x, #fff)`) is re-bound with its fallback, and aliases such as the `--proto-*` block of a prototype stylesheet are followed to their tokens (see the list at the top); neither needs a binding key, but the alias's stylesheet must be under `components.roots` so that it is indexed.

Optional keys the person may want: `scene.units` (a short unit name shown after 3D sizes, such as `"m"`), `locale` (`"zh-Hant"` or `"en"`: the language for people who have not chosen one in the panel, otherwise the browser's; since 1.5.0 each person switches with the inspector header's language button, kept in their own browser, so a project rarely needs it), `tokens.tiers[sys].writable: true` (allows system-token edits, which affect every component using the role), `tokens.scope` (since 1.13.0: the selector the token rules are on, `:root` when absent; derived as above), `tokens.themes` (since 1.14.0: one to eight `{ "name", "selector" }`, the name lowercase letters, digits and hyphens starting with a letter, the selector one compound selector of classes and ids, optionally after an element name or `:root`, other than the scope; a theme is active while the scope element matches it; derived as above), `governance.pairing`, `governance.proseScan`.

Save the confirmed binding to a file outside the project and write it:

```sh
node <skill-root>/scripts/derive_binding.mjs --project-root <storybook root> --write <confirmed-binding.json>
```

`--write` validates the binding and refuses when the project already has one.

## 2. Install

```sh
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root> --dry-run
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root>
```

Install copies the template, adds the preset as the last element of `addons`, adds the tsconfig exclude entry when needed, and writes the receipt. A second run writes nothing. `--config <file>` may supply a confirmed binding instead of step 1's `--write`; an existing binding is always kept.

If `tsconfig-manual` is reported, the project's `tsconfig.json` has no `exclude` array: show the person the entry to add (`.storybook/code-layer/**`) and let them decide, because a new `exclude` list replaces TypeScript's defaults. Once it is added, `--check` reports `complete`; `--update` records it in the receipt as `present` (found, not added), so uninstall leaves it.

Then start (or restart) Storybook: the preset, the dev server part and the manager are not hot-updated.

## 3. Check

```sh
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root> --check
```

Read-only. `complete` means every template file equals the manifest, the receipt describes the installation, the binding is valid with existing paths, and the wiring is in place. Editing the binding does not make the check fail as long as it stays valid.

## 4. Update

```sh
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root> --update --dry-run
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root> --update
```

Each managed file is decided from three hashes — the new template, the receipt, the file as it is:

| File now | vs receipt | vs new template | Action |
| --- | --- | --- | --- |
| missing | — | — | install |
| present | any | identical | unchanged |
| present | identical | different | update |
| present | different | different | conflict `locally-modified-managed-file` |
| present | no entry | different | conflict `managed-target-collision` |
| present, no longer in the template | identical | — | delete |
| present, no longer in the template | different | — | conflict |
| present, never in any manifest | — | — | kept, with a warning |

One conflict stops the whole update with zero writes. Show the conflicting files; `--force-managed` discards the person's changes to them and is theirs to choose. An installation without a receipt whose files equal a released template version (for example one made during the 0.1.0 proof phase) is adopted and updated. The binding is validated against the new template and never written; when it is no longer valid the update stops and says which key to change. A newer installation is never downgraded.

After a successful update, restart Storybook. When AI requests are enabled on this machine (`<stateDir>/agent-runners.json` exists), run `enable_agent.mjs` again after updating from 1.3.0: the runner file keeps the options it was written with, and 1.3.1 added `--no-session-persistence` to Claude Code's. Until then AI requests are not ready, with the reason `runner-recipe-outdated`.

## 5. Uninstall

```sh
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root> --uninstall --dry-run
node <skill-root>/scripts/install_code_layer.mjs --project-root <storybook root> --uninstall
```

Removes the preset element, the import and the tsconfig entry only when the receipt records that the installer added them, the managed files that are unchanged, and the receipt last. It keeps the binding and the state directory (journal and backups). With a receipt written by 0.1.0 only the preset element is removed, and the output says what is left to review.

## 6. AI requests (optional)

Off unless both are true: the project binding has `"agent": { "enabled": true }` (the project's policy) and this machine has a runner file written by `enable_agent.mjs` (`<stateDir>/agent-runners.json`, the machine's decision). Requires the `agent-automation` skill (in some repositories its folder is named `agent-automation-orchestrate`) and at least one command line tool, installed on its own and signed in: Claude Code (default) or Codex. The binary bundled in a VS Code or Cursor extension does not count (see "When Claude Code is not found" below). The runner file holds this machine's absolute paths, so check that the state directory is in `.gitignore` before enabling; otherwise it would be shared with the project.

Before enabling, find out which tool would run and how it is signed in, then tell the person in plain language and wait for their agreement. Never enable it on their behalf.

1. Run the dry run shown below. It starts no agent and writes nothing; its `✔ Claude Code <version> — <path>` line names the binary that requests would use. If it reports `runner-missing` for Claude Code, follow "When Claude Code is not found" below first.
2. Check how that binary is signed in, with only the variables the runner passes. The runner gives the tool PATH, HOME, USER, SHELL, TMPDIR and LANG (and their Windows counterparts) and drops every other variable, so an `ANTHROPIC_API_KEY` exported in the shell is never used; Claude Code's restricted mode also ignores an `apiKeyHelper` in user settings.

   ```sh
   env -i PATH="$PATH" HOME="$HOME" USER="$USER" SHELL="$SHELL" TMPDIR="$TMPDIR" LANG="$LANG" <path> auth status --text
   ```

   On Windows, run `<path> auth status --text` as is; if it reports an API key taken from the environment, say that requests do not receive that variable and use the stored sign-in instead. If their shell exports `ANTHROPIC_API_KEY`, say that requests do not use it. Repeat only the sign-in method and the plan, never the email address or the organization name. Not signed in: ask them to run `claude auth login`, check again, and do not write the runner file until a sign-in is reported. The command fails or is unknown to their version: explain all three cases below and tell them where to check which one applies (the usage page of their Claude plan, or their Console organization).

Then tell them:

- The dialog in their browser will be able to start a command line tool that edits this project. Each request runs it on this machine, with the account it is signed in to, and takes a while. Say which case applies. This was verified on 2026-12-01 against Anthropic's help article "Use the Claude Agent SDK with your Claude plan"; when that article reads differently, follow the article.
  - Claude plan sign-in (Pro, Max, Team): each request draws from the plan's five-hour and weekly usage limits, which their other Claude use shares, and is not billed separately. Only when they have turned on usage credits does use beyond those limits cost money, at API rates.
  - Console account or API key sign-in: each request is billed per token to that Console organization.
  - Codex, when they ask for it: their OpenAI account.

  Changing tokens with the inspector, applying to files and undoing never start an agent.
- Every request waits for their approval outside the browser: a macOS dialog whose default button is "deny" and that shows the request, the element, the tool and the files the agent may change; or, where no dialog can be shown, a six-digit code printed in the terminal that runs Storybook. Unanswered requests are denied (60 s for the dialog, 180 s for a code).
- The agent works on a copy of the workspace. Claude Code is started with file tools only (no shell, no MCP servers: their claude.ai connectors such as Gmail or Drive are not loaded) and keeps no session on disk; Codex keeps a shell inside its sandbox, and it also starts the MCP servers listed in the person's own Codex configuration (`~/.codex/config.toml`), which run outside that sandbox. That is why Codex is not used unless they ask for it; when their configuration lists MCP servers, name them and say that those servers would be available to the agent.
- Only modifications of existing files in the allowed set reach the project: the writable token sources, files under the component roots and the component specifications, narrowed by `agent.allowedGlobs` when set. New or deleted files, added or removed tokens, edits to token mirrors and CSS that does not parse make the whole result refused, and the project is not changed.
- An accepted result is one apply: the inspector lists each changed file with its line counts, and undo puts every byte back.
- To stop: `enable_agent.mjs --disable`, or `"enabled": false` in the binding.

For 3D objects (since 1.7.0, a binding with `scene.write`; since 1.11.0 it may have `tokens` too), also say:

- A request is about a selected object or part. The agent may change only the `#RRGGBB` value of existing entries inside the palette block, and may list parts that should use another existing token's material; any other edit, a new token, an unknown object or part, or more affected objects than `scene.write.maxObjects` (default 12) refuses the whole result before Blender starts.
- Blender then runs on the copy, twice: once with Code Layer's own script to recolor the materials and reassign the parts in the affected objects' `.blend` files, once with the project's export for those objects. Both run in the background with `--factory-startup --disable-autoexec`, so scripts embedded in the `.blend` files do not run. The export renders pictures too: count about half a minute per object, on top of the agent's time. The run can be cancelled while Blender works.
- Only the palette file and the affected objects' sources and outputs may come back; anything else, an object whose source changed but whose model did not, or a changed set of object names refuses the result. The accepted files (binary ones listed with their sizes) are one apply; the story reloads to show the new model, and undo puts every byte back and reloads it again.
- With `tokens` in the same binding (since 1.11.0), the request follows the selection: a request about an element is checked against the token rules above (writable token sources, component roots, specifications), a request about a 3D object against these (the palette and the affected objects' sources and outputs). When Blender cannot be found, requests about elements and swap requests stay ready; a request to recolor an object is refused with that reason.

After they agree, run the script, showing the dry run first if you have not shown it yet:

```sh
node <skill-root>/scripts/enable_agent.mjs --project-root <storybook root> --dry-run
node <skill-root>/scripts/enable_agent.mjs --project-root <storybook root>
```

It finds node, `agent-automation` (its `scripts/run-task.mjs`, looked up in this order: `--orchestrator-root <dir>`, `.agents/skills` in the Storybook root and in the workspace root, the user's `~/.agents`, `~/.claude` and `~/.codex` skill folders, then next to this skill; each location is tried as `agent-automation-orchestrate`, then as `agent-automation`) and the tool, checks the tool with `--version` and its help, and writes the runner file (mode 0600). `--runners claude,codex --codex-model <id>` adds Codex after Claude Code; `--claude <path>` and `--codex <path>` pick a binary; `--timeout-ms <n>` sets each runner's limit (default 300000). The runner file is read on every request, so running the script again needs no restart. When a tool updates itself to a new version, AI requests stop being ready until the script runs again.

**When Claude Code is not found** (`runner-missing` for Claude Code): check whether the only `claude` on the machine is the one bundled in the Claude Code extension for VS Code or Cursor, inside `~/.vscode/extensions` or `~/.cursor/extensions`. That binary is not on PATH, and its folder name carries the extension version, so every extension update moves it. Tell the person that AI requests cannot use it, and never pass `--claude` with a path inside an editor extensions folder: the runner file records the absolute path and the version, so the next extension update would leave AI requests not ready. Offer to install the standalone Claude Code command line tool (the native installer puts a `claude` link in `~/.local/bin`, which the script finds and which survives the tool's own updates; an npm global install on PATH works too), have them sign in with `claude auth login`, check the sign-in as in step 2 above, then run the script again, dry run first.

The binding key (the person adds it, or you add only this key after their agreement and show the result):

```json
"agent": { "enabled": true }
```

For 3D objects, add the `scene.write` that `derive_binding.mjs` proposed, as the person confirmed it, in the same change:

```json
"scene": { …, "write": { "blender": "/Applications/Blender.app/Contents/MacOS/Blender", "source": "blender/source/{object}.blend", "export": { "args": ["-b", "--factory-startup", "--disable-autoexec", "-P", "blender/export.py", "--", "{objects}"] }, "outputs": ["models/{object}.glb", "models/manifest.json", "previews/{object}.png"] } }
```

`export.timeoutMs` (900000) and `maxObjects` (12) are optional. Suggest `agent.workcopy.exclude` for large folders the export does not need (rendered films, built sites): every request copies the workspace.

Optional: `confirm` (`"native-dialog"`, the default on macOS; `"terminal-code"`, the default elsewhere; `"off"` only when the person asks for it and accepts that requests then run without approval: the inspector says so on every request), `allowedGlobs`, `workcopy.exclude`, `workcopy.maxFiles` (20000), `workcopy.maxBytes` (500 MB), `timeoutMs`. Restart Storybook after changing the binding.

Readiness: `--check` prints an "AI requests" line (from files only; never a reason for `incomplete`); the Storybook log says `[code-layer] AI runs ready (…)` or names what is missing; in the inspector, the header's AI button is disabled with the reason as its tooltip.

## 7. Swapping and resizing 3D objects (optional, since 1.8.0; resizing since 1.10.0)

Off unless the binding has `scene.swap`. Before adding it, tell the person in plain language and wait for their agreement:

- It lets Code Layer change the project's source code, not only its tokens or models. For a selected object, the inspector's "Swap for…" looks through the files the story imports (matched by `files`) for string literals equal to the object's name, leaving out types, keys, comments and lookups such as `c.part('star')`, and lists each place with its line.
- Swap (direct) replaces that one name, and its size number when there is one, the moment they press it: no approval outside the browser. It refuses when the file changed since it was located. The story updates through hot reload (a game story starts over, as with any code change) and the selection follows the new object; undo in the inspector puts every byte back.
- With AI requests ready (section 6), "Ask AI…" sends a swap request, approved outside the browser like any other. The agent may change up to 20 of the story's files matched by `files`, at most `maxLines` (default 30) lines in all, and may not create or delete files or add imports; the result must actually use the target name. It is shown in the inspector as a diff and nothing is written until they press Apply; Discard, Cancel or 30 minutes without an answer write nothing.
- The size field is prefilled with a suggestion that keeps the object's front area (the square root of width × height from the object list); it is only a starting point.
- Resize (direct, since 1.10.0): "Size" lists the same places. Where the code writes the size as one number (the next array element as in `['sheep', 0.95]`, `scale: 0.8` in an object literal, `scale={1.5}` on a JSX element), it rewrites only that number (0.01 to 100, rounded to three decimals) the moment they press it, with the same refusals and the same undo; the selection stays on the object. A place without one size number (none written, or a vector) cannot be resized there; there is no AI request for a size.

Then add the `scene.swap` that `derive_binding.mjs` proposed, as the person confirmed it, and restart Storybook:

```json
"scene": { …, "swap": { "files": ["src/**/*.{ts,tsx,mjs}"], "preview": "previews/{object}.png", "size": { "key": "size", "width": 0, "height": 2 } } }
```

`preview` (png, jpg or webp, one `{object}`) and `size` are optional; `maxLines` (1–200) too. `files` lists 1 to 20 patterns inside the workspace root; only the story's own modules that match are searched or written. Since 1.11.0 a binding with `tokens` may have `scene.swap` too: its swaps and resizes join the token applies in one undo history.

## 8. Switching component variants (optional, since 1.17.0)

Off unless the binding has `components.variants`. Before adding it, tell the person in plain language and wait for their agreement:

- It lets Code Layer change the project's component and story code, not only its tokens and stylesheets. Selecting an element adds a "Variants" section for the nearest component under `components.roots`: a list for a property that is a choice between strings, a switch for a boolean (and the native `disabled`). Text, numbers, icons and functions are not offered.
- A choice shows on the canvas at once and writes nothing. Before Apply, the section shows the file, the line, the text before and after, and how many components on the canvas come from the same place: they change together, and so does every other page that renders that code.
- Apply writes that one value, with no approval outside the browser. A component a story renders from its arguments is changed in the `args` of that one story; the `meta` arguments, which other stories share, are never written. It refuses when the file changed since it was read. Undo puts every byte back and shares the undo history of the token applies.
- A value the code decides (`disabled={quantity <= 1}`), one that can come from a spread, and one outside `files` are shown with the reason and cannot be changed. An argument changed in Storybook's Controls must be reset there first.

Then add the setting that `derive_binding.mjs` proposed, as the person confirmed it, and restart Storybook:

```json
"components": { …, "variants": { "files": ["src/**/*.{ts,tsx}"] } }
```

`files` lists 1 to 20 patterns inside the project; only matching files are written.

## Output and result codes

Add `--json` for one object: `ok`, `result`, `actions[]` (`action`, `path`), `issues[]` (`severity`, `code`, `message`), `written[]`, `restartRequired`; `--check` adds `agent` (`enabled`, `ready`, `runners`, `confirm`, `problems[]`). The text output carries the same information. The exit status is 0 only when `ok` is true; 2 is a usage error.

| `result` | Meaning |
| --- | --- |
| `installed`, `updated`, `uninstalled` | done; restart Storybook when `restartRequired` |
| `current` | nothing to do |
| `planned` | dry run; nothing written |
| `complete` / `incomplete` | `--check` |
| `refused` | a prerequisite or a conflict; nothing written |
| `failed` | a write failed; every file was put back |

Frequent issue codes: `binding-missing`, `binding-invalid`, `binding-path-missing`, `state-dir-inside-project`, `not-vite-builder`, `csf-factories`, `update-required` (use `--update`), `locally-modified-managed-file`, `managed-target-collision`, `newer-installation`, `write-lock-held`, `journal-needs-recovery`, `receipt-missing`, `manifest-stale`, `install-dir-symlink`, `tsconfig-manual`, `unmanaged-file`, `storybook-version-unverified` (a Storybook major other than 10 and 11, or no `node_modules/storybook`: say that Code Layer was not verified there; it is only a warning).

## Verify after installing or updating

1. `--check` reports `complete`.
2. Start Storybook; its log shows `[code-layer] ready at /__code-layer`. A line saying writes are disabled names the reason (for example a check script that does not exist): fix the binding. A binding with `tokens` and 3D writes (since 1.11.0) names them at the end, only those it has: `[code-layer] ready at /__code-layer (writes enabled; 3D: AI requests, object swaps)`; check a component (step 4) and a placed object (step 3) in the same Storybook.
3. With a scene-only binding the line is `[code-layer] ready at /__code-layer (3D inspection; read-only: the binding has no token system)`. Open a story that renders a 3D scene, turn on "Code Layer", click an object: the outline fits it, its label gives the size, the inspector lists type, size, meshes, placement and each material with its palette token (a second "Shown" row when the story tints the color). A double-click goes into a part, Cmd/Ctrl-click selects the mesh itself, Shift+Enter climbs to the canvas element, Enter goes back in. With `scene.write` the line reads `(3D inspection; 3D edits through AI requests; no CSS writes: the binding has no token system)`, and once AI requests are ready the header's AI button is enabled for a selected object or part and disabled for other elements. With `scene.swap` it adds `object swaps`; select a placed object: its panel ends with "Size", which preselects the place in the story's code and prefills its size number, and "Swap for…", which lists the other objects with pictures and sizes and, after one is chosen, the places in the story's code. Do not press Resize or Swap as a test unless the person asks; if they do, undo it from the report.
4. Open a component story, turn on "Code Layer" in the toolbar: the expanded inspector's last line reads `Code Layer <version>`, the `version` in `INSTALL_RECEIPT.json` (Storybook usually reloads the page after the restart; a page that was not reloaded keeps the version it loaded with and asks to reload). Click the component: the inspector over the canvas lists its properties, each as an icon, a value and a token; clicking a value opens the token picker beside it. On a flex container the Layout section also lists direction, alignment, distribution and wrapping; clicking one opens its options.
   With `components.variants`, a component that has choices also shows a "Variants" section; choosing one and pressing Cancel writes nothing.
5. Do not apply a change to the user's files as a test unless they ask; if they do, undo it from the report and confirm the files are back.
6. With AI requests enabled: the log says `AI runs ready` and the inspector header's AI button is enabled once an element is selected, and, in a binding with `tokens` and `scene.write` or `scene.swap` (since 1.11.0), once a listed 3D object is selected too. Do not send a request as a test: it uses the person's account (their plan's usage limits, or money with an API sign-in) and needs them at the machine to approve it.

`README.md` (Traditional Chinese) explains the inspector for the people who use it. The interactive guide for users is `docs/code-layer-guide.html` at the root of the skills repository (a working simulator, user journeys, every control explained, FAQ, changelog); when a feature or an interface text of the tool changes, update that same file in the same change instead of writing a new document.

## Report back

State, without embellishment: the result code of each command you ran; which files were written (from `written`); every warning and what it means for the person; what they still have to decide or do (restart Storybook, a manual tsconfig entry, a conflict, a check to add); and that nothing was committed.

## Rules

- One Storybook instance per project while Code Layer is in use: two share a cache and fight over the write lock.
- Do not open a tunnel (ngrok, port forwarding) to a Storybook that has Code Layer on: its write endpoint trusts the local machine.
- A system tier is closed unless the binding opens it. Do not open it to make a single edit possible; explain the scope (every component using the role) and let the person decide.
- When the installer and this document disagree, the installer's output is the fact. Report the difference.

## Companion skill

`design-system-extractor` (support): the binding may point its checks at that skill's `scripts/audit_tokens.mjs` and its post-apply commands at `generate_docs_html.mjs` / `generate_review_html.mjs`. Without it the check list may be empty; token changes are then written without an audit, and the person should know.

`agent-automation` (support, AI requests only): each request runs through its `scripts/run-task.mjs`, unmodified, with a contract written inside the copy of the workspace; the real project never gets an `.agent-automation` folder. Without it AI requests stay off and everything else works.
