# Component Guide

<!--
Written by uiux-director into the target project's product-design/ folder once the project has a component library and the documents exist (uiux-director/references/component-library.md › Learning The Library).
- This guide is how this product uses its library. The library itself (Storybook stories, the component catalog, the specification documents) stays the record of what each component is: link to it, never copy its props tables, token contracts, or anatomy.
- The three lines under the title are read by the status script. `Library fingerprint:` is copied from `component-library.mjs scan`; when a fresh scan prints another value, the guide is behind.
- Components: one row per component the product uses or may use. Level is always `component`. Story is the Storybook title, as the story file's `title:` gives it. Use for and Not for come from the catalog or the specification when they say it; otherwise they are derived from source and usages, and the row is `unconfirmed`. Used on names screens as EXPERIENCE_MAP.md › Screens And States names them.
- Recipes: how this product builds one composite, module, screen, or feature (Level `composite`, `module`, `screen`, or `feature`). Made of lists the parts in reading order with the variant or prop that matters. IDs are REC- and a number, never reused. A recipe whose rule changes is retired, with the new row's ID as the reason. Twenty rows at most: merge or retire one before adding the twenty-first.
- Gaps: a component or variant a screen needed and the library lacks. Each goes through the design-system-governance Composition Gate; Workaround says which existing component stands in until then.
- Removed: components that left the library, with the date and what replaced them. Rows are never deleted.
- Source and Confirmation follow DESIGN_CONVENTIONS.md: who said it or where it was seen, with the date; `confirmed`, `unconfirmed`, or `confirmed (designer)`.
- Headings, table headers, and enumerated values stay in English. When the Document Language is not English, append the translation of a heading in full-width parentheses. Write the cells in the document language.
- The rows below are sample content for a small online shop. Replace all of them.
-->

Library: <Storybook 8 at .storybook/ · 42 story files · catalog src/storybook/componentCatalog.ts · run: npm run storybook>
Library fingerprint: <value printed by component-library.mjs scan>
Scanned: <YYYY-MM-DD>

## Components

| Component | Level | Story | Use for | Not for | Variants that matter | Used on | Source | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Button | component | Components/Actions/Button | 每個區塊唯一的主要動作用 filled；次要動作用 tonal | 列表內的文字連結（用 TextLink） | `variant`: filled, tonal, text · `size`: md, lg | 購物車、結帳 | catalog, 2026-12-09 | confirmed |
| PriceTag | component | Components/Data Display/Price Tag | 商品價格，特價時顯示原價刪除線 | 小計、總計（用 SummaryRow） | `sale` | 商品列表、購物車 | derived from source and 3 usages, 2026-12-09 | unconfirmed |

## Recipes

| ID | Builds | Level | Made of | Rules | Example | Source | Confirmation | Since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| REC-1 | 購物車商品列 | composite | ProductThumb(size=sm) + Text(title-medium) + PriceTag(sale when discounted) + QuantityStepper | 名稱最多兩行；特價時原價加刪除線 | 購物車 `src/pages/cart/CartItem.tsx` | observed on 購物車、結帳, 2026-12-09 | unconfirmed | 2026-12-09 |
| REC-2 | 購物車摘要 | module | SummaryRow(小計) + FreeShippingBar + Button(filled, lg) | 免運差額在按鈕上方；按鈕固定在底部 | 購物車 | PM in the conversation, 2026-12-09 | confirmed | 2026-12-09 |

## Gaps

| Needed for | What is missing | Workaround | Owner | Since |
| --- | --- | --- | --- | --- |
| 使用優惠券 | CouponCard 沒有「已過期」狀態 | 用 Chip(disabled) 標示 | design | 2026-12-09 |

## Removed

| Component | Removed | Replaced by |
| --- | --- | --- |

## Retired Recipes

| ID | Recipe | Retired | Reason |
| --- | --- | --- | --- |
