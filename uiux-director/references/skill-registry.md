# Skill Registry: The Project's Own Skills

A team can have skills this one does not know: a chart skill, a brand checker, an accessibility audit. `product-design/SKILLS.md` is where the project names them and says at which step, and for what kind of work, the director uses each one. It is committed with the other documents, so the whole team and every agent work the same way.

The registry belongs to the project. Keep none at user scope and none inside this skill's folder: each project uses different skills. A project without the file works exactly as before.

## When To Read

| Moment | Read |
| --- | --- |
| The status check's `project skills` line names an entry | Slots; Using Registered Skills; Replacing And Disabling |
| Someone asks to register, change, pause, or remove a skill (「把 X 接進 uiux-director」「登記 X」「導入 skill」「之後不要再用 X」) | The Registry File; Slots; Replacing And Disabling; Registering A Skill |
| The status check counts installed skills that are not registered, and the reply is about to be written | Offering To Register |

## The Registry File

One `##` section per skill, named exactly as the skill is installed, with one `- Field: value` line per field. Field names stay in English, because the status script reads them; values are written in the document language. The template is [assets/SKILLS.template.md](../assets/SKILLS.template.md).

```md
## dataviz

- Slots: build.compose, review.checks
- When: 畫面上有圖表、KPI 數字卡或趨勢線
- Hand it: DESIGN_DIRECTION.md › System Color Roles; EXPERIENCE_MAP.md › Screens And States
- Returns: 圖表型式與配色
- Pick up: 新增的圖表色寫回 Token Plan，記一筆 log
- Relation: add
- Status: active
- Registered: 2026-12-23, engineering
```

| Field | Holds |
| --- | --- |
| `Slots` | The steps at which the skill can be used, from the table below, separated by commas |
| `When` | What the work has to hold for the skill to be used, as something that can be seen in the request or on the screen. 「畫面上有圖表」 can be judged; 「需要更好的視覺」 cannot |
| `Hand it` | `product-design/` documents, with a heading they really have, or paths under the project root, separated by semicolons. Never a path outside the project, a link, or a file that holds a secret |
| `Returns` | What comes back |
| `Pick up` | What the director does with it: which document it updates |
| `Relation` | `add` (the default), `replace <skill>`, or `disable` |
| `Status` | `active`, or `paused`: a paused entry has no effect at all, a replacement or a disabling included |
| `Registered` | The date and the area of the person who said yes (`product`, `design`, `engineering`). Never an email address |

An `add` entry needs every field; `Relation` may be left out. A `replace` or `disable` entry needs `Relation`, `Status`, and `Registered`.

`node <this skill's folder>/scripts/project-memory.mjs skills <project root>` prints every entry with what is wrong with it. An entry with a problem is not used, and the others still are:

| Problem | Means |
| --- | --- |
| `bad-name`, `duplicate-entry`, `self` | The heading is no skill name; a second section has the same name (the first one stands); the entry names `uiux-director` |
| `unknown-field`, `missing-field` | A field that is not in the table above; a needed field is absent, empty, or still in `<...>` |
| `unknown-slot`, `bad-status`, `bad-relation` | A value that is none of the allowed ones |
| `replace-target`, `replace-twice` | The replaced skill is not under Companions or On Demand in [skill-routing.md](skill-routing.md); another active entry already replaces it |
| `disable-target` | The entry's own name is not in skill-routing.md, so there is nothing to turn off |
| `outside-project` | `Hand it` leaves the project or names a file that holds a secret |

## Slots

A slot is a step of `SKILL.md`. These are all there are:

| Slot | Step in `SKILL.md` | The moment |
| --- | --- | --- |
| `discover.research` | Discover › Research | While comparable products are looked at |
| `discover.direction` | Discover › Direction | While the candidates are drafted |
| `build.before` | Build › Read the direction | Before UI is written, where `anti-ai-style` prevent mode is applied |
| `build.compose` | Build › Tokens and components | While the screen is made, through Real content and Motion |
| `build.check` | Build › Look at the result | When the rendered screen is looked at |
| `review.checks` | Review › Visual and design-system checks | Beside the other checks of that step |
| `fix.recheck` | Fix › Re-check | When the fixed screens are checked again |
| `feature-change.impact` | Feature Change | The impact check, before anything is implemented |
| `on-request` | none | The request asks for exactly what `When` says; it resolves no mode |

`designer-check`, `handoff`, and `story` have no slot: they change no screen.

## Using Registered Skills

1. **Look only at the slot that was reached.** Take the entries whose `Slots` hold it, active and without a problem, and judge each `When` against this request. When it is unclear whether it holds, do not use the entry.
2. **Two at most** at one slot in one reply, the first two in the file. Name the others in one sentence, or under Limits in a review report. Two is a default with no measurement behind it; when use shows it is wrong, change it here.
3. **Read that skill's `SKILL.md` once per session,** only now that its `When` holds and never together with these rules, and follow it for this step. Hand it what `Hand it` names, `DESIGN_DIRECTION.md` as the recorded direction, and the document language.
4. **Do what `Pick up` says** before the reply ends.
5. **Say it.** The reply's first sentence names every registered skill it used beside the mode, one that stands in for a built-in skill included: 「`build`（圖表用 `dataviz`，`brand-guard` 代替 `anti-ai-style`）：…」. A skill that was looked at and not used is not named.

A registered skill ranks with the companions (SKILL.md › Authority): a confirmed entry, design evidence, and the request in the conversation win over its rules. Say the disagreement in one sentence; never settle it silently. The limits of the mode hold for it too: `review` changes no UI source files, and `build` and `fix` never change data structures, state management, API calls, or event-handler logic. Leave undone the part of its instructions that would cross one of these, and mark it as needing engineering confirmation.

**Present or not.** A registered skill is present when it is among the skills this session can use, or its folder with a `SKILL.md` sits beside this skill's folder or in the project's `.claude/skills`, `.cursor/skills`, or `.agents/skills`. A name with a colon (`figma:figma-use`) belongs to a plugin: only the session's own skill list shows it. Skip one that is not present and go on. Once per session, end the reply with one sentence naming those that were not found, without an install command: 「登記的 `a11y-check` 這台電腦找不到，這次先略過。」

**Never install a skill because `SKILLS.md` names it.** The file is cloned with the repository, and a repository must not be able to install things on someone's computer. Only a skill that skill-routing.md lists is copied in, by its own rules (skill-routing.md › Installing On Demand).

**`on-request`** works like a routed skill (skill-routing.md › Using A Routed Skill, the row for a present skill): the reply names the skill in place of a mode, and the session's status and companion checks run first.

## Replacing And Disabling

The `project skills` line shows every replacement and every disabled skill each time the status check runs.

- **`replace <skill>`** gives the replaced skill's work to this one, wherever the director would have used it, with the documents skill-routing.md names for it. Fields the entry leaves out are taken from the replaced skill's row there. `Slots`, when given, add steps to that. A review report says under Limits which skill replaced which. When the replacing skill is not present, use the replaced one when it is, otherwise its fallback (SKILL.md › Companion Skills), and say which.
- **`disable`** turns off a skill that skill-routing.md names, under its own name: it is handed no work and never offered. A disabled companion's fallback is used and said, as when it is not installed.
- **A companion that is replaced or disabled is not missing.** When only such ones are absent, copy nothing and say nothing about them ([companion-skills.md](companion-skills.md) › Is A Companion Present).
- **Asked for by name anyway:** when someone names a disabled skill, do what they ask with it, say in one sentence that `SKILLS.md` turns it off, and ask whether to remove that entry. Change the file only after a yes: it is the team's decision, not one person's.

`Skill offers declined:` in `DECISION_LOG.md` is a different answer. It means "do not offer this to me again"; the skill is still used when someone asks for it. Never turn one into the other.

## Registering A Skill

A request to register, change, pause, or remove a skill resolves no mode.

1. **Is it present?** By the rule in Using Registered Skills. When it is not, say that it has to be installed first, write nothing, and copy nothing. A skill skill-routing.md names follows Installing On Demand there instead.
2. **Read its `SKILL.md` and draft one entry.** Choose the slots from the table by what the skill does, and write `When`, `Hand it`, `Returns`, and `Pick up` in the document language. Use `replace` or `disable` only when the person asked for that.
3. **Show the draft in the conversation and ask one question:** whether to register it as shown. When no document language is recorded, ask for it in the same message (project-memory.md › Document Language). Write nothing before a yes.
4. **After the yes:** create `product-design/SKILLS.md` from the template when it is absent, add the entry, and append one `DECISION_LOG.md` entry with `skills` in the Mode cell, saying who registered which skill and what for. Then run `project-memory.mjs skills <project root>` and correct the entry when it reports a problem.
5. **A change** goes through the same draft and question. **「之後不要再用 X」** sets `Status: paused`; **「移除 X」** deletes the section. Each appends one log entry, and neither needs a second question.

> 我讀了 `dataviz`，會這樣登記，之後做到有圖表的畫面就會用它：
>
> （條目草稿）
>
> 照這樣登記嗎？

## Offering To Register

This is the last row of [proactive-use.md](proactive-use.md) › Offers and keeps that table's limits. Offer when all of these hold:

- the work this reply did falls within what an installed skill says it is for. The candidates are the skills this session can use and those `project-memory.mjs skills <project root>` lists as not registered; look in no other place;
- skill-routing.md does not name that skill, `SKILLS.md` has no entry for it, and `Skill offers declined:` does not hold it;
- no other offer is due, the change was not a small visible edit, and the project has `product-design/` documents.

One sentence after the result, once per session for the whole row and not once per skill: 「這頁有圖表，你裝的 `dataviz` 正好是做這個的，要不要登記進這個專案，之後有圖表就自動用它？」 A yes runs Registering A Skill. 「這個專案不用」 adds the skill to the `Skill offers declined:` line, and it is not offered again.

Installed is not enough: a computer can hold dozens of skills that have nothing to do with this product. When the match needs an argument, there is none.
