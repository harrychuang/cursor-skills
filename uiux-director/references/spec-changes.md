# Spec Changes

Some projects run every feature through a change proposal: Spectra or OpenSpec, with a proposal, a design, specs, and tasks that are verified and archived. This reference connects that workflow to `product-design/`, so a proposal states what a feature does to navigation, and a finished change leaves the experience map up to date. It is optional. A project without a spec folder never hears about it, and nothing here needs Spectra, OpenSpec, or a `/spectra-*` skill to be installed.

## Does The Project Use Spec Changes

1. Find the spec folder: the `spec_dir` value in `.spectra.yaml` at the target root when that line is set (a commented-out line does not count), otherwise `openspec/`.
2. The project uses spec changes only when `<spec folder>/config.yaml` exists.
3. The rest of this reference also needs `product-design/` documents, because the rules question, the hand-off, and the closing check record their results there. In a project without them (its block reads `started`, `deferred`, or `off`; [proactive-use.md](proactive-use.md) › Without A Direction), skip this reference.

| `.spectra.yaml` | Files present | Spec folder |
| --- | --- | --- |
| `spec_dir: docs/spectra` | `docs/spectra/config.yaml` | `docs/spectra` |
| absent | `openspec/config.yaml` | `openspec` |
| absent | neither | none: skip this reference |
| `spec_dir: docs/spectra` | `openspec/config.yaml` only | none: skip this reference |

When there is none, behave exactly as before and do not mention spec changes, Spectra, or OpenSpec.

## One Home For Each Fact

| Lives in `product-design/` | Lives in the spec folder |
| --- | --- |
| Who the users are, the design direction, the navigation and step counts, design decisions and their reasons | What each feature does, why a change is made, how it is built, its tasks |

The two point at each other and never copy each other: a `DECISION_LOG.md` entry and a Feature Registry note carry the change name; a change's proposal and design name the `product-design/` file and heading they rely on. The spec folder is also listed in `PRODUCT_BRIEF.md` › Related Documents.

| Goes through a change proposal | Does not |
| --- | --- |
| Adding, removing, or moving a feature; changing the navigation model | `build` restyling, copy, spacing, state screens; UI-only `fix` items; the documents `discover`, `review`, and `designer-check` write |

When the project's own instruction file sets a stricter or looser rule, the team's rule wins.

## Adding The Rules

A spec tool reads `rules:` in `<spec folder>/config.yaml` every time it creates a proposal, a design, or a task list. That is the one place where "state the experience impact" is seen without anyone remembering to ask. The rules are in [assets/spec-rules.snippet.yaml](../assets/spec-rules.snippet.yaml).

**Ask first, once.** When the project uses spec changes and `DECISION_LOG.md` has no `Spec rules:` line, ask at whichever comes first: the Pointer step of `discover`, or the first `feature-change`, where it comes after the impact check, in the same reply as the hand-off question below and last in that reply. It is never the first thing the PM reads after asking for a feature, and it is not asked in other modes:

> 這個專案用變更提案管理功能。要不要讓之後的提案自動帶上「體驗影響」（功能放哪、要點幾下、有沒有超過上限），並在做完時更新體驗地圖？我會在 `<spec folder>/config.yaml` 加三組規則，原本的規則不動。這會影響之後每一個提案，通常由管規格流程的人決定。

| Answer | Do | Record in `DECISION_LOG.md` |
| --- | --- | --- |
| Yes | Merge, then verify (below) | `Spec rules: added <YYYY-MM-DD> (<path to config.yaml>)` and an entry |
| No | Leave the file alone | `Spec rules: declined <YYYY-MM-DD>` and an entry; never ask again |
| "I need to ask someone" | Leave the file alone | No line; an Open Question owned by the PM. Do not ask again in this session |

The `Spec rules:` line sits after `Designer:`, separated by a blank line. Write nothing to `config.yaml` before a yes.

**Merge.** Keep the file's exact content in hand before changing it.

1. For each of `proposal`, `design`, and `tasks` under `rules:`
   - the list already has the comment lines `# uiux-director:START` and `# uiux-director:END`: replace those two lines and everything between them with the snippet's group for that list;
   - the list exists without them: append the snippet's group (both comment lines and the entries between) after the list's last entry, at the list's indentation;
   - `rules:` exists without that key: add the key with the snippet's group.
2. When the file has no active `rules:` key (it is absent, or only the commented-out example is there), append the snippet's whole `rules:` block after one blank line. Leave the commented example alone.
3. Change no other line, including the team's own entries, quoted or not. Write every entry you add as a double-quoted string and match the file's indentation.

**Verify, always.** A `config.yaml` with one wrong indent, or one unquoted entry containing `: `, makes the tool drop every rule, the team's included, with no error and a passing `validate` (measured with Spectra 3.0.0).

- With an existing change (`spectra list --json`): run `spectra instructions proposal --change <name> --json`, and the same for `design` and `tasks`. Each `rules` array must hold the team's earlier entries first, then the added ones.
- With no change to test against: load the file with any YAML parser the host has, for example `ruby -ryaml -e 'puts YAML.load_file(ARGV[0])["rules"].to_yaml' <path>`, and check the same.
- When an entry is missing or the file does not load: restore the content kept before the merge, say what failed, and do not record `added`.
- When neither check is possible: say that the file was not verified.
- With a spec tool other than Spectra, confirm once that its instructions show the rules before recording `added`; when that cannot be confirmed, say so.

Running the merge again leaves exactly one marker pair per list.

## Hand-Off From Feature Change

In `feature-change`, after the impact check and after the PM has chosen an option when a limit was crossed ([feature-change.md](feature-change.md)), a project that uses spec changes gets one question:

> 這個專案的功能是走變更提案的。這次要我整理成提案（建議），還是現在直接做？

Skip the question when the PM already answered it in this session, or when the project's instruction file says in words that features, or all changes, must go through a proposal; a block that only describes the Spectra or OpenSpec workflow does not say that. A small edit never gets it. When a limit was crossed, the question comes in the reply after the PM's choice of option, never in the same one. A change to the navigation model that `build` makes as a direction change (SKILL.md › Modes) gets the same question. When the PM chooses a proposal and gave no reason for the feature, ask for one sentence then; never invent the Why. When the `Spec rules:` line is still missing, ask about the rules in the same reply as this question (Adding The Rules): a proposal written after the rules are in place states its impact without being told.

For "do it now", continue as `feature-change` always has. For a change proposal:

1. **Write the brief.** It is the requirement text for the proposal step:

   | Field | Content |
   | --- | --- |
   | What changes | One sentence |
   | Why | In the PM's words |
   | Done when | What a user can see or do |
   | Change name | The kebab-case name the proposal must use, such as `add-community-feed`; the plan is recorded under it |
   | Tier | `core`, `secondary`, or `occasional` |
   | Entry location | Which screen and region |
   | Steps | Each affected core task: counted path and steps before → after, against its threshold |
   | Navigation | Top-level items before → after, against the limit |
   | Chosen option | The option the PM picked, when a limit was crossed |
   | Direction entries to link | File and heading, such as `DESIGN_DIRECTION.md` › Signature Elements |
   | Closing tasks | The three under Closing A Change |

2. **Record the plan** before handing over, so it is not lost when another step takes the turn. Add the feature to the Feature Registry with Status `planned` and the note `change: <change name>`, using the name in the brief. For a removal or a move, keep the row's status and write the planned change under Last change. Append a `DECISION_LOG.md` entry with the PM's reason and the change name.
3. **Pass it on.** Give the brief to the project's proposal step (`/spectra-propose` in a Spectra project), which uses that change name. When the host has no such step, give the brief to the PM and say the proposal needs that name; when the proposal ends up with another name, update the registry note and the log.
4. **Change no UI source file in this request.** The screens are made when the change is applied, under the `build` rules.

## Closing A Change

The implementation, verification, and archive steps do not see the `config.yaml` rules. What carries the closing work there is the task list: the `tasks` rule makes every change with an experience impact end with three tasks, so applying the change does them and verifying it checks them. Do the same three when the PM asks for a design check before verifying or archiving (「封存前幫我檢查設計」); that request runs in `feature-change`, is not a `review`, and writes no review report:

1. **Look and recount.** Recount each affected core task from the entry screen in the built product ([experience-review.md](experience-review.md) › Step Counting). Render the changed screens and run the craft checklist once ([visual-craft.md](visual-craft.md) › Look At The Result). When a recount differs from the number the proposal stated, report both. Never adjust a number to match the proposal.
2. **Update `EXPERIENCE_MAP.md`** with what was measured: the Feature Registry (`planned` becomes `active` or `removed`; Last change gets the date and the change name), Screens And States, and the Current steps and Result of each affected core task, the Result marked by the threshold.
3. **Log it.** Append a `DECISION_LOG.md` entry that names the change and notes any difference found in step 1.

Say which checks were not run, and why.
