# Prototypes In Storybook

A prototype in Storybook is looked at in two ways: the story, where a person clicks through the screens, and the UI Flow, which shows every screen on one canvas with a line for each action that leads from one to the next. The UI Flow is drawn from the prototype's flow file, not from the screens. A screen built without its entry there is missing from the canvas, and nothing says so. So the two are one piece of work: **a request that makes or changes a prototype's screens is finished when its UI Flow shows them and its documents describe them.**

`storybook-product-prototype` owns the formats (the flow file, the metadata, the viewer, the checks). This file says when the UI Flow and the documents are due, what each change to a screen changes in them, and what the reply says.

## When The UI Flow Is Due

| The request | How it runs |
| --- | --- |
| Asks for a prototype in Storybook (「做成 Storybook 原型」「先做一個可以點的 prototype」), or for two or more connected screens to be shown there (「在 Storybook 上做結帳流程」) | Routed work ([skill-routing.md](skill-routing.md) › Using A Routed Skill): follow `storybook-product-prototype`, with the direction documents handed over |
| Makes, changes, or removes a screen of a prototype the project already has: its folder holds a `*PrototypeFlow.ts`, or its story sets `parameters.prototype` | The mode the request resolves to (`build`, `fix`, `feature-change`), plus this file |
| Asks for the UI Flow or the documents of something already in Storybook, by its address (`?path=/story/<id>`) or its menu name, in whatever menu it is | Routed work, as in the first row. `storybook-product-prototype` › `references/prototype-standard.md` › Prototypes That Already Exist: it stays where it is, and separate pages are connected by a new prototype without changing them |

It is not due for a component's own story, or for a screen of the product itself in a project that happens to have Storybook. There the prototype stays an offer (skill-routing.md › Offering The Next Station).

The person does not have to ask for the UI Flow, and it is not offered as a next step. When they say they do not want it (「先不用 flow」), leave the viewer out, keep the flow file correct, and say in one sentence that it can be shown later.

## Screens And Flow Together

Write the flow file before the screens of a new prototype, and in the same change as the screen afterwards. The names below are the ones `storybook-product-prototype` scaffolds; a project with its own contract keeps its own (that skill's First Actions).

| What changes on the screens | What changes in the flow, in the same request |
| --- | --- |
| A new screen | An id in `<feature>PrototypeRouteIds`, an entry in `<feature>PrototypeRoutes` with its title, group, and position, its content for `prototypeRoute=<id>`, and its components in `meta.components.routes` |
| A control that leads to another screen, or back | A transition with `from`, `to`, a stable `trigger`, a `label` in the product's words, and `kind`; `presentation` going in, `backBehavior` coming back; `motion` from the motion plan (`custom` names its `motionRef`). `flowLine: "key"` on the lines the main path needs |
| A branch or a result that is not a screen (approved or declined, a check that fails) | A flow node, and a transition into it and out of it |
| An empty, loading, or error state of a screen | Its fixture. A route of its own only when people should see it beside the others on the canvas |
| A core task the prototype covers | A journey in `<feature>PrototypeJourneys` whose steps are the counted path in `EXPERIENCE_MAP.md`. When the two differ, one of them is wrong: settle it, do not keep both |
| A screen or a control is removed | Its route, transitions, and journey steps are removed too, so that no line leads to a missing screen |
| Only how a screen looks (color, spacing, wording, motion inside it) | Nothing. The canvas shows the screen itself. A changed button label also changes the transition's `label` |

- **Every screen except the first has a line leading to it.** A screen nothing leads to is either missing a transition or cannot be reached; find out which.
- **Switching between the prototype's screens is design work here.** Its route state, its click wiring, and its flow file show how the product is used and hold no product logic, so `build` and `fix` may change them inside the prototype's folder. Everything outside that folder keeps the logic lock.

## The Documents

A new prototype comes with every document its scaffold writes to `docs/`, filled in the same request. Nobody has to ask for them, and no interview is held for them: they are written from `product-design/`, the request, and the prototype itself.

| Document | Written from |
| --- | --- |
| `PRD.md` | The problem, the users, and the goal in `PRODUCT_BRIEF.md`; the request for what is in and out of scope |
| `FLOW_SPEC.md` | The flow file: routes, transitions, branches, journeys |
| `UI_SPEC.md` | The screens: each one's purpose, components, states, and the components the library lacks |
| `DATA_SPEC.md` | The fixtures. Everything is marked as example data until an API is known |
| `ACCEPTANCE.md` | The core tasks and the states the prototype shows, each as something a person can check |
| `IMPLEMENTATION_GUIDE.md`, `PRODUCTION_HANDOFF.md` | What the prototype and the repository settle. What only engineering or product can answer is an open decision with its owner, never a guess |

- **No template text is left.** Each bracketed instruction is replaced, or the part is written as not applicable with the reason.
- **What nobody said is marked as an assumption**, in the document it concerns. Without a `PRODUCT_BRIEF.md`, the PRD is written from the request and says so.
- **A later change updates the documents it touches:** a new screen changes the flow, UI, and acceptance documents, and the PRD when the scope grew; a color or spacing changes none.
- **Filled is not confirmed.** `Review Status` stays `pending` until the team has seen the prototype, and the reply does not call it ready to hand over before then.
- When the person wants only the screens (「先不用文件」), fill `PRD.md` and `FLOW_SPEC.md` in short form, leave the rest, and say in one sentence that they are not filled yet.

## The Viewer

The UI Flow needs the Prototype Inspector in the project's Storybook, in the version this skill set ships. Every request that makes or changes a prototype runs this once per session, before the first edit of the prototype:

`node <storybook-product-prototype>/scripts/install_prototype_inspector.mjs --project-root <root> --upgrade`

Its first line decides. Asking for a prototype covers what it writes, so do not ask first.

| First line | Do |
| --- | --- |
| `UI Flow viewer: current` | Nothing, and nothing to say |
| `UI Flow viewer: installed` or `updated` | Say it in one sentence: 「已經把 Storybook 的 UI Flow 更新到最新版。」 A running Storybook has to be restarted |
| `UI Flow viewer: needs approval` | The viewer is older and the project changed it. Build the prototype with the older viewer, and make the update the reply's one question: say that the UI Flow shown is an older version, what the project changed in it (compare the listed files, in plain words: 「預設畫面尺寸和配色有調過」), and that the update replaces those changes with a copy kept. After a yes, rerun with `--upgrade --replace-customized`. A no is recorded in `DECISION_LOG.md` and not asked again |
| It stops with another message | Say what it printed and leave the viewer alone |
| Storybook renders Vue or another framework (the installer says so) | The viewer cannot run there. Keep the flow file, and show the flow through the prototype's `StaticFlow` story |

A project with its own viewer for `parameters.prototype` (no `.storybook/prototype-inspector/`) keeps and uses that one; skip the command. Never use `--force` here: it overwrites the project's own changes without a copy.

## Check The UI Flow

1. Run that skill's `scripts/validate_prototype.py <prototype folder>`. Errors are fixed before the reply. So are warnings about unfilled documents, a journey, or a transition. What waits for the team's confirmation (`--handoff-ready`) stays open.
2. Open the prototype's story in the UI Flow: the toolbar's **Prototype** menu › **UI Flow**, or `globals=prototypeMode:flow` in the story's address. When the story is not in Storybook's list, its `stories` patterns leave the new folder out (some projects name each prototype): add the folder and restart Storybook.
3. Look for four things: every screen this request made is there and shows its real content, every new action has its line, the journey list names the core task and its steps are in order, and frames do not cover each other (Auto Layout sorts them).
4. Click the same path through in the story. Each step lands on the screen the line points to.

When Storybook cannot be opened, say that the UI Flow was checked by the validator only and not seen.

## In The Reply

The result names what was made, the UI Flow with the way to open it, and that the PRD and the other documents are written. 「結帳原型做好了，三個畫面都能點；在 Storybook 上方選單切到 UI Flow 看得到整條流程，切到 Docs 看得到 PRD 和其他規格。」 The assumptions a person has to check are named, the two that matter most when there are more. A later change says what changed in the flow only when something did. This stays inside the result's three sentences ([build-rules.md](build-rules.md) › The Reply), and the one sentence about what was checked covers the UI Flow too.

`EXPERIENCE_MAP.md` stays the product's map and is updated as in any other mode; a screen that exists only in the prototype is marked as such in its row. The flow file holds only what this prototype shows.
