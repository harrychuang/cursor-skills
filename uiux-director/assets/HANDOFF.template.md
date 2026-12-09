# Handoff: <role>, <YYYY-MM-DD>

<!--
Written by uiux-director in `handoff` mode into the target project's product-design/handoffs/ folder, as <YYYY-MM-DD>-<role>.md (uiux-director/references/roles.md › Handoff).
- This page is a guide into the documents for one person who joins or takes over. It does not restate them: a row that needs more than two lines belongs in its document, with a pointer from here.
- Keep the limits: three lines, five lines, ten rows. When more than ten rows qualify, give the ten this person is most likely to meet first, then a count and where the rest are.
- Write for the reader's area (roles.md › Speaking By Area): plain language for a person who decides product; files, tokens, and states for a person who decides engineering.
- What is not known is written as an assumption and marked as one. Nothing is guessed.
- Headings and table headers stay in English. When the Document Language is not English, append the translation in full-width parentheses. Write the content in the document language.
-->

For: <name, role, and the areas they decide: product | design | engineering>
From: <who hands over, or "requested by <name>">
Status: <prepared | read by <name> <YYYY-MM-DD>>

## The Product

<At most three lines: who it is for, what they come to do, and how far it is built.>

## The Direction

<At most five lines: the design concept, the signature elements, the design principles by name, and the character of density, color, type, and motion. Point to DESIGN_DIRECTION.md for the rest.>

## Who Decides What

| Who | Role | Decides | Since | Until |
| --- | --- | --- | --- | --- |
| <name> | <role> | <product \| design \| engineering> | <YYYY-MM-DD> | <empty, or the day a person who is leaving hands over> |

<One line: what the reader decides from today, and whose answer settles the areas they do not.>

## Waiting For You

The open questions owned by your areas. Until you answer, the product does what the third column says.

| # | Question | What happens now | Document and entry |
| --- | --- | --- | --- |
| 1 | <the question in plain language> | <what the agent currently does> | <e.g. EXPERIENCE_MAP.md › Screens And States › 購物車> |

<When more than ten wait: "另外還有 N 個，在 DECISION_LOG.md › Open Questions。">

## What Is Settled

Confirmed in your areas. Changing one of these is a decision, not a tweak: say so and it is recorded with the reason.

| What | Where it is written | Confirmed by |
| --- | --- | --- |
| <the decision in one line> | <document › heading, or convention ID> | <who, when> |

## Recent Changes

| Date | Change | Why |
| --- | --- | --- |
| <YYYY-MM-DD> | <from DECISION_LOG.md, newest first, at most ten> | <its reason> |

## For Your Role

<!--
For a PM: the Feature Registry by status (active, planned, parked) in one table; the core tasks with their counted steps against the limits; the trade-offs not yet decided; what was deliberately not done (Not Doing, non-goals).
For an engineer: where the tokens live in code and which tiers UI may use; the conventions for components and states (COMP-, STATE- rows); the screens and their states, with what is not built yet; which files hold sample data; where the logic lock runs (what build and fix never touch); the questions that wait for engineering.
For another role: what they said they will be responsible for, drawn from the two lists above.
Delete this comment and the parts that do not apply.
-->

## Where To Look

| Read | When |
| --- | --- |
| `PRODUCT_BRIEF.md` | First: who the product is for and what it is not |
| `DESIGN_DIRECTION.md` | Before judging how anything looks or moves |
| `DESIGN_CONVENTIONS.md` | Before making or reviewing a screen: how this product does things |
| `EXPERIENCE_MAP.md` | Before adding, moving, or removing a feature |
| `DECISION_LOG.md` | To see what changed lately and what is still open |
| `log/`, `reviews/`, `designer-checks/` | Only to find why something was decided, or the last review and check |

## Working With The Director

<At most five lines, in the reader's words: what the uiux-director skill does without being asked on this project (follows the direction and the conventions when a screen is made or changed, checks navigation depth before a feature is added, records what you decide), and how to ask it for something: a screen, a review, a question about why something is designed as it is.>
