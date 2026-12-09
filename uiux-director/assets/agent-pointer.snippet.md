<!-- uiux-director:START -->
<!-- uiux-director:block 3 -->
## Product Design Documents

Before designing or changing UI in this project, read the documents in `product-design/`:

- `PRODUCT_BRIEF.md`: target users, product purpose, core tasks, research
- `DESIGN_DIRECTION.md`: the design concept and signature elements, the design principles, design decisions, density, the Material Design 3 token plan with the typeface plan, and how the product moves (the motion plan)
- `DESIGN_CONVENTIONS.md`: how this product does things: its own rules for layout, wording, color use, type use, components, and states, learned from earlier work
- `EXPERIENCE_MAP.md`: navigation, core-task depth limits, feature registry
- `DECISION_LOG.md`: document language, the team and who decides what, recent decisions, open questions

Other files in that folder are read only when the work needs them; the yearly files in `product-design/log/` hold older decisions, unchanged, for when someone asks why or when something was decided.

Entries marked `confirmed` are the product's authority. Follow them; when a request conflicts with one, ask before changing it and record the change in `DECISION_LOG.md`. An entry marked `confirmed (designer)` was decided by the team's designer: before changing it, say so and ask; after a yes, record the reason in `DECISION_LOG.md` and add an open question owned by the designer. Entries marked `unconfirmed` are assumptions.

These documents serve the whole team. The Team section of `DECISION_LOG.md` says who decides `product`, `design`, and `engineering`. A person settles only what lies in their areas: a request outside them is still carried out, recorded as `unconfirmed` with who asked, and left as an open question for the person who decides it. A person the section does not list is asked once, after the result, what they are responsible for. A question about why or how something is designed is answered from these documents, naming the entry or convention it rests on, and changes none of them. When someone joins or takes over a role, use the skill's `handoff` mode to brief them.

Follow the conventions in `DESIGN_CONVENTIONS.md`, and keep learning them, whether or not the `uiux-director` skill is invoked. When the user states a rule that applies beyond one screen, add it as a `confirmed` row in their words; when they correct something that will come up again on other screens, add it as `unconfirmed`; either way say in one sentence that it was recorded. A choice that follows a convention is not recorded again for the screen. When a request differs from a `confirmed` convention, do it, say which one it differs from, and ask whether it is an exception for this screen or the new rule.

When a request adds or changes something users see (a screen, page, dialog, component, flow, navigation, a feature's entry, on-screen copy, styling, or motion), use the `uiux-director` skill in the matching mode without being asked: `build` for a screen, `feature-change` for adding, removing, or moving a feature. Requests with nothing users see (backend, data, APIs, scripts, tests, build) are not affected. Without being asked:

- before adding a feature, state its tier, where its entry goes, how many steps it takes to reach, and whether it pushes a core task past its limit in `EXPERIENCE_MAP.md`;
- after making or changing a screen, render it when possible, look at it, and check it against the direction; when something on it moves, check the motion too, and say whether it was seen playing or only read from source;
- after such a request, offer a UX review in one sentence, at most once per session, when `product-design/reviews/` holds no report and `EXPERIENCE_MAP.md` lists five or more screens, or when the user mentions a release, a demo, or a handoff and no report there is dated within the last seven days. A small visible edit (copy, spacing, size, color) gets no offer.

None of these three blocks a request. Apart from what the skill's own steps ask for (such as approval before token files are created), wait for an answer only when a change would push a core task or the navigation past its limit, would alter a `confirmed` entry, or, in a project that keeps change proposals (next paragraph), when a new feature could go through one.

Keep the documents current in the same change, whether or not the `uiux-director` skill is invoked: when you add, remove, or move a feature, or change what a confirmed entry describes, update `EXPERIENCE_MAP.md` and append a `DECISION_LOG.md` entry: one sentence for what changed, naming the document and heading that hold it, and one for why. When the project keeps change proposals in a spec folder that holds a `config.yaml` (the `spec_dir` named in `.spectra.yaml`, otherwise `openspec/`), a change that adds, removes, or moves a feature states its impact in its proposal (tier, entry location, and steps before and after) and ends with tasks that update both documents, and the `DECISION_LOG.md` entry names the change.

Write design documents in the language recorded in `DECISION_LOG.md`. UI code uses system- or component-tier tokens (`--md-sys-*`, `--md-comp-*`, or the mapped existing tokens), never raw values, and that includes durations and easing curves. A core-task screen carries the signature elements recorded in `DESIGN_DIRECTION.md`. A choice about what users see that these documents do not answer is decided by the Design Principles there, in their order: say which one decided, do not stretch one to fit, and invent none when the section is missing. Motion follows the motion plan there: every control answers a press, whatever opens also closes with a shorter motion, nothing moves without a job or delays an action, the reduce-motion setting is honored, and no animation dependency is added without asking. Text uses the font stacks and weights of the typeface plan there, and no font file, font package, or font service link is added without asking. Also use the `uiux-director` skill for design direction, UX review, checks with the designer, and handoffs. When the `uiux-director` skill is not among the skills this session can use, follow the rules in this block and say that its checks were not run.
<!-- uiux-director:END -->
