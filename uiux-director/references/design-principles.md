# Design Principles

A product's design principles are its rules for choosing. The rest of `DESIGN_DIRECTION.md` records answers already given: what the screen is like, which density, which colors, how it moves. Principles answer the questions nobody has asked yet: a new component, a state that was never designed, two requirements that pull apart. With them the next session, and the next agent, makes the choice the last one would have made, and the PM has something short to agree with or argue against.

This file holds what a principle is, the five tests it has to pass, how to draft and confirm a set, how `build`, `fix`, and `feature-change` decide with it, and how `review` checks against it. Nothing here overrides [design-direction.md](design-direction.md) › Where Answers Come From: a principle is those sources weighed once for this product, so it still needs an audience, task, or evidence reason.

## When To Read

| Moment | Read |
| --- | --- |
| `discover`, before drafting candidate directions | What A Principle Is; The Five Tests; Drafting; Confirming |
| `build`, `fix`, `feature-change`, when the documents do not answer a choice | Deciding With Principles |
| A project whose direction records no principles | Without Recorded Principles |
| `review` | Principles In Review |

## What A Principle Is

A design principle says which of two defensible options this product takes, and what it gives up by taking it.

| Part of the direction | Says | Example |
| --- | --- | --- |
| Design concept | What the screen is like and what it puts first | 「一張不用戴眼鏡也看得懂的結帳單」 |
| **Design principles** | How to choose when nothing else answers | 「寧可多一步，不要猜」 |
| The eight decisions, density, tokens | What was chosen | Body text at 18/30 |
| Signature elements | What makes a screen recognizably this product | The gap to free shipping as the single largest figure |
| Not Doing | The tempting defaults refused in advance | No summary card with a gradient |
| Baseline rules and thresholds | What every product, or every screen of this one, has to meet | Text contrast of 4.5:1; a core task within two steps |

A principle is short enough to say in a meeting, belongs to this product and not to its category, and outlives a redesign of its colors and type.

## The Five Tests

Every principle passes all five. One that fails is rewritten until it passes or dropped; it is never recorded as it is.

| # | Test | Passes when | Fails, for example |
| --- | --- | --- | --- |
| 1 | Takes a side | Another product, for another audience, could reasonably choose the opposite | 「簡單易用」, 「保持一致」: no product chooses the opposite, so they decide nothing |
| 2 | Costs something | It names what is given up for it | 「重要的資訊要清楚」: nothing is given up |
| 3 | Comes from this audience | Its reason is the audience, the task, or evidence. A feeling word alone is not a reason | 「要有高級感」 |
| 4 | Decides a case | It comes with one case from this product: a situation, two options, and the one it picks | A sentence nobody can apply to a real screen |
| 5 | Says what the decisions do not | It is not a recorded decision or value restated, and not a rule every product follows | 「內文 18px」 is a decision; 「對比至少 4.5:1」 is a baseline rule |

A principle may grow out of a recorded decision. It passes test 5 when it also decides cases that decision does not cover: 「購物車先顯示免運差額」 is a decision about one screen; 「先回答要付多少」 says what every later screen and state leads with.

The set as a whole:

- **Three to five.** Fewer does not cover the choices a product meets; more cannot be remembered or ranked. Take one for each tension the product really has; of two that are close, keep the one that decides more cases.
- **In priority order.** When two principles disagree, the one listed first wins. To order two of them, find a case where they pull apart and take the outcome this audience needs: the principle that gives it goes first. When no such case can be found, the one closer to the first core task goes first.
- **Different kinds of choice.** Two principles that decide the same kind of choice are one principle.

## Drafting

Draft in the direction step of `discover`, after the brief and the research are confirmed and before the candidate directions. Principles come from the audience and the task, not from a look, so every candidate follows the same set and differs in how it carries them out.

1. **Read where the tensions are.**
   - `PRODUCT_BRIEF.md`: who the users are, where and how often they use the product, what they cannot afford (time, attention, eyesight, a mistake with money or health), the core tasks, the non-goals.
   - The research: where comparable products fail this audience (take the other side), and the conventions the audience already knows.
   - The PM's references and feeling words: what the PM liked about a reference often states a principle already, and the recorded meaning of a feeling word is a side taken ([visual-craft.md](visual-craft.md) › Feeling Words Into Moves).
   - An existing product: what it already does the same way everywhere, when the audience supports it. Keep that as a principle instead of designing around it.
   - `design-system/DESIGN_PRINCIPLES.md`, when the project has one (Existing Extracted Principles below).
2. **Name the tensions this product really has.** The table lists common ones; use the ones the brief and the research show, and add the product's own.

   | Tension | One side | The other side |
   | --- | --- | --- |
   | How much at once | Everything in view, compared at a glance | One thing at a time, the rest on request |
   | Speed or reassurance | Act at once and allow an undo | State the result and ask first |
   | Who decides | The product picks a default and moves on | The user is shown the options |
   | How it speaks | Short, in the field's own terms | Longer, in the user's everyday words |
   | Familiar or distinctive | What the category already does | The product's own way, which has to be learned once |
   | Steady or lively | Nothing changes unless the user asked | The product draws the eye to what is new |
   | When something goes wrong | Prevent it by restricting what can be done | Allow it and make recovery easy |

3. **Take the side this audience needs,** and write each principle with four parts:
   - **A name** in the document language, short enough to say aloud: 「先答案，後明細」.
   - **What it chooses and what it gives up:** one sentence in the form "X over Y".
   - **The reason:** the audience, the task, or the evidence, with the place it comes from (a brief section, a research finding, a PM reference).
   - **A case from this product:** a situation, the two options, and the one this principle picks.
4. **Run the five tests** on each, and the three checks on the set.
5. **Check the candidates against them.** A candidate whose concept or decisions break a principle is changed, or the principle is wrong for this product: settle which before the PM sees either.

The same category gives opposite principles for different audiences, which is what test 1 looks like in practice:

| # | A gift shop for occasional shoppers who buy a few times a year | A reorder screen for wholesale buyers stocking their stores |
| --- | --- | --- |
| 1 | **先答案，後明細.** One answered question in the first viewport over showing everything at once. They open the app for one answer and read slowly. Case: the order page leads with the delivery date, and the item list sits below it. | **一屏看完，不換頁.** Everything a decision needs on one screen over one thing at a time. They compare many items within seconds. Case: the detail opens beside the list, not on a new page. |
| 2 | **寧可多一步，不要猜.** A stated result before any action with money over speed. They fear a mistake more than they value speed. Case: removing an item from the cart asks first and names it. | **先做，再復原.** Acting at once with an undo over asking first. They repeat the action dozens of times a session. Case: removing an order line happens at once, with an undo in a snackbar. |
| 3 | **用他們自己的話.** The words on the receipt over shorter trade terms. They learned those words from the shops they visit. Case: the line reads 「運費」; 「免運門檻」 appears only with an explanation. | **行話就好.** The field's terms and abbreviations over explanations. Explanations cost rows they would rather spend on items. Case: columns read 「SKU」「箱」 with no helper text. |

### Existing Extracted Principles

`design-system-extractor` writes `design-system/DESIGN_PRINCIPLES.md`: principles observed in the existing screens or references, each with its evidence. That file describes what the product's UI already does; the principles here say how to choose for the audience. Read it before drafting, as design evidence (Where Answers Come From, source 2).

- A principle that rests on one of them names the file and that principle in its reason.
- Do not copy the list across, and do not write a second set that restates it.
- When an extracted principle works against what the audience needs, say so to the PM with both sides, and record the principle the PM chooses. Never record a contradicting principle silently.

## Confirming

Principles are recorded in `DESIGN_DIRECTION.md` › Design Principles, a section of its own between Concept And Signature and Design Decisions, one row per principle in priority order. The section opens with one sentence, in the document language, saying that these decide what the documents do not answer and that an earlier principle wins over a later one: a later session reads the rule there. A principle's name identifies it; its number is only its current rank, so earlier log entries stay as written after a reorder.

1. **Show them where they can be judged.** The comparison page lists the principles below the candidates, each with where it shows in the demos the PM has just looked at, and its header links down to them ([design-direction.md](design-direction.md) › Build the demo). A PM judges a principle by what it does to a screen, not by its wording.
2. **Ask with the direction question.** In the message that presents the page, list each principle in one or two sentences (its name, what it chooses and gives up, and its case as an example) and ask: 「這幾條設計原則，有沒有哪一條不對，或少了什麼？」 The reasons are in the document; give one when the PM asks.
3. **Record the answer.**
   - Accepted as they are, or edited by the PM: `confirmed`. A general yes to the question (「都可以」, 「好」) confirms all of them. For an edit, keep the PM's side and reason, write a case that matches, and append a `DECISION_LOG.md` entry; a change of wording or order given in the same answer is part of confirming.
   - The answer does not say which principle it means, or can be read two ways: ask once, naming the readings. Do not guess and record the guess as confirmed.
   - The PM's own wording fails a test (「要簡單」): do not reject it. Ask what it should decide, which side it takes and what it gives up, the way a feeling word is translated, and record the result.
   - The PM chooses a direction and says nothing about the principles: record them as `unconfirmed`, add an Open Question owned by the PM that points to the section, and say so once: 「設計原則你沒有特別說，我先照草稿記下來、標成未確認，之後想改隨時說。」 Silence is not agreement.
4. **With a designer,** the principles are part of what the designer checks ([designer-check.md](designer-check.md) › Who Decides What); the ones the designer decides are written `confirmed (designer)`.
5. **Changing them later.** Adding, removing, rewording, or reordering a principle is a direction change (SKILL.md › Authority): say which principle changes, ask, then write `DESIGN_DIRECTION.md` and `DECISION_LOG.md`.

## Deciding With Principles

In `build`, `fix`, and `feature-change`, some choices about what users see are answered by no confirmed entry: how a destructive action is confirmed, what a new screen leads with, how much a row shows, the wording of an empty or error state, which allowed place a new entry takes, a default value, which of two defensible fixes a finding gets.

1. **Confirmed entries first.** When a confirmed entry answers the choice, follow it and name no principle. An entry answers a choice when it was written about that situation. One written about another screen or state, which read literally would build something nobody has looked at, does not answer it: decide by the principles and record the result as `unconfirmed`. An `unconfirmed` entry written about the situation is followed the same way, and what is built on it stays `unconfirmed`.
2. **Then a convention.** A row of `DESIGN_CONVENTIONS.md` that covers the choice decides it before any principle is weighed: it is how this product already does that kind of thing ([project-memory.md](project-memory.md) › Deciding With Conventions). An `unconfirmed` row gives way to a principle that disagrees with it, and is then retired, with the principle it gave way to as the reason.
3. **Then the principles, in order.** The first one that tells the options apart decides: its own words, read plainly, favor one option, and its recorded reason holds in this situation.
4. **Say which one, inside the sentence that describes the result:** 「刪除前會先確認並寫出商品名稱（依原則 2「寧可多一步，不要猜」）。」 Do not add a sentence for it, and say nothing about principles when none was needed. Name a principle only for a choice the PM will see on the screen, and at most two in one reply.
5. **No principle tells the options apart,** or the one that might can be argued both ways: decide from Where Answers Come From. Do not stretch a principle to cover the choice, and do not list such choices in the reply unless a result would surprise the PM.
6. **The request goes against a principle:** do what was asked. Say once, as one sentence of the director advice and inside its limit, which principle it goes against and what the alternative is: 「這和原則 2「寧可多一步，不要猜」方向相反；要照原則的話，做法是刪除前先確認。」 A principle the PM keeps deciding against is probably wrong for this product: offer to change it.
7. **A confirmed entry and a principle disagree:** follow the entry, and add an Open Question that names both. Do not settle it silently.
8. **An `unconfirmed` principle** is used like any other assumption, and the sentence that names it says it is not yet confirmed.
9. **Principles do not override** the depth thresholds, the logic lock, the token rules, or accessibility rules. They choose among what those allow.

After the screen is made, the self-check asks of each principle that applies whether the screen follows it ([visual-craft.md](visual-craft.md) › Look At The Result). A screen that does not is corrected when the fix lies inside the request; otherwise it goes into the director advice, or the fix summary, like a failed craft check. When every principle that applies is followed, nothing more is said about it.

## Without Recorded Principles

A `DESIGN_DIRECTION.md` written before this section existed stays valid.

- **Do not invent principles** in order to decide or to check. Decide from Where Answers Come From, as before, and cite no principle.
- **Offer once.** When a request met a choice the documents did not answer, end with one sentence, at most once per session and counted as an offer ([proactive-use.md](proactive-use.md) › Offers): 「這個產品還沒有設計原則；要的話我可以依現有的 brief 和設計方向起草三到五條給你確認。」
- **When the PM agrees, or asks for principles:** draft them from the recorded brief and direction (Drafting, steps 1 to 4), show them in the conversation as Confirming step 2 describes, ask which are wrong or missing, and write the section with a `DECISION_LOG.md` entry after the PM answers.
  - **Mode.** This is a direction change handled in `build`: only `DESIGN_DIRECTION.md` and `DECISION_LOG.md` change, the build steps about tokens, content, motion, and the rendered self-check do not apply, and the first sentence of the reply says that no screen is changed. It needs no comparison page, and an existing one is left as it is.
  - **Sources.** Use the ones the project has. When the brief records no research, cite none and say so.
  - **Screens that already exist.** Check the drafted principles against them. Where a screen goes against one, say so next to that principle when presenting it, and after the PM confirms, add an Open Question naming the screen and the principle. Do not change the screen: that is a separate `build` or `fix` request.
- **No recorded direction at all:** there are no principles and no offer about them. The request is done as [proactive-use.md](proactive-use.md) › Without A Direction describes.

## Principles In Review

In `review`, when `DESIGN_DIRECTION.md` records principles, check each core-task screen against each of them.

- Each contradiction is one finding whose Basis names the principle by number and name, for example `Principle 1 先答案，後明細`, and says what on the screen goes against it.
- Rank it by its impact on users, like any other finding. A principle is the basis, not the severity.
- A finding that rests only on an `unconfirmed` principle says so in its Basis and is ranked P2: the PM has not agreed to that principle yet.
- When the same problem already has another basis (a depth threshold, a craft check), keep one finding and cite both.
- When the team has a designer and the finding has more than one defensible fix, mark it as needing the designer's decision.
- **No recorded principles:** write under the report's Limits that the design principle check did not apply, and infer no principles in order to check against them. Offering to draft them belongs in the hand-back, once.
