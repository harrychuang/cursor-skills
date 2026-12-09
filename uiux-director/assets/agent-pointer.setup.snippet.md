<!-- uiux-director:START -->
## Product Design Direction

Status: not started

This project uses the `uiux-director` skill for product UI and has no `product-design/` documents yet. The `Status:` line above says what to do when a request adds or changes something users see: a screen, page, dialog, flow, navigation, or a feature's entry.

- `not started`: before the first such request is carried out, ask one question in the user's language, and nothing else in that reply, with the recommended answer first (the review when the project already has screens, the direction when it has none). Three cases get no question: the user named the skill or asked for a review or a direction (do that); the request is only a small visible edit such as copy, spacing, size, or color (do it and leave the line above as it is); this run cannot ask the user (do the request, say in one sentence that no design direction is recorded, and leave the line as it is). The question:
  1. review the existing screens first (`review`, 體驗健檢): a report of where users get lost or core features are buried; no code changes;
  2. set the design direction first (`discover`, 定設計方向): a short interview about who the product is for, then two or three directions to choose from;
  3. do this request now and decide later;
  4. do not use the skill in this project.

  Record the answer on the line above before doing anything else, and on the same line of this block in the other root instruction file (`AGENTS.md` or `CLAUDE.md`) when that file exists, copying this block into it when it has none: `Status: started <YYYY-MM-DD>` for 1 or 2, `Status: deferred <YYYY-MM-DD>` for 3, `Status: off <YYYY-MM-DD>` for 4. A reply that goes on with the request without choosing counts as 3. This block is enough to ask the question; load the skill once the user chooses 1 or 2.
- `started <date>`: a review or a direction was chosen and is not finished. Do not ask again. Do the request with the project's existing styles and components, and offer once per session, in one sentence, to continue it. The skill replaces this block once `product-design/` exists.
- `deferred <date>`: do the request with the project's existing styles and components. End at most one reply per session with one sentence saying that no design direction is recorded and that asking for one starts it. Do not ask the question again.
- `off <date>`: do the request and do not mention the skill. Use it only when the user names it.

Requests with nothing users see (backend, data, APIs, scripts, tests, build) are never affected. When the `uiux-director` skill is not among the skills this session can use, say so once instead of asking the question, and do the request.
<!-- uiux-director:END -->
