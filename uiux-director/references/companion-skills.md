# Companion Skills: Checking And Adding Them

`uiux-director` hands part of its work to three skills kept in the same repository (harrychuang/cursor-skills): `anti-ai-style`, `design-system-governance`, and `storybook-product-prototype`. A copy of `uiux-director` that was added to a skills folder on its own does not bring them, and then the skill quietly works with its fallbacks while the PM never learns that something is missing.

This reference says how to notice that and put it right without the PM doing anything. Nothing here blocks or delays a request: every companion has a fallback (SKILL.md › Companion Skills).

## When To Check

Once per session, the first time a mode runs. A request routed to another skill looks only for that skill and what it needs ([skill-routing.md](skill-routing.md) › Installing On Demand). Do not check for the first-touch question, for 「在這個專案啟用 uiux-director」, or for a request with nothing users see ([proactive-use.md](proactive-use.md)). After the check, do not repeat it or its sentence in that session; the statement that baseline rules were used (SKILL.md › Companion Skills) is still made in each output that used them. The check runs in every mode, `review` and `designer-check` included: what those two must not change is the project's UI source, and adding a companion writes only to the user's skills folder.

## Is A Companion Present

A companion is present when either of these holds:

- it is among the skills this session can use;
- its folder holds a `SKILL.md` and sits beside this skill's folder: `<skills folder>/<name>/SKILL.md`, where `<skills folder>` is the folder that holds `uiux-director/`.

When this `SKILL.md` is read straight from a checkout of the repository, the three folders sit beside it, so all three are present.

When all three are present, say nothing about the check. One that the `project skills` line of the status check replaces or disables is not missing.

## Adding What Is Missing

1. **Run the script once, with every missing name in the one command:**

   ```sh
   node <this skill's folder>/scripts/add-skill.mjs <name> [<name> ...]
   ```

   It downloads those folders, and the ones they need, from harrychuang/cursor-skills on GitHub and puts them in a user skills folder. It accepts only names that skill-routing.md lists and leaves an installed skill as it is.

   | This copy of `uiux-director` sits in | A new skill goes to |
   | --- | --- |
   | `~/.claude/skills`, `~/.cursor/skills`, `~/.agents/skills`, or `~/.codex/skills` | The same folder |
   | The same folders inside a project | That host's user folder: a folder added inside the project would become part of what the team commits |
   | Anywhere else (a plugin folder, a custom path) | The script stops and lists the four user folders: run it again with `--to <the one this host reads>`. When you cannot tell which, go to When It Cannot Be Added |

   Do not ask the PM first. A host that asks to approve the command gives them the place to say no. Add a skill in no other way: no other source, no search of the disk, no folder copied out of the project that is open. Do not name a companion that `product-design/SKILLS.md` replaces or disables.

2. **Read what it printed.** `added` and `present` give the `SKILL.md` to read. For `failed`, for a command that was declined or did not run, and for a host without Node, go to When It Cannot Be Added.

3. **Say it in one sentence**: which skills were added and from where. The reply still opens with the sentence that names the mode and gives the result; this sentence comes second, because something was added to the PM's computer and they should not have to look for that.

   > 已補上 `design-system-governance`（來源：GitHub 的 harrychuang/cursor-skills）。

4. **Use them in this session.** A skill added during a session is often not in the session's skill list yet, and nobody has to restart anything: read the `SKILL.md` the script named and follow it, for the ones this request uses: `anti-ai-style` in `build`, `review`, and `fix`; `design-system-governance` when the `Skill:` line of the request's reading list says so ([reading-list.md](reading-list.md)); `storybook-product-prototype` only when a Storybook prototype or its handoff documents are asked for, or a screen of an existing prototype changes ([storybook-prototype.md](storybook-prototype.md)). Later requests in the same session do the same when they need one this request did not.

## When It Cannot Be Added

This covers: no network, no git, or no Node, a host that cannot run commands, a command that failed or was declined, and a companion still missing after the command. Do not try again in the same session unless the person asks.

For a companion, say once, in one sentence, which skills are missing, and how to add them from the repository. Name every missing one, whether or not this request needs it. Put the sentence after the requested result, at the end of the reply: the PM asked for something else, and that comes first. Then go on with the fallbacks in SKILL.md › Companion Skills. Ask the PM nothing. A routed skill has no fallback: skill-routing.md › Using A Routed Skill says what to do instead.

> 這台電腦還沒裝 `anti-ai-style`、`design-system-governance`，這次先用內建的精簡規則。要補上的話，執行這行（不會動到已經裝好的 skill）：`git clone --depth 1 https://github.com/harrychuang/cursor-skills.git && cp -R cursor-skills/anti-ai-style cursor-skills/design-system-governance ~/.claude/skills/`

When the script ran, give the command it printed after `command for the person:` and the reason it gave. Otherwise write one like the example, ending with the user skills folder from the table above.

This sentence also covers what SKILL.md asks for when `anti-ai-style` is unavailable: it says the baseline rules were used.
