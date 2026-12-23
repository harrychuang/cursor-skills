# Experience Map（體驗地圖）

## Navigation Model（導覽模型）

| Item | Answer | Confirmation |
| --- | --- | --- |
| Entry screen | 首頁 | confirmed |
| Pattern | bottom tabs | confirmed |
| Top-level items | 首頁、持股 | confirmed |
| Top-level item limit | 5 | confirmed |

## Depth Thresholds（層級上限）

| Tier | Default maximum steps | This product | Reason for override | Confirmation |
| --- | --- | --- | --- | --- |
| core | 2 | 2 | | confirmed |
| secondary | 3 | 3 | | confirmed |
| occasional | no limit | no limit | | confirmed |

## Core Tasks（核心任務）

| # | Task | Entry point | Counted path from entry screen | Current steps | Target steps | Result | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 看這個月會領到多少 | 首頁 | 首頁（大數字直接可見） | 0 | 2 | pass | confirmed |
| 2 | 看每一檔已經領了多少 | 持股 | 首頁 → 點「持股」 | 1 | 2 | pass | confirmed |

## Feature Registry（功能清單）

| Feature | Tier | Status | Entry location | Depth | Added | Last change | Notes | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 本月配息 | core | active | 首頁大數字 | 0 | 2026-11-05 | 2026-11-05: 建立 | | confirmed |
| 自選股 | secondary | active | 首頁清單 | 0 | 2026-11-05 | 2026-11-05: 建立 | | confirmed |
| 持股領息 | core | active | 底部「持股」 | 1 | 2026-11-06 | 2026-11-06: 建立 | | confirmed |
| 個股配息資料 | secondary | active | 點任一檔股票 | 1 | 2026-11-07 | 2026-11-07: 建立 | | confirmed |

## Screens And States（畫面與狀態）

| Screen | Title (matches its entry label) | Way back or out | Empty state next step | Loading | Error state next step | Success next step | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 首頁 | 自選股 | 頂層 | 加入第一檔 | none needed | none needed | 點一檔看配息資料 | confirmed |
| 持股 | 持股 | 頂層 | 加入第一檔 | none needed | none needed | 點一檔看配息資料 | confirmed |
| 個股 | 股票名稱與代號 | 左上角返回 | none needed | none needed | none needed | 返回 | confirmed |
