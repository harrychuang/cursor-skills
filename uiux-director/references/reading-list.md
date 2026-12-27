# Reading List

Which sections of this skill's reference files each kind of request needs. The script prints them:

```sh
node <this skill's folder>/scripts/reading-list.mjs <list>
```

- **Run it once, after the mode is resolved,** with the mode's name. Its output is all the reference text the request needs: do not open the files it came from as well. `SKILL.md` and the project's `product-design/` documents are read as always.
- **A `build` that is a small visible edit** ([build-rules.md](build-rules.md) › The Reply says what counts) uses `build-small` in place of `build`. When it is unclear whether it is one, use `build`.
- **A second mode in the same session** adds `--after` with the lists already run (`fix --after review`), so that nothing is printed twice. The output of each run gives the `--after` value to use next.
- **A case** in a list's table needs more. Run the command the output gives for it, and only when the case arises.
- **`discover` loads in three steps:** `discover` for the interview and the research, `direction` when the direction step starts, `map` for the experience map and what follows it.
- **A request that resolves no mode** has its own list: `question`, `route`, `first-touch`, `enable`.
- **A step of `SKILL.md` that names a section the output does not hold:** print that one section with `--section "<file> › <Heading>"`.
- **When the host cannot run the script,** read the sections this file names for Every Mode and for the list, in that order. Where reading by section is not possible, read the files they are in.

How this file is written: one `##` heading per list. `Limit:` is the most characters the list may print, the included list counted; the consistency test checks it, and checks that every section of every reference file is named somewhere in this file, so a new section has to be given a place. `Includes:` names a list that is printed first. `Skill:` names another skill and when its `SKILL.md` is read as well; the output puts it first, with the path. `build-small` has none on purpose: a small visible edit does not need it. A bullet is a section the list always needs: a file and a heading, or a file name alone for the whole file. A table row is a case and what it needs: sections separated by semicolons, or `list:` and a list's name.

## Every Mode

What each of the eight modes needs once per session: who is in the conversation and how to speak to them, the status check, how a log entry is written, and offers.

Limit: 23,000 characters

- project-memory.md › What To Read
- project-memory.md › The Status Check
- project-memory.md › Keeping The Log Small
- roles.md › The Three Areas
- roles.md › Who Is In The Conversation
- roles.md › Speaking By Area
- roles.md › Confirming By Area
- proactive-use.md › Offers
- companion-skills.md › When To Check
- companion-skills.md › Is A Companion Present

| When | Read |
| --- | --- |
| `DECISION_LOG.md` or its `Document Language:` line is missing | project-memory.md › Document Language |
| The host cannot run Node, so the status script prints nothing | project-memory.md › The Status Check Without Node |
| A Team row is to be written, or someone joins or leaves | roles.md › The Team Section |
| A companion skill is missing | companion-skills.md › Adding What Is Missing; companion-skills.md › When It Cannot Be Added |
| The request makes or changes a prototype in Storybook: one is asked for, or the screen belongs to a folder with a `*PrototypeFlow.ts` or a story with `parameters.prototype` | storybook-prototype.md |
| The Token Plan is to become Figma Variables | md3-token-method.md › Figma; list: route |
| The request asks for what another skill in the repository does, or a next step is to be named | list: route |
| The status check's `project skills` line names an entry | skill-registry.md › Slots; skill-registry.md › Using Registered Skills; skill-registry.md › Replacing And Disabling |
| Someone asks to register, change, pause, or remove a skill (「把 X 接進來」), or `project skills` reports a problem | skill-registry.md › The Registry File; skill-registry.md › Slots; skill-registry.md › Replacing And Disabling; skill-registry.md › Registering A Skill |
| `project skills` counts installed skills that are not registered, one of them is for exactly the work this reply did, and no other offer is due | skill-registry.md › Offering To Register |
| The status check's `skill route` line names a next skill that is not declined, and the reply did `build`, `review`, `fix`, or `feature-change` work | skill-routing.md › The Route |
| The person asks why or how something is designed | list: question |
| The person supplies a website, an app, or a screenshot as a reference | product-research.md › Start From The PM's References; reference-study.md |
| The project has a spec folder (`openspec/` or another change-proposal folder) | spec-changes.md |
| The `Designer:` line is missing and the moment to ask has come | designer-check.md › The Designer Line |
| A `confirmed (designer)` entry would change | designer-check.md › After A Designer-Confirmed Entry Changes |
| A rule is stated, a correction will recur, or a choice repeats, in a mode whose list has no conventions | project-memory.md › Design Conventions; project-memory.md › Deciding With Conventions |
| No direction is recorded and the first-touch answer was to go on without one | proactive-use.md › Without A Direction |
| The person does not want screenshots of changed screens kept, wants them kept again, or asks to delete them | screen-history.md › Declining |
| Someone asks how a screen or a feature came to look the way it does | screen-history.md › Reading The History |
| The instruction block is to be written or refreshed, or the person asks about it. Not for a missing block when the log holds `Instruction block: declined` | proactive-use.md › The Block In The Instruction Files |
| The status check's `due` lists `component-guide` or `component-guide-behind`, or UI is composed before the documents exist in a project with a component library | component-library.md › Finding The Library; component-library.md › Learning The Library; component-library.md › Keeping It Current |
| The person asks to look for inspiration or for how other products do it (找靈感, 參考別人怎麼做, Mobbin, Pinterest) | inspiration-research.md |
| In a project with a brief, the request asks for a redesign, or would change the concept, the audience or purpose, or three or more design decisions | redesign.md › Is It A Redesign |
| The status check lists `redesign-pass`, or a convention recorded before the `Redesign:` date disagrees with the new direction | redesign.md › Going Through The Earlier Rules; redesign.md › Before The Pass Is Done |
| `EXPERIENCE_MAP.md` › Transition holds an aid past its end, or an aid is to be built or removed | redesign.md › Temporary Aids |
| A Reason is written from someone's plain words and the design term for it is not clear | design-terms.md |
| `DESIGN_DIRECTION.md` › Reference Screen names no screenshots and the PM agreed to make one, or a reference screen is to be replaced | design-direction.md › The Reference Screen |

## discover

Steps 1 to 3 of Discover: language and role, the interview, the research, including inspiration from design platforms.

Limit: 47,500 characters
Includes: Every Mode

- project-memory.md › Document Language
- discovery-interview.md
- product-research.md
- inspiration-research.md

| When | Read |
| --- | --- |
| The brief already exists and the PM chose a redesign | redesign.md |
| The brief is confirmed and the direction step starts | list: direction |
| The direction is chosen and the experience map step starts | list: map |

## direction

Step 4 of Discover, and any later request that drafts or redrafts the direction: candidates, principles, typefaces, motion character, tokens, colors.

Limit: 131,000 characters
Includes: Every Mode

- design-direction.md
- design-principles.md › What A Principle Is
- design-principles.md › The Five Tests
- design-principles.md › Drafting
- design-principles.md › Confirming
- visual-craft.md › Feeling Words Into Moves
- visual-craft.md › Concept And Signature
- visual-craft.md › The Craft Checklist
- visual-craft.md › Craft Moves
- visual-craft.md › Look At The Comparison Page
- typeface-plan.md
- motion-design.md › What Motion Is For
- motion-design.md › Motion Character
- motion-design.md › The Motion Plan
- motion-design.md › Patterns
- motion-design.md › Craft Rules
- motion-design.md › Reduced Motion And Safety
- md3-token-method.md › Method, Not Look
- md3-token-method.md › Three Tiers
- md3-token-method.md › Color
- md3-token-method.md › Type
- md3-token-method.md › Shape
- md3-token-method.md › Surface And Elevation
- md3-token-method.md › State Layers
- md3-token-method.md › Density And Layout
- md3-token-method.md › Motion
- md3-token-method.md › Existing Token Systems
- md3-token-method.md › Figma
- color-system.md › Numbers Come From The Script
- color-system.md › How Color Behaves
- color-system.md › Choosing The Key Color
- color-system.md › Deriving The Other Colors
- color-system.md › Proportion And Hierarchy
- color-system.md › A Brand Color That Cannot Be The Action Color
- color-system.md › Meaning Colors And Local Conventions
- color-system.md › Color Vision
- color-system.md › Dark Theme
- color-system.md › Charts
- color-system.md › Contrast Minimums
- color-system.md › The Color System Page
- designer-check.md › The Designer Line

| When | Read |
| --- | --- |
| The project has no token system | md3-token-method.md › No Token System |
| The experience map step starts | list: map |

## map

Steps 5 to 7 of Discover: the experience map, the instruction block, the next step.

Limit: 30,500 characters
Includes: Every Mode

- experience-review.md › Step Counting
- experience-review.md › Depth Thresholds
- proactive-use.md › The Block In The Instruction Files

No cases of its own.

## build

Limit: 90,000 characters
Includes: Every Mode
Skill: design-system-governance — Only when the UI is developed in Storybook: the project has a `.storybook/` folder (also in a workspace package) or the request sets one up, and the request makes or changes a component, a story, a token, or a screen. Read it before proposing a token or a component and before the first UI edit. Leave it out without Storybook, where md3-token-method.md decides and a new token or shared component still waits for a yes, and when the request only moves, removes, or rewords what is there.
Skill: storybook-product-prototype — When the request makes or changes a prototype in Storybook: one is asked for, two or more connected screens are to be shown there, or the screen belongs to a folder with a `*PrototypeFlow.ts` or a story with `parameters.prototype`. Read it, and print storybook-prototype.md, before the first edit. The screens, the UI Flow, the PRD, and the other documents of the prototype are finished in the same request, without being asked.

- build-rules.md › The Reply
- build-rules.md › Director Advice
- build-rules.md › What A Build Records
- build-rules.md › A Control That Needs Missing Data
- build-rules.md › Other Cases
- project-memory.md › Design Conventions
- project-memory.md › Deciding With Conventions
- design-principles.md › Deciding With Principles
- md3-token-method.md › Using Tokens In UI
- visual-craft.md › Craft Moves
- visual-craft.md › The Craft Checklist
- visual-craft.md › Look At The Result
- screen-history.md › Keeping A Snapshot
- motion-design.md › Patterns
- motion-design.md › Craft Rules
- motion-design.md › Reduced Motion And Safety
- motion-design.md › Building It
- motion-design.md › Check The Motion
- motion-design.md › The Motion Checklist

| When | Read |
| --- | --- |
| Design evidence exists or comparison is requested | acceptance.md |
| A token has to be added, or a token's value changed | md3-token-method.md › Changing Tokens While Building |
| The project has no token system | md3-token-method.md |
| No design principles are recorded | design-principles.md › Without Recorded Principles |
| The feature is listed as `planned` in the Feature Registry | feature-change.md › Building A Planned Feature; experience-review.md › Step Counting; experience-review.md › Depth Thresholds |
| The screen adds an entry point or changes the navigation | experience-review.md › Step Counting; experience-review.md › Depth Thresholds |
| `anti-ai-style` is not installed | visual-craft.md › Baseline Rules |
| The screen sets a typeface or would load a font | typeface-plan.md › Using The Plan; typeface-plan.md › Typeface Checks |
| A color is added or changed | color-system.md |
| The request changes a recorded direction decision | design-direction.md › The Eight Decisions; design-direction.md › Density Profile |
| The person gives a feeling word (沉穩, 高級, clean) | visual-craft.md › Feeling Words Into Moves |
| The motion plan has no row for a change, or the motion character has to be read again | motion-design.md › What Motion Is For; motion-design.md › Motion Character; motion-design.md › The Motion Plan |
| The project has a component library (the status check's `component library` line is not `none`) | component-library.md › Composing With The Library; component-library.md › Recipes |

## build-small

A `build` that is a small visible edit. The mode is still `build` in the reply and in the log.

Limit: 55,000 characters
Includes: Every Mode

- build-rules.md › The Reply
- build-rules.md › Director Advice
- build-rules.md › What A Build Records
- build-rules.md › Other Cases
- project-memory.md › Deciding With Conventions
- md3-token-method.md › Using Tokens In UI
- visual-craft.md › The Craft Checklist
- visual-craft.md › Look At The Result
- screen-history.md › Keeping A Snapshot

| When | Read |
| --- | --- |
| The request turns out to need a new token, another value for a token, a new component, a layout change, motion, a change to a recorded direction decision, or a change on more than one screen: before making that part of the change | list: build |
| The documents do not answer a choice | design-principles.md › Deciding With Principles |
| A color is changed to another token | color-system.md › Numbers Come From The Script; color-system.md › Contrast Minimums |
| `anti-ai-style` is not installed | visual-craft.md › Baseline Rules |
| The project has a component library (the status check's `component library` line is not `none`) | component-library.md › Composing With The Library; component-library.md › Recipes |

## review

Limit: 75,500 characters
Includes: Every Mode
Skill: design-system-governance — Only when the UI is developed in Storybook: the project has a `.storybook/` folder (also in a workspace package) or the request sets one up, and the request reviews UI code. Read it before the token checks and use its Review Only part. Without Storybook, the token checks of this list are enough.

- discovery-interview.md › Review Variant
- persona-walkthrough.md › When To Offer
- experience-review.md
- md3-token-method.md › Review Checks
- color-system.md › Numbers Come From The Script
- color-system.md › Contrast Minimums
- color-system.md › Review Checks
- visual-craft.md › The Craft Checklist
- visual-craft.md › Craft Checks In Review
- screen-history.md › Keeping A Snapshot
- motion-design.md › Check The Motion
- motion-design.md › The Motion Checklist
- motion-design.md › Motion Checks In Review
- design-principles.md › Principles In Review
- typeface-plan.md › Typeface Checks
- project-memory.md › Design Conventions
- review-report-template.md

| When | Read |
| --- | --- |
| Design evidence exists or comparison is requested | acceptance.md |
| The PM chose a persona walkthrough | persona-walkthrough.md |
| `anti-ai-style` is not installed | visual-craft.md › Baseline Rules |
| No design principles are recorded | design-principles.md › Without Recorded Principles |
| A color finding needs the reason behind a check | color-system.md |
| A token finding needs the method behind a check | md3-token-method.md |
| The project has a component library (the status check's `component library` line is not `none`) | component-library.md › Library Checks In Review; component-library.md › Recipes |

## fix

Limit: 68,000 characters
Includes: Every Mode
Skill: design-system-governance — Only when the UI is developed in Storybook: the project has a `.storybook/` folder (also in a workspace package) or the request sets one up, and the request fixes a token, a shared component, or styles. Read it before the first edit. Leave it out without Storybook, and when the findings only change wording, order, or links.
Skill: storybook-product-prototype — When the request makes or changes a prototype in Storybook: one is asked for, two or more connected screens are to be shown there, or the screen belongs to a folder with a `*PrototypeFlow.ts` or a story with `parameters.prototype`. Read it, and print storybook-prototype.md, before the first edit. The screens, the UI Flow, the PRD, and the other documents of the prototype are finished in the same request, without being asked.

- review-report-template.md › Change Scope
- review-report-template.md › Writing The Fix Log
- review-report-template.md › The HTML Page
- project-memory.md › Design Conventions
- project-memory.md › Deciding With Conventions
- design-principles.md › Deciding With Principles
- md3-token-method.md › Using Tokens In UI
- md3-token-method.md › Changing Tokens While Building
- visual-craft.md › The Craft Checklist
- visual-craft.md › Look At The Result
- screen-history.md › Keeping A Snapshot
- motion-design.md › Check The Motion
- motion-design.md › The Motion Checklist
- experience-review.md › Step Counting
- experience-review.md › Depth Thresholds
- experience-review.md › Wayfinding Checks

| When | Read |
| --- | --- |
| Design evidence exists or comparison is requested | acceptance.md |
| A selected finding came from a persona walkthrough | persona-walkthrough.md › After A Fix |
| The decisions come from a designer check page | designer-check.md › Record |
| A fix builds or changes motion | motion-design.md › Patterns; motion-design.md › Craft Rules; motion-design.md › Reduced Motion And Safety; motion-design.md › Building It |
| A fix changes composition, type, spacing, or a state's wording | visual-craft.md › Craft Moves |
| `anti-ai-style` is not installed | visual-craft.md › Baseline Rules |
| A color is added or changed | color-system.md |
| The project has a component library (the status check's `component library` line is not `none`) | component-library.md › Composing With The Library; component-library.md › Recipes |

## feature-change

Limit: 33,500 characters
Includes: Every Mode
Skill: storybook-product-prototype — When the request makes or changes a prototype in Storybook: one is asked for, two or more connected screens are to be shown there, or the screen belongs to a folder with a `*PrototypeFlow.ts` or a story with `parameters.prototype`. Read it, and print storybook-prototype.md, before the first edit. The screens, the UI Flow, the PRD, and the other documents of the prototype are finished in the same request, without being asked.

- feature-change.md
- experience-review.md › Step Counting
- experience-review.md › Depth Thresholds

| When | Read |
| --- | --- |
| The feature is implemented in this request | list: build |
| A feature is removed, parked, or moved, so that a screen shows something else, without `build` | screen-history.md › Keeping A Snapshot |
| The feature brings a pattern the product does not have yet: no screen, convention, or recipe covers it | inspiration-research.md |
| The project has a component library (the status check's `component library` line is not `none`) | component-library.md › Composing With The Library; component-library.md › Recipes |

## designer-check

Limit: 40,000 characters
Includes: Every Mode

- designer-check.md
- design-terms.md

| When | Read |
| --- | --- |
| The designer confirms, changes, or adds a convention | project-memory.md › Design Conventions |
| A decision needs a UI change in this request | list: fix |

## handoff

Limit: 29,000 characters
Includes: Every Mode

- roles.md › Handoff
- roles.md › The Team Section

| When | Read |
| --- | --- |
| The person taking over is the designer | list: designer-check |

## story

Limit: 35,500 characters
Includes: Every Mode

- story.md › Making A Story
- story.md › The Project's Look
- screen-history.md › Reading The History

| When | Read |
| --- | --- |
| No snapshot of the subject is kept, or the snapshots start later than the feature did | story.md › Without Snapshots |
| The older screens are to be rebuilt from git | screen-history.md › Keeping A Snapshot |
| A video is asked for, or the offer of a video is accepted | story.md › The Video; story-film.md › The Format; story-film.md › Making The Film; story-film.md › Writing The Film; story-film.md › Rendering |
| Pictures or a recording of the slides themselves are asked for | story.md › The Video |
| The film is to show the product as it runs today | story-film.md › A Clip Of The Product |
| Existing story.mjs project or original player requested | story-legacy.md |

## question

A person asks why or how something is designed and asks for no change. No mode is resolved.

Limit: 6,000 characters

- roles.md › Answering Design Questions
- roles.md › Speaking By Area
- project-memory.md › What To Read

| When | Read |
| --- | --- |
| The documents do not answer and a principle has to decide | design-principles.md › Deciding With Principles |
| The question is about composition, type, spacing, or a state | visual-craft.md › Craft Moves |
| The question is about motion | motion-design.md › Patterns; motion-design.md › Craft Rules |
| The question is about color | color-system.md |
| The question is about tokens | md3-token-method.md › Using Tokens In UI |
| The question is about typefaces | typeface-plan.md › Using The Plan |
| The question is how a screen or a feature came to look the way it does | screen-history.md › Reading The History |

## route

The request asks for what another skill in the repository does. No mode is resolved.

Limit: 34,000 characters
Skill: design-system-governance — When the work goes to `design-system-extractor`, with or without Storybook, or to `design-system-to-storybook` or `screenshot-to-storybook`. Read it before the first token or component is written; for the extractor, follow its Working With design-system-extractor part.
Skill: storybook-product-prototype — When the request makes or changes a prototype in Storybook: one is asked for, two or more connected screens are to be shown there, or the screen belongs to a folder with a `*PrototypeFlow.ts` or a story with `parameters.prototype`. Read it, and print storybook-prototype.md, before the first edit. The screens, the UI Flow, the PRD, and the other documents of the prototype are finished in the same request, without being asked.

- skill-routing.md
- companion-skills.md › When To Check
- companion-skills.md › Is A Companion Present
- companion-skills.md › Adding What Is Missing
- companion-skills.md › When It Cannot Be Added
- project-memory.md › The Status Check
- roles.md › Speaking By Area

| When | Read |
| --- | --- |
| The request asks for a prototype in Storybook | storybook-prototype.md |

## first-touch

A UI request arrives in a project without a brief, and the skill was not named.

Limit: 7,000 characters

- proactive-use.md › What Counts As UI Work
- proactive-use.md › First Touch

No cases of its own.

## enable

「在這個專案啟用 uiux-director」.

Limit: 7,000 characters

- proactive-use.md › Enabling The Skill For A Project
- proactive-use.md › The Block In The Instruction Files

No cases of its own.
