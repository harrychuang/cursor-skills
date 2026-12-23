# Design Direction（設計方向）

## Direction Summary（方向摘要）

像一張不用算的領息通知：先回答領了多少，其餘安靜地排在後面。

| Item | Answer |
| --- | --- |
| Design concept | 一張不用自己算的領息通知，最大的字永遠是領到的錢 |
| Chosen from | PM 在對話中選定 |
| Confirmed | 2026-11-03, PM (Ann) |
| Themes | light only，PM 決定先不做深色 |
| Designer check | none: the team has no designer |

## Reference Screen（基準畫面）

| Item | Value |
| --- | --- |
| At rest | none yet |
| Open | none yet |
| Source | none yet |
| Viewport | 390 × 844 |
| Stands in | none |

Confirmation: confirmed

## Concept And Signature（設計概念與識別元素）

| Item | Answer | Confirmation |
| --- | --- | --- |
| Design concept | 一張不用自己算的領息通知，最大的字永遠是領到的錢 | confirmed |

### Intended Feel（想要的感覺）

| Word | Meaning for this audience | Moves | Reason |
| --- | --- | --- | --- |
| 安心 | 看一眼就知道，不必擔心算錯 | 一個大數字；其餘 16px；中性色為主；動作短、不彈跳 | 使用者是新手，睡前看一兩分鐘 |

### Signature Elements（識別元素）

| Signature element | Appears | Never appears | Source or audience reason | Confirmation |
| --- | --- | --- | --- | --- |
| 領到的錢是畫面上唯一的 40px 數字，單位用小字接在後面 | 首頁、持股、個股 | 底部面板、設定、空狀態 | 核心任務就是「領了多少」 | confirmed |

## Design Principles（設計原則）

How to choose when these documents give no answer. In priority order: when two disagree, the one listed first wins.

| # | Principle | Chooses … over … | Audience, task, or evidence reason | Decides, for example | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 1 | 先說領多少，再說為什麼 | 先給金額，放棄同時呈現完整計算過程 | 核心任務 1、2 都是問金額 | 個股頁先放每股配息，除息日放下面 | confirmed |
| 2 | 用他們會說的話 | 白話用詞，放棄專業而精簡的術語 | 使用者不熟悉殖利率、除權息 | 寫「入帳日」，不寫「股利發放日」 | confirmed |
| 3 | 寧可少一個，不要多一個 | 每個畫面少放一個東西，放棄一次看完所有資訊 | 一次只看一兩分鐘 | 首頁不放大盤指數 | confirmed |

## Design Decisions（設計決定）

| # | Decision | Answer | Source or audience reason | Confirmation |
| --- | --- | --- | --- | --- |
| 1 | Genre | 個人紀錄工具：打開看數字，偶爾往下看明細 | 核心任務 | confirmed |
| 2 | Content | 三到十檔股票；最長的名稱「元大台灣高息低波」；最少是一檔都沒有 | 使用者描述 | confirmed |
| 3 | Hierarchy | 領到的錢領頭，股票清單第二 | 核心任務 1 | confirmed |
| 4 | Density | See Density Profile | | confirmed |
| 5 | Type | See Material Design 3 Token Plan › Typescale | | confirmed |
| 6 | Color roles | See Material Design 3 Token Plan › System Color Roles | | confirmed |
| 7 | Surface | See Material Design 3 Token Plan › Surface And Elevation | | confirmed |
| 8 | Motion | See Material Design 3 Token Plan › Motion | | confirmed |

## Density Profile（密度）

| Item | Answer |
| --- | --- |
| Density level | regular |
| Audience or task reason | 新手只有三到十檔，不需要塞滿；但第一眼要看得到三檔以上 |
| Confirmation | confirmed |

| Value | Setting | Material Design 3 term | Audience or task reason | Confirmation |
| --- | --- | --- | --- | --- |
| Spacing scale | 4 / 8 / 12 / 16 / 24 / 32px | `--md-sys-space-1` 到 `--md-sys-space-6` | 4px 為單位 | confirmed |
| Gap between related elements | 8 到 16px | `--md-sys-space-2` 到 `--md-sys-space-4` | 同一檔的資料靠在一起 | confirmed |
| Gap between sections | 24px | `--md-sys-space-5` | 分得出區塊 | confirmed |
| Body text size / line height | 16px / 26px | body | 睡前看手機也清楚 | confirmed |
| Maximum content width | full width | — | 只做手機 | confirmed |
| Primary items visible in first viewport | 至少 3 檔，390 × 844 | — | 一眼看到主要持股 | confirmed |
| Layout margins | 16px | `--md-sys-space-4` | 手機 | confirmed |

## Material Design 3 Token Plan（Material Design 3 token 規劃）

| Item | Answer |
| --- | --- |
| Token system in the target | MD3 (`--md-*`): `css/tokens.css` |
| Naming | `--md-ref-*` / `--md-sys-*` / `--md-comp-*` |
| Figma naming | no Figma file |
| Palette source | PM 指定主色，其餘手動推導，2026-11-03 |

### Key Colors（關鍵色）

| Key color | Value | Source or audience reason | Confirmation |
| --- | --- | --- | --- |
| primary | #0f5c52 | PM 選定：深綠讓人安心，也不會和漲跌的紅綠搞混 | confirmed |
| secondary | derived from primary | | confirmed |
| tertiary | not used | | confirmed |
| error | #b3261e | M3 預設 | confirmed |

### System Color Roles（系統色彩角色）

| Role | Light value or alias | Dark value or alias | Meaning in this product | Confirmation |
| --- | --- | --- | --- | --- |
| primary | `var(--md-ref-palette-primary-40)` | — | 唯一的動作色：主要按鈕、目前所在的頁籤；不用在數字上 | confirmed |
| on-primary | #ffffff | — | 主要按鈕上的字 | confirmed |
| surface | `var(--md-ref-palette-neutral-99)` | — | 頁面 | confirmed |
| surface-container | `var(--md-ref-palette-neutral-95)` | — | 底部面板、按下的列 | confirmed |
| on-surface | `var(--md-ref-palette-neutral-10)` | — | 主要文字 | confirmed |
| on-surface-variant | `var(--md-ref-palette-neutral-40)` | — | 次要文字 | confirmed |
| outline-variant | `var(--md-ref-palette-neutral-85)` | — | 清單分隔線 | confirmed |
| error | `var(--md-ref-palette-error-40)` | — | 只用在錯誤與刪除 | confirmed |
| scrim | `rgb(27 31 30 / 32%)` | — | 底部面板打開時，後面頁面變暗 | confirmed |

### Extension Roles（延伸角色）

| Role | Value or alias | Domain meaning | Source | Confirmation |
| --- | --- | --- | --- | --- |
| price-rise | `var(--md-ref-palette-rise-40)` | 上漲 | 台股慣例 | confirmed |
| price-fall | `var(--md-ref-palette-fall-40)` | 下跌 | 台股慣例 | confirmed |

### Typescale（字級）

| Item | Answer | Source or reason | Confirmation |
| --- | --- | --- | --- |
| Plain role face | 系統黑體：PingFang TC、Noto Sans TC | 不用下載，手機上最清楚 | confirmed |
| Figure face | 同上，等寬數字 | 金額要對得齊 | confirmed |
| Weights in use | 400 內文；600 標題、大數字、按鈕 | 兩種就夠 | confirmed |
| Font stacks | `--md-sys-typescale-plain-font` | | confirmed |
| Delivery | system faces only | | confirmed |

| Typescale role | Used for | Size / line height | Confirmation |
| --- | --- | --- | --- |
| display | 領到的錢 | 40px / 48px | confirmed |
| title | 畫面標題 | 20px / 28px | confirmed |
| body | 內文、股票名稱、按鈕 | 16px / 26px | confirmed |
| label | 代號、股數、入帳月份 | 13px / 20px | confirmed |

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character | 大數字是內文的 2.5 倍；只用兩種字重 | 一眼看到領多少 | confirmed |

### Shape（形狀）

| Shape step | Used for | Confirmation |
| --- | --- | --- |
| corner-small 8px | 按鈕 | confirmed |
| corner-large 20px | 底部面板上緣 | confirmed |

### Surface And Elevation（表面與高度）

| Level | Separation method | Surface role or elevation level | Confirmation |
| --- | --- | --- | --- |
| Page regions | 間距 | surface | confirmed |
| Sections | 24px 間距與標題 | surface | confirmed |
| Items in a list | 1px 分隔線 | outline-variant | confirmed |
| Layers above the page | 表面色加上變暗的背景 | surface-container、scrim | confirmed |

### State Layers（狀態層）

| State | Opacity | Confirmation |
| --- | --- | --- |
| hover | 8 | confirmed |
| pressed | 10 | confirmed |

### Motion（動效）

| Item | Answer | Audience or task reason | Confirmation |
| --- | --- | --- | --- |
| Character: tempo | 100 / 200 / 300ms（`short2` / `short4` / `medium2`） | 看一兩分鐘就走，不拖時間 | confirmed |
| Character: easing | standard，不彈跳 | 安心 | confirmed |
| Character: travel | 面板從邊緣完整滑入，其餘原地變化 | 看得出從哪裡來 | confirmed |
| Character: choreography | 一次只動一個東西 | 新手不分心 | confirmed |
| Signature motion | none | | confirmed |
| Never animates | 金額、清單排序 | 數字不能讓人懷疑看錯 | confirmed |

| Motion token | Value | Used for | Confirmation |
| --- | --- | --- | --- |
| `--md-sys-motion-duration-short2` | 100ms | 按下回饋 | confirmed |
| `--md-sys-motion-duration-short4` | 200ms | 面板離開 | confirmed |
| `--md-sys-motion-duration-medium2` | 300ms | 面板進入 | confirmed |
| `--md-sys-motion-easing-standard` | cubic-bezier(0.2, 0, 0, 1) | 原地變化 | confirmed |
| `--md-sys-motion-easing-decelerate` | cubic-bezier(0, 0, 0, 1) | 進入 | confirmed |
| `--md-sys-motion-easing-accelerate` | cubic-bezier(0.3, 0, 1, 1) | 離開 | confirmed |

| Change | Job | What moves | Duration and easing token | With reduce-motion | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 底部面板打開 | continuity | 面板從下緣滑上來，背景變暗 | `medium2`, `decelerate` | 直接出現 | confirmed |
| 底部面板關閉 | continuity | 面板滑回下緣 | `short4`, `accelerate` | 直接消失 | confirmed |
| 按下按鈕或清單列 | feedback | 底色加深 | `short2`, `standard` | 不變 | confirmed |

## Not Doing（不做）

- 不用卡片包住每一檔股票：用分隔線，畫面比較安靜。
- 不放漸層與裝飾插圖。
