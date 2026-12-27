# Companion Skills: Checking And Adding Them

`uiux-director` hands part of its work to three skills kept in the same repository (harrychuang/cursor-skills): `anti-ai-style`, `design-system-governance`, and `storybook-product-prototype`. A copy of `uiux-director` that was added to a skills folder on its own does not bring them, and then the skill quietly works with its fallbacks while the PM never learns that something is missing.

This reference says how to notice that and put it right without the PM doing anything. Nothing here blocks or delays a request: every companion has a fallback (SKILL.md › Companion Skills).

## When To Check

Once per session, the first time a mode runs or a request is routed to another skill (skill-routing.md › Using A Routed Skill). Do not check for the first-touch question, for 「在這個專案啟用 uiux-director」, or for a request with nothing users see ([proactive-use.md](proactive-use.md)). After the check, do not repeat it or its sentence in that session; the statement that baseline rules were used (SKILL.md › Companion Skills) is still made in each output that used them. The check runs in every mode, `review` and `designer-check` included: what those two must not change is the project's UI source, and adding a companion writes only to the user's skills folder.

## Is A Companion Present

A companion is present when either of these holds:

- it is among the skills this session can use;
- its folder holds a `SKILL.md` and sits beside this skill's folder: `<skills folder>/<name>/SKILL.md`, where `<skills folder>` is the folder that holds `uiux-director/`.

When this `SKILL.md` is read straight from a checkout of the repository, the three folders sit beside it, so all three are present.

When all three are present, say nothing about the check. One that the `project skills` line of the status check replaces or disables is not missing.

## Adding What Is Missing

1. **Where this copy lives.** Read the scope from the skills folder.

   | Skills folder | Scope |
   | --- | --- |
   | `~/.claude/skills`, `~/.cursor/skills`, or `~/.agents/skills` | user |
   | `.claude/skills`, `.cursor/skills`, or `.agents/skills` inside a project | project: copy nothing; go to When It Cannot Be Added |
   | Anywhere else (a plugin folder, a custom path) | unknown: copy nothing; go to When It Cannot Be Added |

   A copy inside a project is not added to automatically: new skill folders there change what the team commits, and that is the team's decision. When the host does not say where this skill was loaded from, look for `uiux-director/SKILL.md` in the host's own user skills folder from the table; when it is not there, go to When It Cannot Be Added.

2. **Find a checkout of the repository.** Only one place counts: the current workspace, when it holds `uiux-director/SKILL.md` and, for each missing skill, `<folder>/SKILL.md`. The folder has the skill's name, except where skill-routing.md gives another folder. Do not search the disk and do not download anything. With no checkout, go to When It Cannot Be Added.

3. **Copy what is missing.** One command per missing skill, and only when `<skills folder>/<name>` does not exist yet:

   ```sh
   cp -R <checkout>/<folder> <skills folder>/<name>
   ```

   The same step adds one skill a request needs ([skill-routing.md](skill-routing.md) › Installing On Demand). The two uses differ only in when they run: the companions are checked once per session, all three together; a routed skill is looked for when a request needs it, one at a time.

   Never overwrite, remove, or replace an installed skill, this skill's own included. When the host asks the user to approve the command and the user declines, or the command fails, go to When It Cannot Be Added. So does a companion that is still not present after the command, such as a folder left without a `SKILL.md`.

4. **Say it in one sentence**: which skills were added and from where. The reply still opens with the sentence that names the mode and gives the result; this sentence comes second, because something was added to the PM's computer and they should not have to look for that.

   > 已補上 `design-system-governance`（來源：`<checkout>`）。

   Do not copy a companion that `product-design/SKILLS.md` replaces or disables.

5. **Use them in this session.** A skill added during a session is often not in the session's skill list yet. Read `<skills folder>/<name>/SKILL.md` directly and follow it, for the ones this request uses: `anti-ai-style` in `build`, `review`, and `fix`; `design-system-governance` when the `Skill:` line of the request's reading list says so ([reading-list.md](reading-list.md)); `storybook-product-prototype` only when a Storybook prototype or its handoff documents are asked for, or a screen of an existing prototype changes ([storybook-prototype.md](storybook-prototype.md)). Later requests in the same session do the same when they need one this request did not.

## When It Cannot Be Added

This covers: no checkout in the workspace, a copy inside a project or in an unknown place, a host that cannot run commands, a command that failed or was declined, and a companion still missing after the command.

Say once, in one sentence, which skills are missing, and how to add them from the repository. Name every missing one, whether or not this request needs it. Put the sentence after the requested result, at the end of the reply: the PM asked for something else, and that comes first. Then go on with the fallbacks in SKILL.md › Companion Skills. Ask the PM nothing.

> 這台電腦還沒裝 `anti-ai-style`、`design-system-governance`，這次先用內建的精簡規則。要補上的話，從 harrychuang/cursor-skills 取得後複製到 skills 資料夾（不會動到已經裝好的 skill）：`git clone https://github.com/harrychuang/cursor-skills.git && cp -R cursor-skills/anti-ai-style cursor-skills/design-system-governance ~/.claude/skills/`

Use the skills folder this copy lives in as the last path. For a copy inside a project, that is the project's skills folder, for example `<project>/.claude/skills/`. When the command failed, add the first line of its error.

This sentence also covers what SKILL.md asks for when `anti-ai-style` is unavailable: it says the baseline rules were used.
