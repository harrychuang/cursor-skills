# Discovery Interview

Use this in `discover` to get from a product idea to a confirmed `PRODUCT_BRIEF.md`. The `review` variant at the end is for an existing product without a brief.

## Rules

- **One question per message.** Wait for the answer before asking the next one.
- **Offer a suggested answer** with every question, drawn from what is already known: the idea as stated, existing screens, earlier answers. Label it as a suggestion so the PM can reply "好" or "OK" to accept it, or correct it. Question 13 is the exception: the feeling word has to be the PM's own, so offer the examples in the question and no suggested answer (First Impression).
- **Ask in the conversation language and in plain words.** No design jargon; when a term is needed, explain it in the same sentence.
- **Read what the PM already has.** When the PM supplies meeting notes, a client brief, or an existing specification, or the project keeps them (`openspec/`, `docs/`, a PRD), read them before the first question. Use the answers they contain and say where each came from (「從 11/20 的會議記錄」), then ask only what they leave open. Record their location in `PRODUCT_BRIEF.md` › Related Documents instead of copying feature behaviour. This is how a designer who was not in the client meeting later reads first-hand content rather than the PM's recollection.
- **Skip what is already answered.** When the conversation, an existing document, or the product itself answers a question, say which answer is being used and move on.
- **Let the PM skip.** A skipped question becomes an `unconfirmed` assumption with a row under Open Questions in `DECISION_LOG.md`.
- **Do not write documents mid-interview.** Content is written only after the PM confirms the summary.

## Before The First Question

If `DECISION_LOG.md` has no recognizable `Document Language:` line, the document language question comes first (see SKILL.md › Document Language). When the person is not known yet, the same message also asks what they are responsible for in the product, and no interview question comes before both are answered ([roles.md](roles.md) › Who Is In The Conversation):

> 開始之前先確認兩件事：設計文件要用繁體中文（建議）、英文，還是其他語言？另外，你在這個產品主要負責什麼：產品（PM）、設計、工程，還是都自己來？

## Stop Conditions

Stop interviewing and summarize when all of these hold:

1. The primary target users are known, confirmed or explicitly assumed: who they are, their context of use, their primary device, their domain expertise.
2. The product purpose is known: the problem and the outcome for the user.
3. Up to three core tasks are known.
4. How success is observed is known.
5. Questions 9–13 (brand materials, liked references, secondary users, non-goals, first impression) have each been asked once. Later steps depend on them: key colors need brand materials, research starts from the PM's references, the summary lists non-goals, and the direction starts from the first impression. The PM may skip any of them; a skipped one becomes an `unconfirmed` assumption, except question 13, where "no preference" is a complete answer.

## Question Bank

Ask in this order and skip what is answered. The example wording is for a Traditional Chinese conversation.

| # | Topic | Goal | Example wording |
| --- | --- | --- | --- |
| 1 | Primary user | A concrete person, not a market segment | 「最常用這個產品的是誰？請描述一個具體的人：做什麼工作、大概幾歲、對這個領域熟不熟。」 |
| 2 | Context of use | Where, when, how often, under what pressure | 「他們通常在什麼情況下打開它？例如通勤用手機、上班用電腦、趕在活動結束前很急、週末慢慢逛。」 |
| 3 | Primary device | Phone, desktop, tablet, or mixed | 「主要是手機、電腦，還是兩種都有？哪一種比較多？」 |
| 4 | Domain expertise | What they already know and what confuses them | 「他們對這個領域的熟悉程度？有哪些專有名詞他們不一定懂？」 |
| 5 | Problem | How they cope today and what hurts | 「沒有這個產品時，他們現在怎麼做？最麻煩的是哪一步？」 |
| 6 | Outcome | What they can do afterward | 「用了之後，他們能做到什麼以前做不到、或做得很辛苦的事？」 |
| 7 | Core tasks | At most three, with frequency | 「如果使用者只能在這個產品做三件事，是哪三件？各多久做一次？」 |
| 8 | Success | An observable sign, not a feeling | 「上線後，看到什麼現象會讓你覺得成功？例如第一次就完成結帳、客服詢問變少。」 |
| 9 | Brand materials | Design evidence for key colors and type | 「你們自己有沒有品牌色、logo、品牌規範、既有產品或 Figma？有的話給我連結或截圖。」 |
| 10 | Liked references | Direction: websites, apps, or screenshots the PM likes, competitors included | 「有沒有你喜歡、想參考的網站、App 或截圖？不限同產業，競爭對手也可以，截圖直接貼上來就好。」 Then, for each one: 「你喜歡它哪一點？例如字很大、首頁很乾淨、重要數字一眼就看到。」 |
| 11 | Secondary users | Optional | 「還有沒有第二類使用者？例如主管、客服、家人。」 |
| 12 | Non-goals | What the product will not do | 「有沒有明確不做的事？先講清楚可以避免之後功能越長越多。」 |
| 13 | First impression | Optional: the feeling the screen gives at first sight, in the PM's own words | 「使用者第一眼看到畫面，你希望他有什麼感覺？用你自己的話就好，例如沉穩、專業、溫暖、高級；沒有特別想法也可以。」 |

## Brand Materials And Liked References

Questions 9 and 10 ask for two different things; keep them apart.

- **Brand materials** are the product's own: brand colors, logo, guidelines, an existing product, Figma, and the brand's font files when the team has them. They are design evidence and decide key colors and typefaces.
- **Liked references** are someone else's websites, apps, or screenshots the PM likes. They are direction only. The follow-up 「你喜歡它哪一點？」 is part of question 10, not a new question, and it is asked for every reference: without it the reference would be copied whole.
- **Screenshots** the PM supplies are saved in `product-design/references/` with a short descriptive file name (`bank-home.png`). When the host shows an image only inside the conversation and gives no file, ask the PM to drop the file into the project or give its path, and describe the image in the table meanwhile.
- **Nothing to give** is a fine answer. Record "none" and move on; research supplies the references.

Translating liked references into borrow and not-borrow entries happens in [product-research.md](product-research.md) › Start From The PM's References; finding what on a reference produces the quality the PM likes is [reference-study.md](reference-study.md). A screenshot saved as a PNG file can be measured; an image seen only in the conversation can only be estimated.

## First Impression

Question 13 collects a feeling word. It is never rejected and never used as a reason by itself.

- Take the word as the PM says it. The one follow-up (what it has to make the user feel or do, or which product gives that feeling) and the translation into design moves belong to the direction step: [visual-craft.md](visual-craft.md) › Feeling Words Into Moves.
- A PM who uses a feeling word at any other point, in any mode, is answering this question; handle it the same way.
- "No preference" is recorded as such. Do not press, and do not supply a word on the PM's behalf.

## Summary And Confirmation

When the stop conditions are met:

1. Show a short summary in the conversation: target users, purpose, core tasks, success measures, non-goals, the brand materials and liked references with what the PM likes about each, the first-impression word when the PM gave one, and any assumptions marked as unconfirmed.
2. Ask the PM to confirm or correct it.
3. After confirmation, write `PRODUCT_BRIEF.md` from [../assets/PRODUCT_BRIEF.template.md](../assets/PRODUCT_BRIEF.template.md), copy the core tasks into `EXPERIENCE_MAP.md`, and append a `DECISION_LOG.md` entry. The first-impression word goes in that entry in the PM's own words; the direction step records its meaning and moves in `DESIGN_DIRECTION.md`.
4. Continue with research ([product-research.md](product-research.md)).

## Review Variant: Existing Product Without A Brief

`review` does not run the full interview. Infer the answers from the code and the rendered screens, then confirm with **at most three questions**, each carrying the inferred answer:

1. Target users and context: 「從畫面看，主要使用者像是＿＿，在＿＿情境使用，對嗎？」
2. Product purpose: 「這個產品主要是幫他們＿＿，對嗎？」
3. Core tasks: 「我推測最重要的三件事是＿＿、＿＿、＿＿，對嗎？」

Write what the PM confirms as `confirmed` and the rest as `unconfirmed`, then proceed with the review.
