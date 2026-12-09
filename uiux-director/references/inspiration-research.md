# Inspiration Research

A team that adds a coupon entry for the first time should not have to guess where coupons usually go. Shipped products have already tried the common answers. This file is about looking at how others solve the same problem on design platforms such as Mobbin and Pinterest, grouping what was seen into two or three patterns, and laying them out on a decision board. The board shows the person what each pattern means for users and for the code, so they can choose.

## When To Look

Look without being asked, and without asking first, in two moments:

| Moment | What to look for |
| --- | --- |
| `discover`, during research ([product-research.md](product-research.md)) | How shipped products in the category structure each core task, and the visual mood of the PM's feeling words |
| `feature-change`, adding a feature that brings a pattern the product does not have yet: no screen, convention, or recipe in `COMPONENT_GUIDE.md` covers it (the first coupon entry, filter, onboarding, or review prompt) | How shipped products place its entry and lay out its screen |

Also look in any mode when the person asks (找靈感, 參考別人怎麼做, 看看 Mobbin).

Do not look for:
- a feature whose pattern the product already has, or one a recipe or a convention answers;
- a copy, spacing, or styling edit;
- a pattern the PM already gave references for. Study those references instead ([reference-study.md](reference-study.md)).

Before starting, say in one sentence what is being looked for and where, and do not wait for an answer: 「先去 Mobbin、Pinterest 看看別人的優惠券入口怎麼放，大約幾分鐘。」

## Where To Look

| Platform | Shows | Use it for | Access |
| --- | --- | --- | --- |
| Mobbin (mobbin.com) | Screens and flows of shipped iOS, Android, and web apps, searchable by screen type, flow, and UI element | Where an entry sits, and how a screen and its flow are laid out in real products | Sign-in; the full library is paid |
| Page Flows (pageflows.com) | Recorded flows of shipped products | Multi-step flows: onboarding, checkout, cancelling | Sign-in, paid |
| Pinterest (pinterest.com) | Collected images and boards | Mood, visual style, photography, illustration | Sign-in for most browsing |
| Dribbble (dribbble.com), Behance (behance.net) | Designers' shots and case studies, mostly concepts | Visual style and motion ideas | Public |
| Land-book, Godly, Lapa Ninja, Awwwards | Websites and landing pages | Web and marketing pages | Public |
| Apple Human Interface Guidelines, Material Design 3 | Platform patterns and components | Whether the platform already has a convention for it | Public |

Choose platforms by what is being decided. For structure and flow, start with Mobbin and Page Flows. For look and mood, start with Pinterest and Dribbble. For web pages, start with Land-book and Godly. Two or three platforms are enough for one decision.

## How To Look

1. **Search words.** Describe the job in English, using the platform's own terms, and add the category: "coupon", "promo code", "apply discount", "checkout", "e-commerce". Use two to four searches on each platform.
2. **A browser tool that drives the person's own browser** (for example Claude in Chrome) reaches the platforms they are signed in to. Browse as a person would: search, open the results that fit, and read them.
   - Open at most about fifteen pages for one decision.
   - Never download in bulk, run a script over the site, save images, or keep a copy of a page.
   - At a sign-in wall, a paywall, a captcha, or a block, stop on that platform. Never sign in for the person, never type a password, and never try to get around the wall.
   - Say in one sentence which platform needs the person signed in, and go on with the others.
3. **Without such a tool,** use web search and fetch for the public platforms and for public pages of the others.
4. **With neither,** say that the search could not be run. Give the search words, plus a search link where the address is known: `https://www.pinterest.com/search/pins/?q=<words>` and `https://dribbble.com/search/<words>`. For Mobbin, give `https://mobbin.com` and the words. Ask the person to paste links or screenshots they like, and study those ([reference-study.md](reference-study.md)).

Stop when two or three distinct patterns each have at least two examples, or when the page budget is spent.

## What To Collect

One row per example, kept for the board's Sources:

| Platform | Product or designer | What it shows | Pattern | Kind | Link | Accessed |
| --- | --- | --- | --- | --- | --- | --- |

- **Kind** is `shipped` (a live product, as on Mobbin and Page Flows) or `concept` (a shot or case study, as on most of Dribbble and Behance). A concept informs look and mood only. It is never evidence that a structure works.
- **Pattern** is a short name for the way the problem is solved: 「結帳頁輸入框」「購物車上方橫條」. Two examples that solve it the same way share a name. A pattern seen only once is labeled `seen once`.
- **The source rules of [product-research.md](product-research.md) apply:**
  - every link was opened in this session;
  - facts stay apart from inferences;
  - nothing is invented.
- **Never copy what was seen into the project or onto the board.** This covers screenshots, saved images, an image address used inside a page, and a brand's colors, logo, illustrations, or wording. What carries over is the structure, drawn again in the product's own words.
- **Check each pattern against the recorded direction.** A pattern that would change a confirmed entry can still be shown, labeled with the entry it would change (SKILL.md › Authority).

## The Decision Board

Write `product-design/decisions/<YYYY-MM-DD>-<topic>.html` from [../assets/decision-board.template.html](../assets/decision-board.template.html), in the document language. Use `-2` for a second board on the same topic that day. Before writing, the document language must be recorded (SKILL.md › Document Language). Before that, give the same content in the conversation as a table.

- **One board answers one feature or one core task,** with one to three decisions. Each decision is one question with two or three options. Something that is not a real choice is stated as fixed, with the document that fixes it.
- **The conclusion comes first:** the recommended option for each decision, with one sentence naming the principle or convention that decided it ([design-principles.md](design-principles.md) › Deciding With Principles).
- **Each option has**
  - **a sketch:** a wireframe drawn with the template's sketch blocks at the product's viewport, in the product's own words and content, with the part the option changes highlighted. Never a copied screen, and nothing styled after the example's brand;
  - **使用者:** what a user sees first and the counted steps to the feature from the entry screen ([experience-review.md](experience-review.md) › Step Counting), with any threshold it crosses;
  - **開發:**
    - which screens change;
    - which components are reused, named as `COMPONENT_GUIDE.md` names them, and which would be new;
    - whether a route, state, or data is new.
    New data, an API call, or changed logic is marked 需要工程確認. Never estimate time;
  - **原則:** the principles and conventions the option follows or works against;
  - **在哪裡看過:** the examples, each with platform, product, kind, and link.
- **怎麼選:** one line for each option that is not recommended, giving the condition under which it is the better choice: 「如果大部分使用者手上沒有優惠券 → 選 A，入口收在結帳頁就好。」
- **Sources and Limits:**
  - every example row;
  - the platforms that could not be opened, and why;
  - how many examples are `concept`.
- **Render the board and look at it** before handing it over. Check that the sketches read at a glance, the recommended option is marked, and nothing is cut off.

## Choosing And Recording

1. **In the conversation, lead with the conclusion.** Give the recommended option and its reason in one or two sentences, then the board's path and how to open it (in a browser; `open <path>` on macOS). Then ask which option to take, saying that 「照建議」 is an answer. For an engineer, add the screens and components each option touches (roles.md › Speaking By Area).
2. **Wait for the choice** in `feature-change`; the board exists so the person can decide. When the request already said to go ahead (「你決定」「直接做」), take the recommended option and say so in one sentence.
3. **Who confirms.**
   - The entry, the flow, and what the screen holds are in the `product` area. The look is in the `design` area.
   - A choice made outside the person's areas is recorded `unconfirmed`, with an Open Question for whoever decides it ([roles.md](roles.md) › Confirming By Area).
   - When the team has a designer, a decision that shapes the product's look waits for their check like any other.
4. **After the choice,**
   - set the board's status to the chosen option and the date;
   - carry on with the mode: in `feature-change`, the entry location and the Feature Registry row follow the choice;
   - append a `DECISION_LOG.md` entry that names the board.
   A pattern the product will repeat becomes an `unconfirmed` convention under Components And Patterns. A composition of library components becomes a recipe in `COMPONENT_GUIDE.md` ([component-library.md](component-library.md) › Recipes).
5. **In `discover`, the examples feed the research summary,** and the candidate directions cite them as references. A board is made in `discover` only for a core task whose structure research found done in two or more common ways (cart as a tab or as a sheet). It is shown with the experience map step.

## Limits

- A gallery shows what products look like, not whether the design works for their users. Being common is a reason to consider a pattern, not proof that it works.
- Platforms change their pages and their access rules. A link that no longer opens is marked as unverified when the board is read again.
- Signed-in browsing happens in the person's own account. Keep it light, as a person reading would.
