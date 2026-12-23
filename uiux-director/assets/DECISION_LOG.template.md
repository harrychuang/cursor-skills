# Decision Log

Document Language: <language-tag> (<human-readable name>)

Designer: <name or role | none>

<!--
Written by uiux-director into the target project's product-design/ folder.
- The Document Language line above is read before any other document is written. A missing or unrecognizable line means first use: ask the user once, with 繁體中文 as the first, recommended option, then write for example "Document Language: zh-Hant (繁體中文)" or "Document Language: en (English)".
- The Designer line names the team's designer by name or role, or holds "none" when the team has no designer. Leave the line out until the question has been asked (SKILL.md › The Designer); a missing line means "not asked yet". With "none", the PM's confirmations are final. With a designer, entries the designer decided or reviewed are written `confirmed (designer)` in their documents; each change to such an entry gets an entry here with the reason and a row under Open Questions owned by the designer.
- The Team section lists who works on the product: Who (the name the person gives; when the git user name differs, add it in parentheses, and never an email address), Role in their own word, Decides (`product`, `design`, `engineering`: one or more, or — for none), Since, and Until once they leave. A row is added only from what a person says about themselves or what a decider says about someone joining; a person who leaves keeps their row with Until filled in (uiux-director/references/roles.md › The Team Section). A person confirms only inside the areas they decide; a technical constraint from a person who decides `engineering` is written `confirmed (engineering)` in the entry it limits.
- A Spec rules line exists only in a project that manages features through change proposals (a spec folder such as openspec/), and only after the question was asked (uiux-director/references/spec-changes.md › Adding The Rules). It sits after the Designer line, separated by a blank line: "Spec rules: added <YYYY-MM-DD> (<path to config.yaml>)" or "Spec rules: declined <YYYY-MM-DD>". A missing line means "not asked yet"; after either value the question is not asked again.
- An Instruction block line exists only after the PM said no to the block in AGENTS.md and CLAUDE.md or had it removed (uiux-director/references/proactive-use.md › Writing The Block). It sits after the lines above, separated by a blank line: "Instruction block: declined <YYYY-MM-DD>". A missing line means the block is written without asking; with the line present, no session writes the block or creates an instruction file, and enabling the skill for the project removes it.
- A Screen history line exists only after the person declined keeping screenshots of changed screens (uiux-director/references/screen-history.md › Declining): "Screen history: declined <YYYY-MM-DD>", after the lines above and separated by a blank line. While it is there no screenshot is kept and nobody is asked again; removing it starts the history again.
- A Skill offers declined line exists only after the person said not to offer a skill again for this project, one of the route (uiux-director/references/skill-routing.md › Offering The Next Station) or an installed one that is not registered (uiux-director/references/skill-registry.md › Offering To Register): "Skill offers declined: <skill> <YYYY-MM-DD>, <skill> <YYYY-MM-DD>", after the lines above and separated by a blank line. A skill on it is never offered; asking for it by name removes it. It does not turn the skill off; an entry in SKILLS.md does that.
- A Redesign line exists only after a redesign began (uiux-director/references/redesign.md › Keeping The Earlier Version): "Redesign: <YYYY-MM-DD> (archive/<folder>/)", after the lines above and separated by a blank line. `project-memory.mjs redesign` writes it, replacing an earlier one, and moves the rows dated before it to product-design/log/<YYYY>.md. Conventions recorded before that date wait for the redesign's pass until they are kept or replaced.
- Headings and table headers stay in English. When the Document Language is not English, append the translation in full-width parentheses. Write narrative content in the document language.
- The Entries table is append only. Never rewrite or delete an earlier entry; a later entry corrects it. Open Questions rows move to Resolved Questions when answered.
- An entry is two sentences, about 300 characters. Change says what changed and names the document and heading that now hold it; Reason says why. A Reason written from someone's plain words names the design idea in terms the whole team follows and ends with their words, for example 「原話：取消太搶眼了」 (uiux-director/references/design-terms.md). The content itself (copy, sizes, states, motion values, token names) is written in its own file and is not repeated here (uiux-director/references/project-memory.md › Keeping The Log Small).
- This file stays short. Past 30 entries the oldest move, text unchanged, to product-design/log/<YYYY>.md and the newest 20 stay; past 20 answered questions the newest 10 stay. `node <skill>/scripts/project-memory.mjs rotate <project root>` does the move and keeps the line `Earlier entries: log/2025.md (12), log/2026.md (40)` under the Entries heading (`Earlier answers:` under Resolved Questions). Nothing is rewritten, summarized, or deleted.
-->

## Team

| Who | Role | Decides | Since | Until |
| --- | --- | --- | --- | --- |
| <name> | <PM \| designer \| engineer \| their own word> | <product, design, engineering: one or more, or —> | <YYYY-MM-DD> | <YYYY-MM-DD, once they leave> |

## Entries

| Date | Mode | Change | Reason | Confirmed by |
| --- | --- | --- | --- | --- |
| <YYYY-MM-DD> | <discover \| build \| review \| fix \| feature-change \| designer-check \| handoff \| skills> | <one sentence: what changed, naming the document and heading that hold it> | <one sentence: why, in design terms; from someone's words, end with 原話：their words> | <who, and how: "PM in the conversation", "PM via comparison page", "designer (name) in the conversation", "designer (name), relayed by PM", "engineer (name) in the conversation"> |

## Open Questions

Every entry marked `unconfirmed` in another document is covered by a row here until it is answered: a row of its own, or one row for the entries a single `build` request added, naming the screen, how many entries wait, and the headings that hold them (uiux-director/references/build-rules.md › What A Build Records). The exception is an `unconfirmed` convention: its Confirmation cell in DESIGN_CONVENTIONS.md is the record and it needs no row. When the PM's rows and the unconfirmed conventions reach eight together, they are offered in one pass (uiux-director/references/project-memory.md › Open Questions In One Pass). So is everything waiting for engineering (data a control needs and the product does not have), and everything waiting for the designer: the designer check itself, review findings that need the designer's decision, and each change made to an entry the designer had confirmed.

| Opened | Question | Document and entry | Owner |
| --- | --- | --- | --- |
| <YYYY-MM-DD> | <the question in plain language> | <e.g. PRODUCT_BRIEF.md › Target Users › Primary> | <PM \| designer (<name>) \| engineering> |

## Resolved Questions

| Opened | Resolved | Question | Answer | Confirmed by |
| --- | --- | --- | --- | --- |
