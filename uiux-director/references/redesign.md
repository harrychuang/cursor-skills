# Redesign

A redesign is a product changing its audience, its purpose, or its look as a whole, after the documents already describe an earlier version. Changing the recorded entries one at a time would leave the ones nobody touched in charge: a confirmed convention outranks everything but another confirmed entry (SKILL.md › Authority), so the earlier version's rules would keep shaping the new screens. A redesign keeps the earlier version whole, starts the log again from the day it began, goes through the earlier rules once, and, when people already use the product, plans how they cross over. It runs in `discover`.

## When To Read

| Moment | Read |
| --- | --- |
| A request in a project with a brief might be a redesign | Is It A Redesign |
| The PM chose a redesign | The Scope Question, Keeping The Earlier Version |
| The reopened parts are written, or the status check lists `redesign-pass` | Going Through The Earlier Rules |
| A convention recorded before the redesign disagrees with the new direction | Before The Pass Is Done |
| The pass is answered or declined, in a redesign of a product people already use | People Who Already Use It |
| An aid is to be built or removed, or one in `EXPERIENCE_MAP.md` › Transition is past its end | Temporary Aids |
| The redesign is written, or someone asks how the product was before it | After A Redesign |

## Is It A Redesign

Only a project whose `PRODUCT_BRIEF.md` exists has an earlier version to redesign; without one, the request is `discover` as usual.

- **Ask** when the person asks for a redesign in words (改版, 重新設計, 大改, 換方向, 全面翻新), or when the request would change, at once, the design concept (`DESIGN_DIRECTION.md` › Concept And Signature), the target users or the product purpose (`PRODUCT_BRIEF.md`), or three or more of the eight design decisions. Count the decisions the request changes from the direction as recorded, before doing anything.
- **Do not ask** for a request that changes fewer decisions and not the concept, the audience, or the purpose. It is a direction change in `build` (SKILL.md › Authority), as before.
- **The question** is the reply's one question, and nothing is written to `product-design/` before the answer, as with any direction change:

  > 這會改到設計概念和三項方向決定。要一條一條改（每一條先跟你確認），還是當成一次改版：先把現在的版本封存，重新走一次方向，再把舊的規則一次整理？

- **One at a time:** the request is a direction change in `build`. **A redesign:** the mode is `discover`; go on with The Scope Question.

Three decisions is a default with no measurement behind it. When a redesign is chosen, note how many decisions the request changed; when use shows the number is wrong, change it here.

## The Scope Question

Ask which parts the redesign reopens, in one question whose options can be combined:

> 這次改版要重開哪些？可以複選：1. 目標客群與產品目的　2. 外觀方向（概念、設計原則、配色、字體、密度、動效）　3. 導覽與結構

Skip it when the request already answers it (「客群換了，外觀也要重做」). Each part reopens its Discover steps, and only those:

| Part | Discover steps | Reading list |
| --- | --- | --- |
| 1. The target users and the product purpose | 2 and 3, the interview and the research, starting from what the brief says; what the PM does not change stays | `discover` |
| 2. The look: the concept and signature elements, the design principles, the eight decisions, color, type, motion | 4, the direction, with a new comparison page | `direction` |
| 3. The navigation and structure | 5, the experience map | `map` |

- **Step 1 is not repeated.** The document language and the Team are already recorded.
- **Part 1 without part 2:** the recorded direction was drawn for the earlier audience. Say so and ask in the same sentence, as the reply's question after the scope answer:

  > 現在的設計方向是照原本的客群畫的，要不要一起重開外觀？

- **Parts not chosen** keep their documents as they are. Their entries come up in the pass only when the new direction contradicts one (Going Through The Earlier Rules).

## Keeping The Earlier Version

The earlier version is kept at the moment the redesign first writes a document: after the PM confirms the interview summary, chooses a direction, or confirms the experience map summary, whichever comes first. Until then nothing is written; a redesign that ends before any confirmation leaves no trace.

1. **Run the script,** before writing that document:

   ```
   node <this skill's folder>/scripts/project-memory.mjs redesign <project root>
   ```

   It copies the documents unchanged to `product-design/archive/<YYYY-MM-DD>/` (`-2` for a second that day), moves the log rows dated before today to `product-design/log/<YYYY>.md` with their text unchanged, keeps the Open Questions, and writes `Redesign: <YYYY-MM-DD> (archive/<folder>/)` among the header lines of `DECISION_LOG.md`. Say nothing about it beyond the entry below; the move shows in the diff.
2. **When it stops,** write nothing of the redesign. Code 2 means its checks failed and nothing was written: say what failed in one sentence and leave the decision to go on to the PM. Code 1 with `nothing to redesign` means there is no brief and no direction: this is `discover` from the start.
3. **Append the entry** that opens the new log, before the document's own entry: Mode `discover`; Change names the archive folder and `log/`; Reason is the PM's reason, in their words.

   | Date | Mode | Change | Reason | Confirmed by |
   | --- | --- | --- | --- | --- |
   | 2026-12-10 | discover | 改版開始：改版前的文件在 `archive/2026-12-10/`，之前的紀錄在 `log/2026.md` | 目標客群改成幫爸媽採買的子女 | PM in the conversation |

4. **Then write the document** the PM confirmed, as Discover says. The comparison page and the color page are rewritten in place: the earlier ones are in the archive.

Run the script once per redesign. A later redesign runs it again; the line then names the later date, and the earlier archive folders stay.

## Going Through The Earlier Rules

Once the reopened parts are written (for the look, once `DESIGN_DIRECTION.md` holds the new direction), go through the earlier rules in one pass, in the same session. It is a step of the redesign, not an offer, and its list is the reply's one question.

**What it covers.**

- Every active convention whose Since date is before the date on the `Redesign:` line, or that has none, and whose Source does not say `kept in redesign <date>`: the ones the status check counts.
- Every confirmed entry, in a document the redesign did not rewrite, that the new direction contradicts: a Screens And States entry, a line of the brief. Entries that still fit are not listed.
- First, move every row under Open Questions whose entry the redesign rewrote to Resolved Questions, with the answer `no longer applies` and the reason, and do not list it.

**Sort before listing.** Put each item in one group:

| Group | When | The line says |
| --- | --- | --- |
| Kept | It still fits the new direction, or the direction says nothing about it | The ID and its sentence |
| Replaced | It contradicts the new direction | The ID, its sentence, and the rule or entry that replaces it, written to fit; or that it is retired without a replacement |
| To decide | It cannot be told which | The ID, its sentence, and the two readings |

A convention or entry marked `confirmed (designer)` goes in no group: the line after the list says how many wait for the designer, and one Open Question owned by the designer names them.

**The list.** One message, kept and replaced first, numbered straight through, one line each in plain words. At most seven items to decide, those that shape core-task screens first; say how many more wait for a later pass.

> 新方向寫好了。改版前的 14 條慣例我先分好了，你看一下：
>
> **照舊（9 條）**
> 1. WORD-1「按鈕用動詞開頭」
> …
>
> **跟新方向衝突，建議換掉（3 條）**
> 10. COL-2「特價只用文字顏色，不鋪底色」→ 改成「商品卡的特價用淡色底標籤，文字照舊用特價色」
> …
>
> **要你決定（2 條）**
> 13. LAY-3「主要操作固定在畫面底部」：新方向在寬螢幕把主要操作放到頁首，手機沒說。手機也照新方向，還是維持底部？
> …
>
> 「都可以」就照這樣處理 1 到 12；13、14 請直接回答。另外有 1 條是設計師確認過的，我先留給設計師。

**The answer.**

- 「都可以」 accepts the kept and replaced groups. Items to decide are settled only by an answer that names them; an edit (「11 不要，改成…」) changes that item.
- **Kept:** the convention reads `confirmed`, and `; kept in redesign <date>` is appended to its Source cell. The Convention sentence is not touched.
- **Replaced:** the convention moves to Retired with the date and the reason `redesign <date>: replaced by <new ID>` (or `redesign <date>: no longer applies`), and the new rule is written under the next number, `confirmed`, with Source `redesign <date>, PM in the conversation`. A replaced entry is rewritten in its own document and reads `confirmed`.
- **Not answered:** stays as it is. The status check keeps counting it as `redesign-pass`.
- **Record:** one `DECISION_LOG.md` entry for the pass, naming the kept, replaced, and retired IDs and `DESIGN_CONVENTIONS.md`.

**When the PM declines** (「先不用」), change nothing and add no Open Question: the status check counts what waits. Say once:

> 好，舊的慣例先留著；跟新方向衝突的地方，新畫面會照新方向做。

**In a later session,** `redesign-pass` in the status check is offered once per session, in one sentence after the result ([proactive-use.md](proactive-use.md) › Offers), and after a yes the same list is made of what still waits:

> 改版前的慣例還有 6 條沒重看，要不要現在一次看完？

## Before The Pass Is Done

While a convention recorded before the redesign is neither kept nor replaced, it does not outrank the direction the PM confirmed after it.

- **In `build`, `fix`, and `feature-change`,** when such a convention and a confirmed entry or principle of the new direction disagree about a choice, follow the new direction, and name the convention inside the sentence that describes the result, as a convention is named (project-memory.md › Deciding With Conventions):

  > 商品卡的特價改用淡色底標籤（照新方向；改版前的 COL-2 還沒重看）。

- **Leave the row as it is:** no retiring and no editing outside the pass, and no Open Question for it.
- **Where the new direction says nothing,** the convention is followed as before.

## People Who Already Use It

The documents change on the day of a redesign; the people who use the product learned the earlier version. They look for a feature where it was, and they act on a color by what it meant. Once the pass is answered or declined, in the reply that records it, list what they will notice and ask how the redesign reaches them. It is a step of the redesign, not an offer, and its message is the reply's one question.

- **Skip it** when the conversation or `PRODUCT_BRIEF.md` says nobody uses the product yet (an idea, a prototype, not released), or when the redesign changed nothing the list below covers. When it is not known, the message's first line says the step is skipped if the product is not out yet; a reply that says so skips it, and nothing is recorded.
- **What they will notice.** Compare the documents in the redesign's archive folder with the new ones; this is the one time before UI work that the archive is read. One line each, in this order:
  1. Each core task whose counted path or entry control changed, with the earlier and the new path and their steps.
  2. Each color, icon, or word whose meaning changed: a replaced `COL-` or `WORD-` convention, a color role that now marks something else. Users act on these without reading, so they come before navigation.
  3. Each top-level navigation item that moved, was renamed, or was removed, and each feature whose entry location or label changed, or that was removed or parked.
  4. The look as a whole, in one line, when the look was reopened.

  At most eight lines; what does not fit is one line with its count (「另外 4 個次要功能換了位置」).
- **How it reaches them,** as numbered options in the same message. It is the PM's decision (`product`):

  | Rollout | What it means |
  | --- | --- |
  | All at once | One release; every returning user meets every change on the same day |
  | Screen by screen | The screens of one core task change together, core tasks first; for a while the product shows two looks, so the order is named |
  | Part of the users first | One group gets the new version, and the measures are compared between the groups. Needs engineering |
  | Old and new side by side | Users can switch back until a set date; two versions are kept working. Needs engineering |

  The last two need a switch only engineering can build: record the choice, add one Open Question owned by engineering, and build no flag, route, or switch.
- **What to compare.** Name the rows of `PRODUCT_BRIEF.md` › Success Measures that would show whether the redesign helped or hurt the core tasks on the list, and say that their numbers have to be read before the switch: once the new version is out, the earlier one can no longer be measured. When Success Measures is empty, ask which number would tell, naming those core tasks, and record the answer there as `unconfirmed`. Never propose a value, a target, or a data source of your own. Reading the numbers is not this skill's work: until someone says the baseline is taken, one Open Question owned by the PM says it is not.
- **Aids.** For each line in the first three groups, propose an aid with its end date (Temporary Aids).

> 舊的規則照這樣處理好了。接下來是已經在用的人（還沒上線的話，這段跳過就好）：
>
> **老使用者會碰到的改變**
> 1. 再買一次：原本「首頁 → 訂單 → 再買一次」2 步，改成「首頁 → 再買一次」1 步
> 2. 特價：原本只有文字變色，改成淡色底標籤（COL-2 換成 COL-7）
> 3. 「收藏」從底部第二個分頁移到首頁頂端
> 4. 整體外觀：從大字、寬鬆改成字小一級、資訊更密
>
> **怎麼上線？** 1. 一次全部換　2. 一個畫面一個畫面換（先換「再買一次」）　3. 先給一部分使用者（需要工程）　4. 新舊並存一段時間，可以切回舊版（需要工程）
>
> **上線前先量**「回購完成率」（成功指標第 1 列）：換版之後，舊版就量不到了。
>
> **臨時提示**：1 在訂單頁原本「再買一次」的位置留一行「再買一次移到首頁了」；2 第一次看到淡色底標籤時說明一行；3 收藏在首頁頂端第一次出現時提示一行。回購大約一個月一次，建議兩個月後拿掉。

- **Recording.** Nothing is written before the answer. After it, add `EXPERIENCE_MAP.md` › Transition from the template: the redesign date, the rollout, what to compare, Status `running`, and one row per listed line with its aid and the aid's end date (`none` for a line without an aid). Append one `DECISION_LOG.md` entry. What the PM did not answer about is written `unconfirmed`. A later redesign replaces the section; the earlier one stays in that redesign's archive.
- **When the PM declines** (「先不用」), write no Transition, add one Open Question owned by the PM that says the transition for returning users is not planned, and say once:

  > 好，先不規劃。上線前跟我說一聲，我再列一次老使用者會碰到的改變。

## Temporary Aids

An aid carries returning users across one change and then goes away. One that stays becomes clutter the new direction never chose, so every aid has an end from the day it is agreed.

- **The lightest that works,** one for each line that breaks a habit:

  | Change | Aid |
  | --- | --- |
  | An entry moved | At the old place, a short line that leads to the new one; or a one-line hint beside the new place |
  | A name changed | The earlier name beside the new title (「收藏（原『我的清單』）」) |
  | A meaning changed | One line the first time it shows, saying what it marks now |
  | Many changes on one screen | One short note on that screen that the user opens |

- **Never** a tour of the product, a dialog on launch that stands between the user and a core task, a hint that covers the primary action, or a "new" badge without an end. A hint closes with one action; its motion has the attention job and never delays the action beside it ([motion-design.md](motion-design.md)).
- **The end is a date,** the day the aid leaves the product. Suggest one that lets a returning user meet the change at least twice, from the task's Frequency in `PRODUCT_BRIEF.md` › Core Tasks, and say it is a suggestion; the PM sets it. The record holds a date, not a number of times shown: a date can be read from the documents, a count cannot.
- **Built in `build`,** under its rules, when its screen is built under the new direction or when the PM asks. Its Transition row is its record; Screens And States does not repeat it. A part that needs stored state (not showing again once closed, a count of times shown), an old route that leads to the new screen, or search that finds the old name is listed for engineering confirmation and not built.
- **Removing it.** When an aid's end date has passed and it is not removed, offer to remove it ([proactive-use.md](proactive-use.md) › Offers, row 8):

  > 訂單頁「再買一次移到首頁了」的提示 2 月 1 日就到期了，要不要現在拿掉？

  After a yes, removing it is a `build` on its screen, and its Aid ends cell reads `removed <YYYY-MM-DD>`. When every aid is removed and no earlier version is still served, set Status to `ended <YYYY-MM-DD>` and append one log entry. The section stays until a later redesign archives it.

## After A Redesign

- **Screens are not changed.** The redesign changes documents only. Once the new direction is written, name the screens that still follow the earlier one in one Open Question owned by the PM, and offer `review` against the new direction. The offer waits until the pass and People Who Already Use It are settled, and is the one offer of the reply that settles the last of them:

  > 改版的文件都記好了。現有的 5 個畫面還是舊的樣子，已列入待確認；要不要用新方向做一次健檢，排出先改哪幾個？

- **The archive is not read before UI work.** Open `product-design/archive/` only when someone asks how the product was before a redesign or how it changed across one, or to list what returning users will notice (People Who Already Use It). The decisions made before it are in `log/<YYYY>.md`, read as [project-memory.md](project-memory.md) › What To Read says.
- **Screens changed later** start from a baseline snapshot as usual ([screen-history.md](screen-history.md)); nothing about the history changes.
