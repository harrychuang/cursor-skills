## Context

Code Layer 是裝進 Vite 版 Storybook 的開發用 addon：瀏覽器端選取元素、預覽，伺服器端（`template/code-layer/server`）驗證後寫檔，所有寫入進同一份 journal，可依序還原。

最接近的前例是「換 3D 物件」（`scene.swap`，`server/scene-swap.mjs`）：伺服器從 story 檔順著 Vite 模組圖找到程式碼裡的字串，用專案自己的 `typescript` 解析，只替換一段文字，並檢查檔案雜湊和語法。這次沿用同樣的安全做法，但 3D 物件是靠名稱搜尋位置，變體則必須知道「畫面上這一個元件」是哪一處 JSX 產生的。

提案前在 Mini Shop 的暫存副本做過可行性測試（Storybook 10.4.1、React 19.2.6、TypeScript 6.0.3、Vite 8.0.14），以下數字皆為**實測**：

| 要確認的事 | 結果 |
| --- | --- |
| 從型別讀出選項 | 正確讀出 `Button` 的 `variant: with-icons / text-only` 和 3 個開關、`QuantityButton` 的 `variant: minus / plus`。首次 1045 ms，第二次 599 ms（4 個元件檔、共載入 201 個檔案） |
| 不寫檔就預覽 | React 開發版的 `overrideProps` 可即時換 `variant` 和 `disabled`，並能還原；只改 DOM 的 `data-variant` 不夠，因為子元素也不同 |
| 找到程式碼位置 | React 19 的 `_debugStack` 加上 Vite source map，準確對到 `ProductOptionsDialog.tsx` 裡的那一個 `<Button … variant="text-only" />` |
| 由 `args` 產生的 story | 堆疊裡沒有專案檔案，因此位置要改看 story 的 `args` |

限制：這個 repo 是公開的，範例一律用 Mini Shop；上游版本目前是 1.16.0，之後匯入上游更新時要保留本機的修改。

## Goals / Non-Goals

**Goals:**

- 選取元件後能看到、預覽、套用、還原它的文字選項與開關屬性。
- 寫入的安全程度與現有功能相同：先說明影響、只改一個值、檔案變了就拒絕、可逐位元組還原。
- 沒有 `components.variants` 設定的專案完全不受影響。

**Non-Goals:**

- React 18 以下、Vue、Svelte、非 Vite 的 Storybook：第一版只說明不支援。
- 數字、自由文字、圖示節點、函式等其他屬性。
- 修改元件本身：不新增變體、不改元件的預設值或型別。
- 新增、刪除或更換元件。
- 修改 `meta` 的共用 `args`：會影響整組 story，第一版只寫目前這個 story。
- 由程式決定的值（例如 `disabled={quantity <= minQuantity}`）：只顯示原因，不改寫運算式。
- 只有 class、沒有元件屬性的畫面。
- 取代 Storybook Controls。
- 沒有 `tokens` 的綁定（純 3D 專案）。

## Decisions

### 選項由伺服器從 TypeScript 型別讀取

用專案自己的 `typescript` 建立型別檢查器，讀元件的 props 型別。列出兩種屬性：每個成員都是字串的聯集（`undefined` 不算），以及 `boolean`。只列元件自己宣告的屬性，加上原生的 `disabled`；其他繼承自 HTML 的屬性不列，否則清單會被 `hidden`、`draggable` 之類淹沒。瀏覽器送來的選項一律由伺服器重新比對。

結果依檔案內容快取，任何相關檔案變更才重算。

其他做法：讀 Storybook 的 `argTypes`，但它只涵蓋 story 的主元件，也可能被手動改寫；讓使用者在綁定裡手寫清單，但會和程式碼脫節。

### 用 React 開發工具掛鉤取得元件與預覽

preset 的 `previewHead` 放入一小段程式，在 React 載入前加入 `__REACT_DEVTOOLS_GLOBAL_HOOK__`，記下 renderer。掛鉤已存在（react-refresh 或 React DevTools）時只包住 `inject`，不取代，作法與 `runtime/scene/capture.ts` 對 three.js 的處理相同。只在開發模式且綁定有 `components.variants` 時放入。

瀏覽器不知道元件來自哪個檔案，因此從選取的 DOM 元素往上收集最多 10 個元件（由近到遠），連同名稱、呼叫位置和 `memoizedProps` 裡的字串與布林值一起送出；伺服器用型別檢查器追到宣告檔，選第一個位於 `components.roots` 內的元件。要改外層元件時，使用者改選外層元素。預覽用 `overrideProps` 一次送出合併後的完整 props：實測連續兩次個別呼叫會讓第一次的結果遺失。父元件重新渲染會清掉預覽，因此要偵測並重新套用。

其他做法：用 Storybook 的 `updateArgs`，但只能改主元件；先寫檔再靠熱更新看結果，但每次試選項都會動到檔案。

### 位置由呼叫堆疊與 source map 決定

瀏覽器送出 `_debugStack` 第一個專案檔案的網址、行、欄。伺服器只接受自己模組圖裡的模組，以該模組的 source map（Node 內建 `node:module` 的 `SourceMap`）換算成原始位置，再用 `typescript` 找出該處的 JSX 元素。必須同時符合以下條件才算找到：檔案在 `components.variants.files` 範圍內、標籤名稱等於選取的元件、程式碼裡的字面值等於畫面上的值（兩邊都沒有設定也算相符，此時顯示元件預設值）。任何一項不符就回報找不到，不猜測。

其他做法：在建置時替每個 JSX 加上位置標記，但會改變專案的渲染結果；用元件名稱搜尋，但同一檔常有多個相同元件。

### Story 的 args 只寫目前這個 story

堆疊沒有專案檔案，或找到的 JSX 用 `{...args}` 展開 story 的參數且後面沒有明寫該屬性時，位置就是 story 的 `args`。Story 以索引裡的 `exportName` 找到，支援 `export const X: Story = { … }` 和 `meta.story({ … })`。該 story 已寫這個值就替換；沒寫就加在它的 `args` 最後，沒有 `args` 就建立一個。值來自 `meta` 時也只加到這個 story，所以其他 story 不變。

如果使用者正用 Controls 改著同一個參數，畫面值與檔案不同，套用按鈕停用並請使用者先重設 Controls。

### 一次只替換或加入一個值

| 目前寫法 | 選新值後 |
| --- | --- |
| `variant="a"`、`variant={"a"}`、`variant={'a'}` | 只換字串內容，保留引號與大括號 |
| 沒寫 `variant` | 在最後一個屬性後加入 `variant="b"` |
| `disabled`、`disabled={true}` | 關閉：`disabled={false}` |
| `disabled={false}` | 開啟：`disabled` |
| 沒寫 `disabled` | 開啟：在最後加入 `disabled`；關閉：沒有變更 |
| `variant={cond ? "a" : "b"}`、變數、函式呼叫 | 只能檢視 |
| 屬性後面有 `{...rest}` 這類展開，或沒寫該屬性但有這類展開 | 只能檢視，因為值可能來自展開 |

寫入後重新解析檔案，語法錯誤數不得增加。每次套用只含一個元件的一個屬性，不與 token 草稿合併，讓還原和說明都單純。

### 寫檔與還原共用同一套機制

把 `scene-engine.mjs` 的單一檔案寫入流程抽成 `server/place-writer.mjs`，3D 換物件與變體共用。變體寫入由 token 引擎負責，檔案角色為 `variant-source`，journal 的 `source` 為 `variant`；沿用現有的佇列、AI 執行鎖、唯讀狀態、備份與中斷復原。因此第一版要求綁定有 `tokens`。

其他做法：另開一個引擎，但會多一份佇列與鎖，現有合併引擎就是為了避免這件事。

### 預設關閉，由綁定開啟

綁定新增 `components.variants: { "files": ["src/**/*.{ts,tsx}"] }`，1 到 20 個專案內的樣式。`derive_binding.mjs` 在專案有 React 19、`typescript`、`tokens`，且至少一個元件有可列出的屬性時提出建議，仍由使用者確認才寫入。

### 實作時的調整

實作與實測後，以下幾點和原本的設計不同；和本文其他段落衝突時，以這一段為準。

- **掛鉤要守住位置**：Storybook 的預覽頁會在後面用外層視窗的掛鉤覆蓋 `__REACT_DEVTOOLS_GLOBAL_HOOK__`，只加入一次會收不到 React。因此改成攔截這個屬性，在新換上的掛鉤上疊一層自己的，外層共用的那一份不變。
- **新增錯誤代碼 `variant-place-outdated`（409）**：熱更新後，元件帶的行號可能屬於舊版程式碼。瀏覽器改從父元件最新一次渲染取得位置；伺服器比對頁面執行的版本與檔案內容，確定過期時回這個代碼，並提供「重新載入預覽」。套用時遇到則回 `stale-file`。版本以內容比對，不只看時間，因為一次存檔可能送出兩次更新。
- **請求與回應**：`inspect` 與 `apply` 都送 `storyFile` 與 `candidates`；story 以正規化後的匯出名稱比對，不用索引的 `exportName`。回應的每個屬性多了 `changes`，列出每個選項寫入前後的文字，套用前就能顯示。
- **`variant-not-found` 改成屬性層級**：單一屬性對不到來源時，該屬性停用並說明原因，其他屬性仍可使用。
- **型別讀取時間**（各三次的中位數，Apple Silicon）：60 個程式檔的專案 0.94 秒，約 150 個元件檔的專案 1.5 秒，低於 3 秒門檻，不需要改載入方式。

## Implementation Contract

**使用者看到的行為**

- 選取 `ProductOptionsDialog` 裡的 `Button`：檢視器顯示「變體」區塊，標題為 `Button`，`variant` 是下拉選單（目前 `text-only`），`loading`、`showLeadingIcon`、`showTrailingIcon`、`disabled` 是開關。
- 改成 `with-icons`：畫面立即出現圖示，檔案不變；區塊顯示將修改的檔案、行數、前後內容，以及會一起改變的元件數。
- 「套用」後檔案只有那一個值不同；「還原」後檔案逐位元組恢復。
- 換選其他元件、按「取消」或離開 Code Layer，未套用的預覽會消失。

**伺服器介面**（只在綁定有 `components.variants` 時註冊，沿用現有的 session 檢查）

- `POST /variants/inspect`
  - 請求：`{ storyId, candidates: [{ component, frame: { url, line, column } | null, values }] }`，由近到遠，1 到 10 個
  - 回應：`{ ok, component, props: [{ name, kind: "options" | "boolean", options?, defaultValue, value, place: { file, line, before, kind: "jsx" | "story-args" } | null, blocked: <code> | null }], fileHash }`
- `POST /variants/apply`
  - 請求：`{ storyId, component, frame, values, prop, to, fileHash }`
  - 回應：`{ ok, applyId, file, line, before, after }`

`values` 是畫面上目前的字串與布林屬性值，只用來核對，不會寫入檔案。選取的元件不在 `components.roots` 內時，`inspect` 回傳 `component: null`，檢視器不顯示區塊。

**錯誤與唯讀原因**

| 代碼 | 情況 | 結果 |
| --- | --- | --- |
| `variant-needs-typescript` | 專案沒有 `typescript` | 409，區塊說明原因 |
| `variant-react-unsupported` | 沒有 `_debugStack` 或 `overrideProps` | 只在瀏覽器端顯示，不送請求 |
| `variant-not-found` | 對不到唯一位置，或標籤、值不符 | 422，不寫檔 |
| `variant-target-invalid` | 屬性或選項不在型別裡 | 422，不寫檔 |
| `variant-syntax` | 寫入後語法錯誤增加 | 422，不寫檔 |
| `stale-file` | 檔案在查看後變動 | 沿用現有代碼，不寫檔 |
| `value-expression`、`value-spread`、`outside-files` | 屬性層級的唯讀原因 | 屬性照列，控制項停用並附說明 |

**套用後驗證**：熱更新後重新讀取該元件的屬性值。等於新值就回報成功；15 秒內沒有等於新值就說明檔案已寫入但畫面未更新，並保留還原按鈕。

**驗收**

- 單元測試涵蓋型別讀取、位置換算、上表每一種寫法、每一個錯誤代碼、還原後位元組相同。
- 既有測試全數通過；沒有 `components.variants` 的綁定，`/variants/*` 回傳 404，預覽頁沒有新增的 head 程式。
- Mini Shop 暫存副本的瀏覽器檢查通過（見任務）。

**範圍內**：上述介面、檢視器區塊、綁定設定與建議、中英文訊息、文件、版本 1.17.0。
**範圍外**：Non-Goals 所列項目、AI 請求流程、使用者既有專案的更新、課程講義與影片。

## Risks / Trade-offs

- [`previewHead` 未必早於 react-refresh 執行；測試時是放在 `preview-head.html`，尚未用 preset 測過] → 掛鉤設計成先後都能加入；任務 1.2 先用 preset 實測，不成立就先停下回報，不往下做。
- [`_debugStack` 和 `overrideProps` 是 React 開發版內部功能，未來可能改變] → 使用前先檢查是否存在，沒有就顯示不支援，其他功能照常。
- [型別檢查在大型專案較慢；目前只測過 4 個元件檔] → 只在第一次選取元件時執行並快取，等待時顯示讀取中。任務 4.2 會量測較大專案；若首次超過 3 秒（暫定門檻），改為只載入選取元件的檔案。
- [熱更新後，畫面上的舊元素可能仍帶著舊行號] → 伺服器核對標籤名稱與目前值，不符就拒絕；同檔案雜湊不同也拒絕。
- [同一處 JSX 產生多個元件，使用者以為只改一個] → 以相同位置計算畫面上的數量，套用前說明；其他頁面也用到這個檔案時，無法算出確切數量，只說明檔案名稱。
- [寫死 `variant` 後，畫面不再跟著元件預設值走] → 介面標示「預設值」，選回預設值也會明寫出來。
- [上游也可能發布自己的 1.17.0] → README 註明這是本機功能；匯入上游時比對內容，不只比版本號。
