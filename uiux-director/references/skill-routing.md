# Skill Routing: Which Skill Does The Work

`uiux-director` decides what the product should be for its users and keeps that decision on record. It does not extract a design system, scaffold Storybook, write production code, or wire data: other skills in the same repository (harrychuang/cursor-skills) do, and the director's job is to know which one, hand it the right documents, and take the product back when it is done.

This reference lists every skill in that repository, says when each one is the right tool, and says when the director may add one to the skills folder.

## When To Read

| Open this file when | Read |
| --- | --- |
| A request asks for something the director does not do itself: a design system written down from an existing product, Storybook components, a clickable prototype with handoff documents, production implementation, real data, a comparison against a design file, a presentation | The table that names the skill, then Using A Routed Skill |
| `discover` or `review` ends and the reply names a next step | On Demand, to name the skill that does that step |
| `handoff` is written for an engineer or a designer ([roles.md](roles.md) › Handoff) | On Demand, for the skills that person will use next |
| Someone asks which skill does something, or whether a skill should be installed | The whole file |
| The status check's `skill route` line names a next skill and the reply did `build`, `review`, `fix`, or `feature-change` work; or someone asks what comes next, or in what order the skills are used | The Route |

Do not open it for a `build`, `fix`, or `review` that needs only the three companions: [companion-skills.md](companion-skills.md) covers those. A skill the project registered itself is in `product-design/SKILLS.md`, not here ([skill-registry.md](skill-registry.md)); an entry there can also replace or disable a skill of this file.

## The Route

Most products pass through the repository's skills in one order, each station building on what the one before it left in the project. The status check ([project-memory.md](project-memory.md) › The Status Check) looks for those results and prints a `skill route` line with the skill of the next station. That line is a candidate for an offer, never a task: nothing on the route runs without a yes.

| Station | Skill | It leaves in the project | The person gets |
| --- | --- | --- | --- |
| 1 Direction | `uiux-director` (`discover`) | `product-design/` | Who the product is for, the design direction, the experience map |
| 2 Design system | `design-system-extractor` | `design-system/` with `TOKEN_ARCHITECTURE.md`, `DESIGN_PRINCIPLES.md`, `DESIGN_ELEMENTS.md`, `COMPONENT_INVENTORY.md`, or `DESIGN_EVIDENCE_MAP.md` | The UI already built, written down as tokens, components, and rules that people and AI follow |
| 3 Component library | `design-system-to-storybook` | Storybook: `.storybook/` and story files | Shared components the team can see and reuse; `build` composes screens from them |
| 4 Prototype | `storybook-product-prototype` | `PRODUCTION_HANDOFF.md` in a `docs/` folder, beside the prototype stories; a template's example prototype does not count | A clickable prototype of a feature, with its handoff documents |
| 5 Production | `frontend-product-implementation`, or `native-app-implementation` for an iOS or Android project | Production UI behind sample-data seams | The real web product or app |
| 6 Real data | `api-data-integration` | API clients behind the same seams | The product on real data |

The check names the first station whose result is missing after the ones present: three or more UI source files and no design system name station 2; a design system and no Storybook, station 3; Storybook and no prototype, station 4; a prototype, station 5. A project that already has Storybook and no `design-system/` is not sent back to station 2: its library does that job, and `COMPONENT_GUIDE.md` records how to use it. Station 6 is never named by the check, because nothing in the files shows that the real data is ready; its moment is below.

Beside the route, not on it: `figma-m3-variables` and `figma-componentize` when the team designs in Figma; `storybook-code-layer`, `storybook-tools`, and `figma-storybook-sync` once station 3 exists; `ui-visual-parity`, `ui-pixel-alignment`, and `cross-platform-parity` to check a build against a design or the other platform; `executive-proposal` to present. The companions work at every station.

### Offering The Next Station

The offer is row 4 of [proactive-use.md](proactive-use.md) › Offers and keeps that table's limits: after the requested result, one sentence, once per session for each skill, never on a small edit, and nothing added or run before a yes. The status line names the candidate; the moment below decides whether to say it in this reply:

| Next skill | Say it when |
| --- | --- |
| `design-system-extractor` | The reply's work touched screens, and `EXPERIENCE_MAP.md` lists three or more screens, or `review` found the same composition built two ways (CL3) or values written outside tokens |
| `design-system-to-storybook` | A `build` composed UI, or `review` found a component rebuilt on a screen (CL1) |
| `storybook-product-prototype` | `feature-change` adds a feature that spans two or more screens |
| `frontend-product-implementation`, `native-app-implementation` | The PM says the prototype is confirmed, or asks about building it for real |
| `api-data-integration` | Engineering rows about sample data are open and someone says the API or the backend is ready. Not named by the status line |
| `figma-m3-variables` | The Token Plan was just confirmed and the team works in Figma: a Figma link is in `product-design/references/` or the log |

- **In the reader's terms** ([roles.md](roles.md) › Speaking By Area). A PM hears what they would get and the skill's name in passing: 「畫面已經有六個，但還沒有寫下來的設計系統。要不要用 `design-system-extractor` 把現有的顏色、字級和元件整理成一份設計系統，之後的畫面和 AI 都照它做？」 An engineer hears the skill and what it is handed.
- **A yes** runs Using A Routed Skill below: the skill is added when missing, handed the documents in its row, and picked up when it is done.
- **A no** (「先不用」) holds for the session; a later session may offer once more. When the person says not to offer it again for this project (「這個專案不用」「以後不用提」), add the skill to the `Skill offers declined:` line of `DECISION_LOG.md` (`Skill offers declined: design-system-extractor 2026-12-09`, after the other header lines, more skills separated by commas); the status line then reports it as declined and it is never offered again. Asking for that skill later is the newer answer: remove it from the line.

## Companions

Kept beside `uiux-director` in the repository and checked once per session (companion-skills.md). The director uses them inside its own modes; the person never has to ask for them.

| Skill | Use it when | Hand it | It returns | The director picks up |
| --- | --- | --- | --- | --- |
| `anti-ai-style` | Before `build` writes UI (prevent mode) and during `review` and `fix` (review mode) | `DESIGN_DIRECTION.md` as the chosen direction, so that a recorded concept or signature element is not read as a tell | Tell IDs and the decision that replaces each default | Findings go into the review report; with the skill absent, the baseline rules are used and the reply says so |
| `design-system-governance` | Whenever UI, tokens, or shared components are written or reviewed in a project developed in Storybook, and whenever the work goes to `design-system-extractor`, with or without Storybook; the reading list's `Skill:` line has the exact cases. Otherwise only when the person names it | The Token Plan and the Existing Token Mapping in `DESIGN_DIRECTION.md` | The project's tokens and components to reuse, and its two gates: a token that is missing, a component that should be shared | A gate that asks a question is the reply's one question; an approved addition is recorded in the Token Plan |
| `storybook-product-prototype` | A clickable prototype in Storybook, or its handoff documents (PRD, flow, data, acceptance), is asked for; or a screen of an existing prototype changes. The UI Flow, the PRD, and the other documents come with the screens, without being asked for ([storybook-prototype.md](storybook-prototype.md)) | `PRODUCT_BRIEF.md`, `EXPERIENCE_MAP.md`, `DESIGN_DIRECTION.md`, and `DESIGN_CONVENTIONS.md`: they answer its PRD workshop questions on the problem, the users, and the core journeys, and the motion plan decides each transition's `motion` field | The prototype stories and `docs/` (`PRD.md`, `FLOW_SPEC.md`, `UI_SPEC.md`, `DATA_SPEC.md`, `PRODUCTION_HANDOFF.md`, `ACCEPTANCE.md`, `IMPLEMENTATION_GUIDE.md`), and the UI Flow in Storybook | `review` can walk the prototype; screens and flows it settled are written back to `EXPERIENCE_MAP.md` |

## On Demand

Looked for only when a request needs one. Each row says when the skill is the right tool; how it is used and when it may be added is in Using A Routed Skill. The folder in the repository has the skill's name, except `design-system-to-storybook`, whose folder is `ds-to-storybook`.

### Design System

| Skill | Use it when | Hand it | It returns | The director picks up |
| --- | --- | --- | --- | --- |
| `design-system-extractor` | An existing product, a set of screenshots, a Figma file, or a prototype has consistent UI and no written design system, and the request is to write one down (「萃取設計系統」「整理出設計系統」「把現有的 token 整理出來」) | The source (project folder, images, Figma link); `PRODUCT_BRIEF.md` and `DESIGN_DIRECTION.md` when they exist, as the product's stated intent; the project's token file when it has one, so that `tokens/` records those tokens under their names instead of starting a second set (SKILL.md › Stops); the rules of `design-system-governance`, read in the same session | `design-system/` (principles, elements, token architecture, component inventory, evidence map), token files under `tokens/`, and HTML documentation | Reads `design-system/` as design evidence: it fills Existing Token Mapping, and a conflict with a confirmed direction entry is asked about, never settled silently (SKILL.md › Authority) |
| `design-system-to-storybook` | A design-system package exists and the team wants its foundations and shared components built in Storybook (「用設計系統文件建立 Storybook」「把設計系統做成元件」) | The `design-system/` package and `tokens/`; the Token Plan when the direction added roles | Storybook foundations, components, and stories, with the plan and queue files in `design-system/` | `build` composes screens from those components; a component the direction needs and the queue lacks is said as advice |
| `screenshot-to-storybook` | A screen is to be built from the team's own mockup or screenshot, components first. Not for a reference the PM likes from another product: that is a direction reference (SKILL.md › Discover) | The image, the target, and `DESIGN_DIRECTION.md` with `DESIGN_CONVENTIONS.md` as the design guidance | Catalog components and the screen composed from them | Checks the result like any build (Build, steps 5 to 7) and records the screen in `EXPERIENCE_MAP.md` |
| `figma-m3-variables` | The Token Plan is to become Figma Variables (its Workflow B for a new token system), or an existing Figma design is to be bound to tokens (Workflow F) | The Token Plan table from `DESIGN_DIRECTION.md` ([md3-token-method.md](md3-token-method.md) › Figma) | Figma Variables, Text Styles, and Effect Styles in the `ref/` → `sys/` → `comp/` tiers | A name or value it changed that the Token Plan records is updated there, with a log entry |
| `figma-componentize` | Raw layers in a Figma file are to become components and variants | The Figma link; the Token Plan when the components are to be tokenized | Components and variants on the file's Components page, with the originals replaced by instances | Nothing; components it named that the direction relies on are said as advice |
| `figma-storybook-sync` | Components exported to Figma were refined there and the changes should flow back to code | The stories and the Figma file | `design-system/figma-sync-report.md`, with each difference routed | A token difference that changes a value in the Token Plan is a direction change: ask, then record |
| `storybook-code-layer` | A designer wants to adjust tokens and layout directly on the rendered components in a Vite-based Storybook | The Storybook project | An inspector in Storybook that writes changes to token files and component styles | A token value changed through it that the Token Plan records is updated there, with a log entry |
| `storybook-tools` | The team wants to see which existing components cover a new screen or PRD, or when each component was added | A React and Vite Storybook project | The Component Coverage Analyzer and Component Timeline pages in Storybook | Nothing; coverage gaps can inform `feature-change` |

### Building The Product

| Skill | Use it when | Hand it | It returns | The director picks up |
| --- | --- | --- | --- | --- |
| `frontend-product-implementation` | The prototype and its handoff documents are confirmed and the web product is to be implemented for production (「開始正式實作」) | `PRODUCTION_HANDOFF.md` and the other handoff documents; `DESIGN_DIRECTION.md`, `DESIGN_CONVENTIONS.md`, and `EXPERIENCE_MAP.md` as the confirmed design | Production UI behind mock data seams, ready for real data | `review` of the built product before release; `fix` for selected findings |
| `native-app-implementation` | The same, for an iOS or Android app | The same, with the motion table and the Token Plan for the native token files | Native UI behind mock data seams | The same |
| `api-data-integration` | Engineering is ready to replace sample or mock data with the real source. The director never does this itself (the logic lock) | The Open Questions owned by `engineering`, and the sample-data files the builds added ([build-rules.md](build-rules.md) › A Control That Needs Missing Data) | Real API, auth, cache, and storage behind the existing seams | Looks again at loading, empty, and error states with real data, and moves the answered engineering rows to Resolved Questions |
| `cross-platform-parity` | A feature finished on one platform must be matched on the other (iOS to Android or the reverse) | The merged change on the lead platform | A handoff pack, and an audit of the follower platform | `handoff` for an engineer points to the pack; a declared platform difference is recorded in `EXPERIENCE_MAP.md` |

### Checking Against A Design

| Skill | Use it when | Hand it | It returns | The director picks up |
| --- | --- | --- | --- | --- |
| `ui-visual-parity` | A built screen should match a design file, an export, or the other platform's implementation, and does not; the mismatches are to be fixed | The reference and the screen | The visual fixes, token-first | Nothing more when the reference is the confirmed design; when the reference disagrees with a confirmed entry, ask which one holds before anything is changed |
| `ui-pixel-alignment` | The same comparison is wanted as a report with screenshots and no changes, for example before a release or for the designer | The reference and the screen | A screenshot-backed alignment report | The report is not a `review`: it says where the build differs from the design, not whether users can do their task. Offer `review` for that |

### Presenting

| Skill | Use it when | Hand it | It returns | The director picks up |
| --- | --- | --- | --- | --- |
| `executive-proposal` | The direction, a review, or a feature proposal has to be presented to managers or stakeholders. How a screen or a feature came to look the way it does is this skill's own `story` mode, not a deck | `PRODUCT_BRIEF.md`, `DESIGN_DIRECTION.md`, the latest report in `product-design/reviews/`, and the research sources | A short, conclusion-first deck | A decision the meeting makes is recorded like any other answer, with who confirmed it |
| `presentation-content-review` | A deck already exists and its content is to be checked page by page | The deck | A verdict per page and a list of what to rewrite | Nothing |
| `ryohaku-promo-video` | A music-driven promo, launch, or teaser film of the product, its site, or its Storybook is asked for (「宣傳影片」「形象影片」). How a screen came to its look is this skill's own `story` film, not a promo | The site or Storybook links, a music file the team may use, and `DESIGN_DIRECTION.md` for the message | An MP4 cut on the beat, with its storyboard | Nothing |

## Not Routed

These automate or report on the pipeline around the design work, or start a whole product build that the director's own modes and the routed skills already cover. The director does not hand work to them, never suggests them, and never installs one on its own. When someone asks what one of them does, say; when someone asks by name for one to be installed, that is their request, and it is installed as in Installing On Demand. One that the project registered in `product-design/SKILLS.md` is used at the slots its entry gives.

| Skill | What it does |
| --- | --- |
| `agent-automation` | Runs repeatable design-to-engineering automation across repositories with ordered agent runners |
| `design-automation-hub` | Installs the Design Automation Hub Figma plugin and its local coordinator in a project |
| `automation-pipeline-board` | Renders a read-only board of one project's automation pipeline and what waits for a designer |
| `automation-portfolio` | Gathers the pipeline boards of several projects into one overview page |
| `create-design-workspace` | Bootstraps a whole frontend workspace from screenshots or a Figma link and carries it through Storybook and visual parity; with the director, `discover` and the routed skills take those steps one at a time |
| `prototype-storybook-flow` | Builds PRD-led Storybook prototypes with UI Flow viewers under `src/pages/prototypes`; the director routes prototypes to `storybook-product-prototype` |

## Using A Routed Skill

What to do depends on two things: whether the skill is present (companion-skills.md › Is A Companion Present, with the skill's name), and whether the request asks for exactly what its Use It When cell says.

| The skill is | The request | Do | Say |
| --- | --- | --- | --- |
| Present | Asks for what it does | Follow that skill's `SKILL.md`, and give it the documents its Hand It cell names | One sentence: which skill takes this part and what it was given: 「這一段交給 `design-system-extractor`，我把 brief 和設計方向給它當依據。」 |
| Absent | Asks for exactly what it does (「幫我萃取設計系統」「幫我整理出設計系統」「用設計系統文件建立 Storybook」「把這個做成 Storybook 原型」「開始正式實作」) | Add it (Installing On Demand), read the `SKILL.md` the script names, and do the work in the same reply | One sentence: what was added and from where |
| Present or absent | Does not ask for it; it would be a good next step | Nothing | At most one sentence of offer, inside the limit of one offer per reply ([proactive-use.md](proactive-use.md) › Offers; The Route › Offering The Next Station). Add it only after a yes |
| Absent and cannot be added | Asks for what it does | Stop where that skill's own output would begin, and make none of it by hand: no Storybook setup or component, no `design-system/` or token file, no production UI, no API client. Reading the project and saying what is there is fine | First: this skill is not installed, why it could not be added, and that the work is therefore not done. Then its command (companion-skills.md › When It Cannot Be Added), and no other absent skill |

- **The project's entries come first.** When an active entry of `product-design/SKILLS.md` replaces the skill, its work goes to the replacing one, with the same documents. When an entry disables it, hand it nothing and never offer it, unless the person asks for it by name (skill-registry.md › Replacing And Disabling).
- **The Use It When cell decides,** not a sense that the skill would help. When it is unclear whether the request asks for it, treat it as a next step and offer.
- **Routed work is no mode.** The reply's first sentence names the skill instead of a mode. The session's status check still runs first, as for the first mode, so that the documents handed over are current; the companion check waits for a mode.
- **Hand over the document language** with the documents. When the routed skill asks which language to write in, recommend the one on the `Document Language:` line.
- **A skill that changes screens or tokens is handed the direction too** (`figma-m3-variables`, `figma-storybook-sync`, `storybook-code-layer`, `ui-visual-parity`): give it `DESIGN_DIRECTION.md` as the recorded direction, whatever its Hand It cell lists.
- **The person may still want it without the skill.** Only when they say so after hearing that it is missing, do it, and say which of that skill's checks were not run.
- **The routed skill's own prerequisites come first.** When it says something must exist before it starts (a finished design-system package), do what it says, in its order, and say so in one sentence.
- **The director stays responsible for the design.** A routed skill works from the documents it was handed. When its rules disagree with a confirmed entry, the entry holds (SKILL.md › Authority), and the disagreement is said, not settled silently.
- **Coming back.** When the routed skill is done, do what the last column says before ending the reply: read what it produced, update the document that the result changes, and append one log entry. When it stops partway (a long pass left for later), pick up nothing yet: say where its progress is kept and what comes next; the last column runs when it finishes.
- **Naming a next step** at the end of `discover` or `review` uses the skill's name and what it would produce, in the reader's terms ([roles.md](roles.md) › Speaking By Area): a PM hears what they would get, an engineer hears the skill and its input.

## Installing On Demand

One command, for the skill the request needs, by the steps of companion-skills.md › Adding What Is Missing:

```sh
node <this skill's folder>/scripts/add-skill.mjs <name>
```

What differs from the companions:

- **When.** Companions are checked once per session, all three together. A routed skill is looked for only when a request needs it, one skill at a time, and the work starts as soon as it is there: do not end the reply to ask whether to go on, or to ask for a restart. Only a question the added skill's own steps ask may stop it.
- **What comes with it.** The script adds the skills this one always reads (`design-system-governance` for `design-system-extractor`, `design-system-to-storybook`, and `frontend-product-implementation`, for example) and names each in its output. When the routed skill's own `SKILL.md` turns out to need another for this request (`agent-automation` for the AI requests of `storybook-code-layer`), add that one the same way. A skill under Not Routed can be needed this way: that is the routed skill's own requirement, not a decision to route to it.
- **Only names from this file.** The script refuses a name that is not under Companions, On Demand, or Not Routed. A name that only `product-design/SKILLS.md` holds is never added, whoever wrote it there. Never overwrite, replace, or remove an installed skill.
- **One sentence, every time something was added:**

  > 已補上 `design-system-extractor` 和它要用的 `design-system-governance`（來源：GitHub 的 harrychuang/cursor-skills），接下來照它的流程萃取。
