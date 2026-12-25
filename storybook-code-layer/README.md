# Storybook Code Layer

在 Storybook 上像用 Figma 一樣選取畫面上的元件，在浮在畫布上的檢視器裡點一下數值，把它換成另一個 token，或調整 flex 容器的排列（方向、對齊、分布、換行），即時看到結果；按「套用到檔案」後寫進真實的 token 檔、元件樣式表與元件規格表，寫完自動驗證畫面與檔案一致，也可以還原。檢視器做不到的修改，可以在旁邊的對話框請 AI 做（1.3.0 起，預設關閉）：每次都要你在瀏覽器外按允許，AI 在專案的複本上工作，結果通過檢查才寫進專案，而且可以還原。

這份文件給使用檢視器的人與維護專案的人。安裝、更新、移除的操作規則（給 AI agent）在 `SKILL.md`。

## 它做什麼、不做什麼

- 數值、顏色、字級這些設計決定：只把樣式裡 `var(--…)` 引用的 token **換成另一個已經存在、型別相同的 token**；寫死的數值（`0`、`70%`、`8px`、`#000`）可以**換成一個既有的 token**（1.4.0 起）。不新增 token、不寫入任意數值，也不能把寫死的數值改成另一個寫死的數值。
- 排列方式（1.2.0 起）：flex 容器的方向、對齊、分布、換行可以從**固定的幾個選項**裡挑。這些值是 CSS 關鍵字，沒有 token 可綁，所以會直接寫進元件樣式表。`display` 本身、grid、拖曳調整大小不在範圍內。
- 切換元件的變體（1.17.0 起，選用）：選取 React 元件後，可以像 Figma 的元件屬性一樣切換它的選項（例如 `variant`）和開關（例如 `loading`、`disabled`）。先在畫面上看結果，按「套用」才把那一個值寫進程式碼，可以還原。見下方〈切換元件的變體〉。
- 請 AI 修改（1.3.0 起，選用）：用文字描述想要的修改，由你電腦上的 AI 命令列工具（預設 Claude Code）在專案的複本上完成。只接受「修改既有檔案、而且在允許範圍內」的結果，整筆匯入、可以還原；其他結果一律不進專案。見下方〈請 AI 修改〉。
- 3D 物件（1.6.0 起）：story 裡用 three.js（React Three Fiber 或直接用 three）畫的場景，物件與它的部件也可以點選，但**只能檢視、不能修改**：尺寸、位置、網格數，以及每個材質對應的色盤 token 與畫面上實際的顏色。專案不必改任何一行程式。
- 請 AI 修改 3D 物件（1.7.0 起，選用）：物件由 Blender 原始檔匯出、而且啟用了 AI 修改的專案，可以選一個物件或部件請 AI 改顏色。AI 只能改色盤裡既有顏色的色值，或讓某個部件改用另一個既有 token 的材質；Blender 在複本裡把修改套到受影響物件的 `.blend`，再跑專案自己的匯出，原始檔、模型與預覽圖整筆匯入、可以還原。見下方〈請 AI 修改〉的〈3D 物件〉。
- 換成別的物件（1.8.0 起，選用）：選一個場景裡的物件，「換成…」會在這則 story 自己用到的程式碼裡找出放它的那一行（以物件名稱寫的字串，例如 `['sheep', 0.95]`），列出其他物件的預覽圖與尺寸讓你挑。「替換」直接把那個名稱（與旁邊的大小數字）換掉；名稱換不了時，「交給 AI…」讓 AI 改放物件的程式碼，先給你看差異、按「套用」才寫入。兩種都是一筆可以還原的套用。見下方〈換成別的物件〉。
- 調整物件大小（1.10.0 起，和「換成…」一起開啟）：「大小」找出同樣的位置，程式碼把大小寫成一個數字時（例如 `['sheep', 0.95]` 的 0.95），直接改那個數字；物件保持選取，可以還原。見下方〈調整物件大小〉。
- token 與 3D 物件用同一份綁定（1.11.0 起，選用）：有 token 系統的專案也可以加 `scene.write`、`scene.swap`，在同一個 Storybook 裡選元素改 token、選 3D 物件換物件或調大小。請 AI 修改時看你選的是什麼：選元素就照 token 的規則檢查，選 3D 物件就照 3D 物件的規則。兩種修改排在同一個還原堆疊裡（最新的先還原，不分種類），AI 請求一次也只有一筆。
- 只在 `storybook dev` 存在。`storybook build` 的產物裡沒有它的任何程式。
- 介面語言是中文或英文，每個人可以在檢視器標題列的「中／EN」按鈕自己切換（1.5.0 起）。選擇記在自己的瀏覽器，不影響同專案的其他人；沒有切換過的人看專案綁定的 `locale`，沒設定時依瀏覽器語言。

## 需求

- Storybook 10 或 11，Vite 版的 framework（`@storybook/*-vite`），不使用 CSF factories（`defineMain`／`definePreview`）。1.16.0 起所有 CSS 寫入都在 Storybook 11.0.5 驗證過（改 token、宣告與別名、主題區塊、寫死的值換成 token、排列關鍵字、反向還原），和 10 一樣不再顯示警告；其他主版本會顯示 `storybook-version-unverified`（只是提醒，不擋安裝）。
- 要**修改**：設計 token 是 CSS 自訂屬性，分三層 `--<前綴>-ref-*`、`--<前綴>-sys-*`、`--<前綴>-comp-*`。兩種寫法擇一：每層一個檔，由一個入口樣式表依序 `@import`，而且 Storybook 的 preview 有載入它；或（1.12.0 起）三層都寫在同一個檔唯一的頂層 `:root` 規則裡、靠前綴分層，由 preview 或某個元件模組匯入都可以。1.13.0 起，那一條頂層規則也可以不是 `:root`，而是綁定的 `tokens.scope` 指定的選擇器（例如 `.sv-theme`）。1.14.0 起，這條規則後面可以再接主題區塊，每個主題一條規則，列在綁定的 `tokens.themes`（例如深色的 `.sv-theme.sv-theme--dark`）。元件樣式表以 `var(--…)` 引用 token；1.15.0 起也可以經過別名引用（元件樣式表裡的自訂屬性，值是一個 token 的 `var()`，例如 `--proto-accent: var(--md-sys-color-primary, #6750a4)`），別名所在的樣式表要在 `components.roots` 裡。元件的根元素有 `data-component`。兩種寫法的 ref 層都不可寫。
- 要**檢視 3D 物件**：專案的相依套件裡有 `three`。沒有 token 系統的 3D 專案會得到「只有場景」的綁定：整個工具唯讀，伺服器也沒有寫入的路徑。
- 要**請 AI 修改 3D 物件**（1.7.0 起）：綁定有 `scene`（「只有場景」，或 1.11.0 起和 `tokens` 一起）、這台電腦裝了 Blender、每個物件有一個 `.blend` 原始檔，以及一支用 Blender 背景執行的匯出腳本（`-P <腳本> -- <物件名稱>`），它會從原始檔重新產生每個物件的 `.glb`。材質名稱要是「前綴 + token 名稱 + 後綴」的形式（例如 `clay-pink`），工具才能找到某個 token 的材質。匯出讀寫的檔都要在工作區裡。
- 要**換物件**或**調整物件大小**（1.8.0、1.10.0 起）：綁定有 `scene.components`（「只有場景」，或 1.11.0 起和 `tokens` 一起）、專案自己裝了 `typescript`（工具用它解析程式碼，本身不帶解析器），而且 story 以物件清單裡的名稱字串放物件（`['sheep', 0.95]`、`{ name: 'bed', scale: 1.5 }`、`<Model name="sheep" scale={0.9} />`）。
- 要**切換元件的變體**（1.17.0 起）：綁定有 `tokens`、React 19 以上、元件用 TypeScript 寫而且在 `components.roots` 裡，專案自己裝了 `typescript`（工具從元件的型別讀出有哪些選項）。React 較舊時，檢視器會說明不支援，其他功能照常。
- 瀏覽器：Chromium 系（Chrome、Edge、Arc）。其他瀏覽器由啟動時的能力檢查決定：缺少必要功能（top-layer popover、adopted／constructable stylesheets、Web Crypto 等）時工具會停在「暫停」並說明缺哪一項，不會半套執行。Safari 與 Firefox 沒有驗證過。
- 腳本需要 Node.js 20.19 以上（以 24 驗證）。

## 安裝

請 AI 用 `$storybook-code-layer` 安裝是最簡單的方式；它會照下面的步驟做，並把需要你決定的事逐項問你。自己操作的話：

```sh
cd <cursor-skills>/storybook-code-layer

# 1. 產生專案綁定的草稿（唯讀，不寫任何檔）
node scripts/derive_binding.mjs --project-root <storybook 根目錄>

# 2. 逐項確認「Needs your confirmation」之後，把確認過的設定存成檔案，再寫入專案
node scripts/derive_binding.mjs --project-root <storybook 根目錄> --write <確認後的設定.json>

# 3. 先看計畫，再安裝
node scripts/install_code_layer.mjs --project-root <storybook 根目錄> --dry-run
node scripts/install_code_layer.mjs --project-root <storybook 根目錄>

# 4. 檢查，然後重新啟動 Storybook
node scripts/install_code_layer.mjs --project-root <storybook 根目錄> --check
```

安裝器做的事：把模板複製到 `.storybook/code-layer/`、在 `.storybook/main` 的 `addons` 陣列末尾加一個元素、必要時在 `tsconfig.json` 的 `exclude` 加 `.storybook/code-layer/**`，最後寫 `INSTALL_RECEIPT.json`。任何前置條件不符或有衝突時，一個檔都不寫；寫到一半失敗會把動過的檔全部放回去。

### 綁定推導時要你確認的事

推導腳本會列出每個值的證據。證據無法決定的項目不會自己猜：

| 項目 | 你要決定的事 |
|---|---|
| `tokens.sourceOfTruth` | token 檔同時存在兩個目錄時，哪一份是大家編輯的真相、哪一份是 dev server 提供的鏡像。方向錯了，每次套用都會把複本當成真相。 |
| `workspaceRoot`、`stateDir` | 紀錄與備份放哪裡。必須在 Storybook 根目錄之外（否則會被 dev server 提供出去），而且與被寫入的檔在同一個磁碟。建議加進 `.gitignore`。 |
| `checks` | 哪個指令在寫入前把關 token 變更。沒有檢查時，token 變更不經稽核就寫入。 |
| `postApply` | 每次套用後要不要重新產生衍生文件（例如設計系統的 HTML 文件）。 |
| `components.roots` | 找到多個含元件標記的目錄時，哪些要開放編輯。 |
| `scene.materialToken` | 3D 專案：材質名稱裡哪一段是色盤 token 的名稱。寫成正規表示式，第一個括號就是 token 名稱，例如 `^clay-(.+)$`。 |
| `scene.palette` | 3D 專案：哪個檔（與檔裡的哪一個區塊：Python dict、JS 物件或 CSS 規則）存放有名字的顏色。選錯只會顯示錯的 token，不會寫入任何東西。 |
| `scene.components` | 3D 專案：哪一份清單列出物件名稱（例如鍵是模型名稱的 JSON）。點一下會先選到這些物件，雙擊才進入部件。 |
| `scene.write` | 3D 專案（1.7.0 起）：找到每個物件的 `.blend` 與跑 Blender 的匯出腳本時才會提出，而且**不會放進綁定草稿**：只有你決定要讓 AI 修改 3D 物件、同意〈請 AI 修改〉的條件後，才和 `agent` 一起加入。要確認的是：匯出會重新產生的檔是否就是列出的那些（每個物件的 `.glb`、預覽圖，以及它會改寫的物件清單），以及匯出是否需要你自己裝的 Blender 外掛（需要的話要拿掉 `--factory-startup`）。 |

| `scene.swap` | 3D 專案（1.8.0 起）：有 `scene.components`、專案能解析 `typescript`、`src`／`app`／`stories` 裡有程式碼時才會提出，同樣**不會放進綁定草稿**：你決定要用「換成…」、同意〈換成別的物件〉的條件後才加入。`files` 是會被搜尋與修改的程式碼範圍；`preview` 是每個物件的預覽圖；`size` 指出物件清單裡尺寸的哪兩個數字是正面的寬與高（只影響大小的建議值）。沒有提出時，推導會寫出原因。 |
| `components.variants` | 1.17.0 起：有 token、React 19 以上、能解析 `typescript`，而且至少一個元件有「從幾個字串裡選一個」的屬性時才會提出，同樣**不會放進綁定草稿**：你同意〈切換元件的變體〉的條件後才加入。`files` 是會被修改的程式碼範圍。React 專案沒有提出時，推導會寫出原因。 |

推導只會提出屬於這個 Storybook 的 token 檔（在它裡面、由它的 preview 載入，或它提供的那份的同名副本）；同一個上層資料夾裡其他專案的 token 檔不會被提出。

1.12.0 起，Storybook 裡一個沒有 `@import`、在頂層 `:root` 規則裡宣告了同一前綴至少兩層 token 的樣式表，會被提出為「三層同檔」的 token 檔（排在每層一個檔的入口之後；候選不只一個時會問你）。綁定寫法是入口指向那個檔，tiers 不寫 `source`：

```json
"tokens": {
  "prefix": "lw",
  "entry": { "source": "src/tokens/lw-tokens.css" },
  "tiers": [{ "tier": "ref" }, { "tier": "sys" }, { "tier": "comp", "writable": true }],
  "readonlySources": []
}
```

沒寫 `source` 的層用入口的檔（有 `entry.mirror` 時也用它的鏡像）；有的層寫 `source`、有的不寫，綁定會被拒絕。證據會列出匯入這個檔的模組，以及 preview 有沒有載入它：只有頁面或元件匯入時，只有畫出它們的 story 能改 token，在別的 story 換 token 會顯示「token 樣式表尚未載入」。

1.13.0 起，token 檔唯一的頂層規則如果是 `:root` 以外的單一選擇器（元素名稱、class、id 組成的一個複合選擇器，例如 `.sv-theme`、`main.app-theme`），兩種寫法都會被提出；所有 token 檔都用同一個選擇器時，草稿會在 `prefix` 後面加上 `tokens.scope`，並在證據列出是哪幾個檔：

```json
"tokens": {
  "prefix": "app",
  "scope": ".app-theme",
  "entry": { "source": "src/styles/app-tokens.css" },
  "tiers": [{ "tier": "ref" }, { "tier": "sys" }, { "tier": "comp", "writable": true }],
  "readonlySources": []
}
```

沒寫 `tokens.scope` 時就是 `:root`，行為和以前一樣。有範圍時，token 從那條規則讀、也寫回那條規則：在 `.app-theme` 元素裡面的元素會顯示 token 的值、可以換 token；在所有 `.app-theme` 元素外面的元素，token 是未定義。`.a .b`、`:is(…)`、用逗號列出多個選擇器都不行，綁定會被拒絕（`config-invalid`）。每層一個檔時，各檔的第一條頂層規則不一樣就不會提出範圍，改成留一則說明。

1.14.0 起，token 檔的第一條頂層規則是範圍（或 `:root`）；後面每一條「範圍選擇器再加上 class 或 id」的規則（例如 `.app-theme.app-theme--dark`，同一個檔裡每個最多一條）都是主題區塊，草稿會照檔裡的順序列成 `tokens.themes`。名稱取規則多加的最後一個 class：開頭是範圍的 class 加 `--` 就去掉（`app-theme--dark` → `dark`），轉成小寫，重複時加 `-2`；名稱不夠清楚可以自己改：

```json
"tokens": {
  "prefix": "app",
  "scope": ".app-theme",
  "themes": [
    { "name": "dark", "selector": ".app-theme.app-theme--dark" },
    { "name": "day", "selector": ".app-theme.app-theme--day" }
  ],
  "entry": { "source": "src/styles/app-tokens.css" },
  "tiers": [{ "tier": "ref" }, { "tier": "sys" }, { "tier": "comp", "writable": true }],
  "readonlySources": []
}
```

範圍元素同時符合主題的選擇器時，那個主題就是作用中：檢視器的元素資訊列會顯示「主題：dark」，token 鏈照實際生效的區塊走。換 token 時，作用中的主題區塊有宣告這個 token，就寫進那個區塊、只有那個主題會變；沒有宣告，就寫回基本區塊，範圍選單下方會先說哪些主題會一起變。Code Layer 不會在主題區塊裡新增宣告。預覽、驗證、還原、AI 結果的檢查都用同一個區塊。只寫在主題區塊裡的 token，只能在那個主題裡換。範圍選擇器後面還有別的規則（別的選擇器、後代選擇器、`@media`）時，草稿不寫 `tokens.themes`、留一則說明，token 編輯維持停用，直到那條規則拿掉或改成主題區塊。

綁定檔 `code-layer.config.json` 歸專案所有：安裝器、更新、移除都不會改它。常用的選用鍵：

- `scene.units`：3D 尺寸後面顯示的單位，例如 `"m"`。
- `locale`：`"zh-Hant"` 或 `"en"`，是沒有在檢視器切換過語言的人看到的語言（沒設定時依瀏覽器語言）。每個人在標題列切換的選擇優先。
- `tokens.scope`（1.13.0 起）：token 規則所在的選擇器，沒寫就是 `:root`。推導會依上面的方式提出，通常不用自己寫。
- `tokens.themes`（1.14.0 起）：1 到 8 個 `{ "name", "selector" }`。名稱是小寫英文字母、數字與連字號，以字母開頭、最多 32 字；選擇器是一個由 class、id 組成的複合選擇器（前面可以有元素名稱或 `:root`），不能和範圍或別的主題相同。推導會依上面的方式提出。
- `tokens.tiers` 裡 sys 層的 `writable: true`：開放「全域 system token」範圍。預設關閉，因為改一個 system token 會影響所有用到該角色的元件。ref 層永遠不可寫。
- `governance.componentSpecsDir`：元件規格（`<元件 id>.md`，內含 `## Token Contract` 表）所在目錄。設定後，改綁 comp token 時表中對應的列會在同一筆交易裡改寫。
- `governance.proseScan: false`：關閉「仍提到舊角色名稱的文字」的搜尋。
- `postApply`：`[{ id, command, args, cwd, writes }]`，`writes` 必須在 Storybook 根目錄之外。

## 更新與移除

```sh
node scripts/install_code_layer.mjs --project-root <storybook 根目錄> --update --dry-run
node scripts/install_code_layer.mjs --project-root <storybook 根目錄> --update

node scripts/install_code_layer.mjs --project-root <storybook 根目錄> --uninstall --dry-run
node scripts/install_code_layer.mjs --project-root <storybook 根目錄> --uninstall
```

- 執行前先停掉該專案的 Storybook。Code Layer 的寫入 lock 還被持有時，更新與移除都會拒絕。
- 更新以 receipt 做三方比對：你沒動過的檔才會被更新；你改過的檔是衝突，整個更新不寫任何檔（`--force-managed` 會丟棄你對那些檔的修改，請先看清楚清單）。
- 移除只拿走安裝器放進去的東西：preset 元素、它加的 import 與 tsconfig 排除項、沒被改過的模板檔。綁定檔與紀錄、備份都保留。
- 更新或移除成功後要重新啟動 Storybook。
- 從 1.11.0 升級到 1.12.0：沒有新增的檔，綁定不用改；每層一個檔的專案行為不變。想改成三層同檔時，把三層的 `:root` 內容合進一個檔的同一個 `:root`，入口改成那個檔，tiers 拿掉 `source` 與 `mirror`。
- 從 1.12.0 升級到 1.13.0：沒有新增的檔，綁定不用改；沒寫 `tokens.scope` 的專案行為不變。token 檔寫在 `.sv-theme { … }` 這種範圍裡的專案，在綁定的 `tokens` 加上 `"scope": ".sv-theme"`（或重新跑推導比對），重新啟動 Storybook 後就能編輯；檔裡另有深色等主題區塊時，見下一項。
- 從 1.13.0 升級到 1.14.0：沒有新增的檔，綁定不用改；沒寫 `tokens.themes` 的專案行為不變。token 檔在範圍規則後面還有主題區塊（例如 `.sv-theme.sv-theme--dark`）的專案，在綁定的 `tokens` 加上 `themes`（或重新跑推導比對），重新啟動 Storybook 後就能編輯。主題區塊要寫在範圍規則後面。
- 從 1.14.0 升級到 1.15.0：沒有新增的檔，綁定不用改。帶字面預設值的 `var()` 與別名（例如原型樣式表裡的 `--proto-*` 對照區塊）重新啟動 Storybook 後就能改；別名所在的樣式表要在 `components.roots` 裡才會被索引。原本引用「沒有索引的樣式表裡的別名」的列，以前可以在「這條宣告」把別名換成 token，現在改成唯讀並說明原因。
- 從 1.15.0 升級到 1.16.0：沒有新增的檔，綁定不用改。Storybook 11 的專案不再出現「token 寫入只在 10 驗證過」的警告。同一個頁面裡，一個修改套用（或還原）之後再暫存同一個修改，現在會照常預覽，不用重新整理頁面。在 Chrome 159 上換成 `flex-start`／`flex-end` 的排列修改，回到那一頁再驗證時不會再被誤判成不一致（Chrome 159 把這兩個值讀成 `flow-start`／`flow-end`）。
- 從 1.16.0 升級到 1.16.1：沒有新增的檔，綁定不用改。`background: var(--proto-action)`、`border: 1px solid var(--proto-border)` 這種簡寫裡的別名，宣告在 `<html>` 以外的元素（例如原型的根元素）時，以前認不出是顏色而整列唯讀，現在可以改。
- 從 1.16.1 升級到 1.17.0：綁定不用改；沒加 `components.variants` 的專案行為不變，預覽頁也不會多任何程式。要切換元件的變體，重新跑推導比對，把它提出的 `components.variants` 加進綁定的 `components`，再重新啟動 Storybook。第一次選取元件時要讀專案的型別，之後會記住：60 個程式檔的專案約 1 秒，150 個元件檔的專案約 1.5 秒（各量三次的中位數，Apple Silicon），接著選其他元件約 0.06 秒。
- 重新啟動後，檢視器最下面一行會顯示新的版本（1.9.0 起），例如「Code Layer 1.9.0」。Storybook 重新啟動時頁面通常會自己重新整理；如果頁面沒有重新整理，這一行會保留原本的版本，檢視器上方會提示重新整理。

### 從 0.1.0（驗證版）升級

1. 停掉 Storybook。
2. `--update --dry-run` 看計畫；沒有 receipt、但檔案等於 0.1.0 的安裝會被接手。
3. `--update`。0.1.0 的 receipt 會換成新格式。
4. 視需要在綁定加入 `governance` 與 `postApply`（0.1.0 的綁定不需要修改就能用）。
5. 重新啟動 Storybook。之前暫存、尚未套用的變更是舊格式，檢視器會提示一次並捨棄（它們沒有寫入任何檔）。

從 1.0.0 升級到 1.1.0 只需要 `--update` 與重新啟動。1.0.0 的「設計」分頁（Storybook 面板區）由畫布上的檢視器取代，Storybook 的面板不再被自動停靠到右側。

從 1.1.0 升級到 1.2.0 同樣只需要 `--update` 與重新啟動，專案綁定不必修改。1.2.0 新增版面編輯；原本鎖住的方向、對齊、分布、換行四列，在 flex 容器上變成可以編輯。

從 1.2.0 升級到 1.3.0 也只需要 `--update` 與重新啟動。不做任何其他設定時 AI 修改不會啟用，檢視器的行為與 1.2.0 相同（標題列多一個停用中的 AI 按鈕，滑鼠停上去會說明原因）。

從 1.3.1 升級到 1.4.0 只需要 `--update` 與重新啟動，專案綁定不必修改。1.4.0 讓寫死的數值可以換成既有的 token：原本鎖住、說明「寫死的數值，沒有綁定 token」的列，在專案有這個屬性可用的 token 時變成可以點開挑選。

從 1.4.0 升級到 1.5.0 只需要 `--update` 與重新啟動，專案綁定不必修改。1.5.0 在檢視器標題列加了語言切換按鈕；為了看到另一種語言而在綁定加上 `locale` 的專案，可以把它拿掉，讓每個人自己切換。

從 1.9.0 升級到 1.10.0 只需要 `--update` 與重新啟動，專案綁定不必修改。已經加了 `scene.swap` 的專案，3D 物件面板在「換成…」上方多一段「大小」；沒有 `scene.swap` 的專案看不到任何改變。

從 1.10.0 升級到 1.11.0 只需要 `--update` 與重新啟動，專案綁定不必修改。1.11.0 讓有 `tokens` 的綁定也可以加 `scene.write`（請 AI 修改 3D 物件）與 `scene.swap`（換物件、調大小）。要在同一個 Storybook 同時改 token 和 3D 物件時，照〈請 AI 修改〉的〈3D 物件〉與〈換成別的物件〉加上這兩個鍵（推導腳本也會在有 token 的專案提出它們），重新啟動後，啟動訊息會寫成 `ready at /__code-layer (writes enabled; 3D: AI requests, object swaps)`。沒有加的專案看不到任何改變。

從 1.6.0 升級到 1.7.0 只需要 `--update` 與重新啟動，專案綁定不必修改；3D 物件仍然只能檢視，直到你在綁定加上 `scene.write` 與 `agent` 並執行啟用腳本。

從 1.3.0 升級到 1.3.1：`--update` 與重新啟動之後，已經啟用 AI 修改的電腦要再跑一次啟用腳本。1.3.1 讓 Claude Code 不再把每次的對話（含需求文字）存到 `~/.claude/projects/`，而這個參數是在啟用時寫進 runner 檔的，舊的 runner 檔不會自動更新：重跑之前，對話框會顯示「Claude Code 的設定是舊版產生的」，AI 修改暫時不能用。

## 使用

互動版的說明在 [`docs/code-layer-guide.html`](../docs/code-layer-guide.html)（用瀏覽器開啟）：可以操作的模擬檢視器、七段使用者旅程（含請 AI 修改）、每個按鈕的說明、常見問題與更新紀錄。下面是文字版的摘要。

1. 開啟任一個元件的 story，按工具列的 **Code Layer**。游標變成選取工具，畫布上出現**檢視器**。
   - 拖曳檢視器的標題列可以移到任何位置；右上角的箭頭可以收合。位置與收合狀態會記住。
   - 檢視器展開時，最下面一行是這個頁面正在執行的 Code Layer 版本（1.9.0 起），收合時不顯示。
   - 還沒拖過之前，它會自動停在不擋住元件的那一側。
   - Storybook 自己的面板（Controls 等）不會被移動或切換。
2. **選取**
   - 點一下：選到最外層的元件。
   - 雙擊，或按 Enter：進入下一層。之後在同一層點別的元素會留在這一層。
   - Shift+Enter：回上一層。Tab／Shift+Tab：同層的下一個／上一個。Esc：取消選取。
   - 按住 Cmd（Windows 為 Ctrl）點一下：直接選到最深的元素，包含收不到滑鼠事件的裝飾（例如 SVG 外框）。
   - 檢視器上方的路徑（◆ 是元件的根）與「↳」後面的內層元素也可以點；指上去時畫面會先標出那個元素。
3. **看**：檢視器分七區（版面、間距、尺寸、外觀、填色、筆畫、文字）。每一列只有圖示、數值與 token 標籤。
   - 沒有設定的屬性預設不顯示；分區標題右邊的「＋n」可以展開。
   - 鎖頭代表只供檢視，↑ 代表繼承自上層。滑鼠停在列上會說明原因。
4. **改**：點一列，旁邊會開一個浮層。
   - 最上面選套用到哪裡：**只有這裡**、**這個元件**（預設），或**整個系統**（專案有開放時；選它之前會先告訴你影響多少元件）。
   - 下面搜尋並挑另一個 token。滑過選項時畫面即時預覽，點下去才暫存。
   - 有刻度的值（圓角、間距、字級…）多一組 −／＋，一次移動一級。也可以選取該列後按 ↑／↓（Enter 暫存、Esc 取消），或左右拖曳該列的名稱。
   - **排列**（選到 flex 容器時）：版面區的方向、對齊、分布、換行四列一律顯示，還沒寫在樣式表裡的會以較淡的樣子顯示預設值。點開是幾個固定的選項，每個選項畫的是它在這個元素上的結果（例如「靠左」或「靠上」），滑過即預覽，點下去才暫存。浮層最下面一行說明會改哪條規則；還沒有宣告的屬性，會在宣告 `display` 的那條規則最後新增一行。
5. **套用**：有暫存的變更時，檢視器底部會列出它們，一筆一行。
   - 這時看到的只是預覽：只有這個瀏覽器的畫面變了，檔案還沒動。清單下方會一直顯示「預覽中 · n 項變更尚未寫入檔案」，直到你按「套用到檔案」或「捨棄」。
   - 「對照」：按住時暫時顯示原本的樣子。「捨棄」：全部取消。
   - 改了容器色而內容色沒跟著改時，該筆下方會提示對比的變化，並可以按「一起改內容色」。
   - 按「套用到檔案」後寫入 token 真相檔與鏡像、元件樣式表；規格表中對應的 Token Contract 列一併改寫。
6. **結果**：一行告訴你結果（例如「已寫入並驗證」），旁邊是「還原」。其餘可以展開：
   - 逐項結果、已同步改寫的規格列、內容色配對與對比值、套用後指令的結果。
   - **文件待同步**：工具無法確定如何改寫的地方（仍提到舊角色名稱的敘述、同一行的註解、沒有表格記載的宣告）。可以逐筆標示完成，或按「複製給 AI」把清單交給 AI 處理。
   - 「還原」把這次套用寫過的檔逐位元組放回去。套用之後檔案又被改過時不會整檔覆蓋，改為提供「只改回這次的變更」（保留其他修改）或「略過」。
7. **開發者資訊**：標題列的 `</>` 按鈕。打開後會顯示每個值來自哪個檔案的哪一行、整條 token 鏈，以及每個範圍會寫入哪裡。預設關閉，會記住。
8. **複製物件參照**：標題列的複製按鈕，或選取框標籤上的「複製參照」。貼到任何 AI 對話裡，AI 就知道你指的是哪個元素、哪些宣告與 token。
9. **請 AI 修改**（已啟用時）：選取框標籤上的「AI」，或檢視器標題列的 ✦ 按鈕。對話框開在檢視器旁（取代列的浮層），寫出你選的元素。
   - 打字描述想要的修改。Enter 送出，Shift+Enter 換行，Esc 關閉（文字會留著）；每個元素的文字分開保留。「一併送出的物件參照」可以展開看 AI 會收到什麼。
   - 送出後要在**瀏覽器外**允許：macOS 會跳出系統對話框（預設按鈕是拒絕）；無法顯示對話框時，改到執行 Storybook 的終端機看六位數確認碼，輸入在對話框裡。
   - 進行中，檢視器底部顯示狀態、經過時間與你的請求，可以取消；重新整理頁面後仍在。這段時間不能套用、還原或同步鏡像。
   - 結束時只有兩種結果：「AI 已修改專案」（列出 AI 的說明、改了哪些檔與幾行、這個元素有哪些屬性改變，旁邊是「還原」），或「專案沒有任何改變」加上每個原因（可以改用「複製物件參照」自己交給 AI）。被拒絕、取消或失敗時，你打的文字還在輸入框裡，可以修改後再送。
   - AI 需要你決定時，對話框顯示它的問題；回答後會成為新的請求，一樣要你允許。
10. **3D 物件**（1.6.0 起，專案有 three 時）：在畫 3D 場景的 story 裡，選取方式與元素相同。
    - 點一下：選到整個物件（例如兔子）。框線貼合物件在畫面上的範圍，標籤寫出寬 × 高 × 深。物件在動時框線會跟著動。
    - 雙擊：進入部件（例如耳朵）。按住 Cmd（Windows 為 Ctrl）點一下：直接選到滑鼠下的那一個網格。蓋在畫布上、收不到滑鼠事件的圖層（閃光、暗角）會被略過。
    - Shift+Enter 一路往上，最後回到畫布元素；在畫布上按 Enter 進入場景。上方路徑會從畫布接到物件與部件。
    - 檢視器列出類型、尺寸、網格與三角面數、位置／旋轉／縮放（相對於上一層），以及每個材質：色盤 token 與它的色值。story 執行時改了顏色（例如每棟房子的屋頂換色），會多一列「畫面上」的實際顏色，旁邊有警示圖示。
    - 3D 物件的列不能點開修改。沒有啟用 3D 的 AI 修改時，AI 按鈕也不會出現：要改顏色，改色盤與模型原始檔，再重新匯出。「複製物件參照」會寫出物件、尺寸與每個材質的 token 及它在色盤檔的哪一行。
    - 啟用了 3D 的 AI 修改時（1.7.0 起），選取物件或部件後，選取框標籤的「AI」與標題列的 ✦ 按鈕可以用，對話框寫出「兔子 › 鼻子」這樣的名稱。例如寫「鼻子改成紫色」。AI 完成後多了一段 Blender 的時間（狀態顯示「用 Blender 更新模型中」，可以取消）；匯入後 story 會自動重新載入，顯示新的模型。報告寫出哪些色盤顏色改了、哪個部件改用哪個 token、重新匯出了哪些物件，以及每個檔的大小變化；「還原」會把每個檔逐位元組放回去，再重新載入一次。選取畫布元素或其他一般元素時，「只有場景」的綁定會停用 AI 按鈕並說明原因；綁定同時有 `tokens` 時（1.11.0 起）按鈕照常可用，請求照 CSS 的規則處理。
11. **介面語言**：標題列的「中」或「EN」按鈕顯示目前的語言，按一下換成另一種。檢視器、選取框標籤、報告與 AI 對話框立即改變，不用重新整理；之後送出的 AI 請求，瀏覽器外的確認視窗也用這個語言。選擇記在這個瀏覽器，同一個網址與 port 上的 Storybook 共用這個選擇；清除網站資料就回到專案的預設。

### 哪些列可以改

| 情況 | 檢視器怎麼顯示 |
|---|---|
| 值是單一 `var(--token)`，或 `var()` 清單（例如 `border: var(--寬) solid var(--色)`）中的一個引用 | 可以改綁 |
| 繼承自同一個元件的祖先 | 可以改綁；改的是祖先的宣告，浮層會說明 |
| 寫死的數值（`0`、`12px`、`70%`、`#000`、單一字體），而且專案裡有這個屬性可以用的 token（1.4.0 起） | 可以換成既有的 token；列上標「未綁定」，只有「這條宣告」一個範圍，不能逐級調整，套用後就是一般的 token 列 |
| 值是單一 `var()` 加上字面預設值，例如 `var(--token, #fff)`（1.15.0 起） | 可以改綁；預設值會一起換成新 token 的值，浮層在暫存前就會說明 |
| 值引用的是別名，例如 `color: var(--proto-accent)`，而 `--proto-accent: var(--md-sys-color-primary, #6750a4)` 宣告在元素本身或祖先的元件樣式表裡（1.15.0 起） | 列上顯示真正的 token，鏈的第一環是別名；預設範圍「這個別名」改寫別名那一行（含預設值），用到這個別名的地方在每個主題都會變，浮層寫出用到幾處；也可以改 token 本身（元件 token、全域 system token，主題區塊照 1.14.0）；不提供「這條宣告」 |
| 別名的值又是另一個別名、別名寫在行內樣式或沒有索引的樣式表、預設值裡還有 `var()` | 只供檢視，並說明原因 |
| 關鍵字（`auto`、`fit-content`）、`calc()` 等運算式、以逗號或斜線分隔的值（字體清單、橢圓圓角）、專案裡沒有可用 token 的寫死數值 | 只供檢視，並說明原因 |
| flex 容器（`display: flex` 或 `inline-flex`）的方向、對齊、分布、換行 | 可以從固定選項裡挑；已有宣告就改那個關鍵字，沒有就新增一行 |
| 顯示方式（`display`）；不是 flex 容器的元素的方向、對齊、分布、換行 | 只供檢視 |
| 由 `place-items`／`place-content` 簡寫設定的對齊與分布；值不是單一關鍵字（例如 `var()`、`safe center`） | 只供檢視，並說明原因 |
| 繼承自外層的另一個元件、或元件之外的樣式表 | 只供檢視；可以跳到來源 |
| 行內樣式、SVG 屬性、`!important`、`@layer`、未納入索引的樣式表、執行中的動畫 | 只供檢視，並說明原因 |
| 工具無法確認這條宣告真的驅動這個元素（例如被別的規則蓋過） | 該範圍不提供修改 |

改綁的目標：宣告可以改綁到 system token 或自己元件的 comp token；別名改綁到和它目前那個 token 同一層的 token（別名可以引用別的元件的 comp token）；comp token 改綁到 system token；system token 改綁到 ref token。型別必須相容（顏色對顏色、尺寸對尺寸）。

排列的選項是固定的，不能輸入其他值：

| 列 | CSS 屬性 | 選項 |
|---|---|---|
| 方向 | `flex-direction` | `row`、`column`、`row-reverse`、`column-reverse` |
| 對齊 | `align-items` | `flex-start`、`center`、`flex-end`、`stretch`、`baseline` |
| 分布 | `justify-content` | `flex-start`、`center`、`flex-end`、`space-between`、`space-around`、`space-evenly` |
| 換行 | `flex-wrap` | `nowrap`、`wrap` |

- `flex-flow: column wrap` 這種簡寫可以分別改方向與換行。
- 樣式表裡原本寫的是選項以外的值（例如 `align-items: start`）時，列上照實顯示，可以改成選項裡的任何一個；還原會換回原本的值。
- 新增的那一行加在規則的最後，縮排與換行照該規則既有的寫法。規則是空的、最後一個宣告沒有分號，或裡面有巢狀規則時，不新增，該列只供檢視。
- 改的是共用的規則：同一個元件的其他變體如果沒有自己覆寫，也會跟著變。浮層會寫出是哪條規則。
- 排列的變更沒有對應的規格表，每一筆都會列進「文件待同步」，提醒更新元件規格裡描述版面的文字。

## 請 AI 修改（選用）

要同時滿足兩個條件才會啟用：

1. 專案綁定 `code-layer.config.json` 有 `"agent": { "enabled": true }`。這是專案的決定，改完要重新啟動 Storybook。
2. 這台電腦執行過啟用腳本（寫入狀態目錄的 `agent-runners.json`）。這是這台電腦的決定，之後重跑不必重啟。這個檔記錄的是這台電腦上的絕對路徑，請先確認狀態目錄已經加進 `.gitignore`，否則它會跟著專案一起被提交、分享出去。

```sh
node scripts/enable_agent.mjs --project-root <storybook 根目錄> --dry-run   # 先看會找到什麼、寫什麼
node scripts/enable_agent.mjs --project-root <storybook 根目錄>
node scripts/enable_agent.mjs --project-root <storybook 根目錄> --disable   # 停用
```

啟用腳本會找到 Node、`agent-automation` skill（有些 repo 的資料夾名稱是 `agent-automation-orchestrate`）與 Claude Code，只用 `--version` 與說明文字檢查它們，不會啟動 AI。這裡的 Claude Code 是獨立安裝的命令列工具（`claude`），而且要先登入（`claude auth login`）；VS Code 或 Cursor 的 Claude Code 擴充功能內建的那一個不算：它不在 PATH 上，路徑也會跟著擴充功能更新而改變，啟用腳本找不到它，也不要用 `--claude` 指過去。要加入 Codex 作為第二順位：`--runners claude,codex --codex-model <模型>`。`install_code_layer.mjs --check` 會多一行「AI requests」說明目前是否就緒。

Claude Code 或 Codex 自動更新版本之後，對話框會顯示「版本變了，需要重新設定」，AI 修改暫時不能用；重跑一次啟用腳本就會恢復，不必重啟 Storybook。

**你需要知道的事**

- **費用**：每次請求用的是這台電腦上 AI 命令列工具登入的帳號，也需要一些時間（依工具與請求而定）。AI 讀不到環境變數，shell 裡的 `ANTHROPIC_API_KEY` 不會被用到，看的是工具自己的登入：
  - Claude Code 用 Claude 方案（Pro、Max、Team）登入：從方案的 5 小時和每週用量扣，跟你其他的 Claude 用量共用，不另外收費。只有開了 usage credits，額度用完之後才會照 API 價格收費。
  - 用 Console 帳號或 API key 登入：照 token 計費。
  - 加入 Codex 的話：用你的 OpenAI 帳號。

  只用檢視器換 token、套用、還原，不會用到 AI。以上是 2026-12 查證的規則，來源是 Anthropic 的說明「Use the Claude Agent SDK with your Claude plan」。不會自動重試；第一個工具失敗時才會換下一個。
- **每次都要你允許**：頁面上的程式（包括 story 裡的程式碼）也能送出請求，所以允許這一步一定在瀏覽器外。系統對話框會顯示專案、元素、要用的工具、AI 可以改的檔案範圍與請求文字；60 秒沒有回應視為拒絕。確認碼只對它那一筆請求有效、只能用一次，打錯三次就作廢，3 分鐘後失效。綁定可以設 `"confirm": "off"` 跳過確認，但檢視器會在每次送出前標示「不需確認」，不建議使用。
- **AI 在複本上工作**：Storybook 把工作區（不含 `node_modules`、`.git`、建置輸出、狀態目錄與各 AI 工具的設定資料夾）複製一份給 AI。Claude Code 只拿到讀寫檔案的工具，沒有 shell，不載入任何 MCP 伺服器（你在 claude.ai 連接的 Gmail、Google Drive、Figma 等都不會出現），讀不到環境變數，也不會在 `~/.claude/projects/` 留下這次的對話紀錄；Codex 有 shell，寫入限制在它的 sandbox 與複本裡；但它會啟動你自己 Codex 設定（`~/.codex/config.toml`）裡列出的 MCP 伺服器，這些伺服器在 sandbox 之外執行。所以預設不使用 Codex；你的 Codex 設定裡有 MCP 伺服器時，加入 Codex 之前請先想清楚。
- **範圍關卡**：AI 結束後，只有「修改既有檔案、而且每個檔都在允許範圍內」的結果會被接受。允許範圍是可寫的 token 真相檔、元件根目錄下的檔案、元件規格檔（綁定的 `agent.allowedGlobs` 可以再縮小）。下列任何一項都會讓整個結果被拒絕、專案完全不變：新增或刪除檔案、改到範圍外的檔案、直接改 token 鏡像、新增或刪除 token、改完不是有效的 CSS、AI 工作期間你自己也改了同一個檔。
- **匯入是一筆可還原的套用**：通過關卡的結果和你按「套用到檔案」一樣寫入（token 真相檔與鏡像一起寫、先跑綁定的檢查、寫入前備份），可以從報告或還原堆疊還原，逐位元組放回去。AI 的修改沒有「只改回這次的變更」，套用後檔案又被改過時只能略過。
- **紀錄**：請求文字只存在狀態目錄的 `agent/<代號>/request.txt`（只有你能讀）與 AI 的複本裡（結束即刪除）；紀錄、狀態與所有回應都不含它，頁面自己在這個分頁裡記住你送出的文字。用確認碼時，終端機會印出請求文字（那是給你核對的）。最近 20 次執行的資料夾會保留。

### 3D 物件（1.7.0 起）

綁定加了 `scene.write` 時，選 3D 物件送出的 AI 請求，改的是物件的顏色與材質，不是 CSS。「只有場景」的綁定只有這一種請求；綁定同時有 `tokens` 時（1.11.0 起），選元素送出的請求照上面的範圍關卡，選 3D 物件送出的照下面的規則。除了上面的事項，還有這些：

- **AI 能改的只有兩種**：色盤區塊裡既有項目的 `#RRGGBB` 色值，以及「某個部件改用另一個既有 token 的材質」（AI 在結果裡列出，不直接改模型）。新增或刪除色盤項目、改到其他檔、名稱不存在的物件或部件、受影響的物件超過 `scene.write.maxObjects`（預設 12 個），都會讓整個結果在 Blender 執行前就被拒絕。
- **Blender 在複本裡跑兩次**：先用 Code Layer 自己的腳本改受影響物件的 `.blend`（換色、換部件的材質），再對這些物件跑專案的匯出。兩次都在背景、以 `--factory-startup --disable-autoexec` 執行，`.blend` 裡夾帶的腳本不會被執行。匯出會重新算預覽圖，每個物件大約多半分鐘；這段時間可以取消。
- **第二道關卡**：只有色盤檔、受影響物件的原始檔與輸出檔可以帶回來。其他檔被改到、原始檔改了但模型沒有重新匯出、物件清單的名稱變了，整個結果都會被拒絕，專案不變。
- **匯入與還原**：通過的檔（包括 `.blend`、`.glb`、`.png` 這些二進位檔）整筆寫入、寫入前備份，story 自動重新載入；還原時逐位元組放回並再重新載入。
- **找不到 Blender 時**（綁定同時有 `tokens`）：選元素的請求與「交給 AI…」換物件照常可用；選物件請 AI 改顏色會被拒絕，並說明找不到 Blender。
- 每次請求都會複製整個工作區；工作區有很大的資料夾（例如輸出的影片、建置好的網站）時，在綁定的 `agent.workcopy.exclude` 排除它們。

## 換成別的物件（1.8.0 起，選用）

綁定加了 `scene.swap` 時（「只有場景」，或 1.11.0 起和 `tokens` 一起），3D 物件面板最後多一段「換成…」。它會**改專案的原始碼**（不只是 token 或模型），所以加入前請先看清楚：

- **找到放物件的那一行**：工具從選取物件所在 story 的原始檔出發，沿 Vite 的模組關係只看這則 story 真的用到、而且符合 `files` 的檔案，以專案的 `typescript` 解析，列出內容等於物件名稱的字串。型別、物件的鍵、註解，以及查東西的寫法（`c.part('star')`、`kind === 'star'`、`case 'star':`）不算。找到一處就預先選好；好幾處時，若剛好一處的大小數字等於物件的縮放比例就預選它並說明原因，否則讓你選，不猜。
- **替換（A）**：按下就寫，不經瀏覽器外的確認。只換那個名稱（引號保留），有大小數字時一起換成大小欄的值。大小欄預填的建議值讓正面看到的面積相同（新大小 = 舊大小 × √(舊寬×舊高) ÷ √(新寬×新高)），只是起點，可以改。定位之後檔案被改過就拒絕。Storybook 以熱更新顯示新物件（遊戲類 story 會回到開場，和手動改程式碼一樣），選取會跟到新物件；報告裡的「還原」逐位元組放回。
- **交給 AI（B）**：需要 AI 修改已就緒，而且和其他請求一樣要你在瀏覽器外允許。AI 只能改這則 story 用到、符合 `files` 的檔案（最多 20 個），新增加刪除合計不超過 `maxLines`（預設 30）行，不能新增或刪除檔案、不能新增 import，改完必須真的用到目標物件的名稱。通過後在檢視器裡顯示差異，**按「套用」才寫入**；按「捨棄」、取消，或 30 分鐘沒有回應，都不會寫入任何東西。
- 綁定的寫法（請用推導腳本提出、你確認過的值），改完重新啟動 Storybook：

```json
"scene": { …, "swap": { "files": ["src/**/*.{ts,tsx,mjs}"], "preview": "previews/{object}.png", "size": { "key": "size", "width": 0, "height": 2 } } }
```

`preview`（png、jpg 或 webp）、`size`、`maxLines`（1–200）都是選用。1.11.0 起有 `tokens` 的綁定也可以加 `scene.swap`：換物件、調大小和 token 的套用排在同一個還原堆疊裡，最新的先還原。

## 調整物件大小（1.10.0 起，選用）

加了 `scene.swap` 的綁定，3D 物件面板在「換成…」上方多一段「大小」，不需要另外的設定。它一樣會**改專案的原始碼**：

- **位置**：和「換成…」找的是同一批地方，預選的規則也一樣（只有一處就選它；好幾處時，大小數字剛好等於物件縮放的那一處）。調完大小、還原之後，剛才選的位置會繼續選著。
- **能改的數字**：程式碼把大小寫成一個數字時才能在這裡改：陣列裡名稱後面那一個（`['sheep', 0.95]`）、物件寫法的 `scale: 0.8`、JSX 的 `scale={1.5}`。欄位預填目前的數字，可以輸入 0.01 到 100，最多保留三位小數。
- **套用**：按「套用大小」就寫，不經瀏覽器外的確認，只換那一個數字，其他字元都不動。定位之後檔案被改過就拒絕；數字沒變、超出範圍時按鈕停用並說明原因。Storybook 以熱更新顯示新的大小，選取留在同一個物件，檢視器的縮放列換成新值；報告裡的「還原」逐位元組放回。
- **改不了的情況**：位置沒有寫大小、或大小是三個軸各自的數字（`scale={[1, 2, 1]}`）時，這一段會說明不能在這裡改，請直接改程式碼（「複製物件參照」會寫出物件在哪個檔案、哪一行）。調大小沒有「交給 AI」的版本。

## 切換元件的變體（1.17.0 起，選用）

綁定加了 `components.variants` 時，選取 React 元件會多一段「變體」。它會**改專案的元件與 story 程式碼**（不只是 token 或樣式），所以加入前請先看清楚：

- **列出什麼**：離選取位置最近、在 `components.roots` 裡的元件。它自己宣告的屬性中，「從幾個字串裡選一個」的是下拉選單，布林值是開關，再加上原生的 `disabled`。文字、數字、圖示、函式不列。元件的預設值會標示「（預設）」。
- **先看再寫**：選了就顯示在畫面上，還沒有寫檔。按「取消」、選別的元件或離開 Code Layer，畫面都會恢復。套用前會寫出要改哪個檔案第幾行、前後內容，以及畫面上有幾個元件來自同一段程式碼：它們會一起變，其他用到這段程式碼的頁面也會。
- **套用**：按下就寫，不經瀏覽器外的確認，只換那一個值，其他字元都不動。查看之後檔案被改過就拒絕。寫完會確認畫面真的顯示新的值；「還原」逐位元組放回，和 token 的套用排在同一個還原堆疊裡。
- **在 story 裡**：元件由 story 的參數產生時，只改**目前這個 story** 的 `args`；`meta` 的 `args` 由其他 story 共用，不會動到。用 Controls 改過同一個參數時，要先重設 Controls。
- **只能看的值**：由程式決定的（`disabled={quantity <= minQuantity}`）、可能來自展開的（`{...props}`），以及不在 `files` 範圍裡的，會列出來並說明原因。
- 綁定的寫法（請用推導腳本提出、你確認過的值），改完重新啟動 Storybook：

```json
"components": { …, "variants": { "files": ["src/**/*.{ts,tsx}"] } }
```

以 Mini Shop 的商品選項視窗為例：選取「Add to cart」按鈕，把 `variant` 從 `text-only` 換成 `with-icons`，圖示立刻出現；按「套用」後，`ProductOptionsDialog.tsx` 只有那一個值不同。

## 安全

- 寫入入口只接受本機、同源、帶有每次啟動隨機產生的 session 的請求；區網與其他網站呼叫不到。Storybook 重新啟動後，已經開著的頁面會自己換成新的 session，不必重新整理；只有在檢視器本身的程式更新過時，才會出現「請重新整理頁面」的提示。
- 同一台機器上的程式（story 裡的程式碼、瀏覽器擴充套件、其他本機程式）能做檢視器能做的事：在封閉的可寫檔案集合內，把 `var()` 裡的 token 換成另一個既有 token；把方向、對齊、分布、換行的關鍵字換成固定清單裡的另一個；在已經宣告 flex 的規則裡新增一行這四個屬性之一；把元件樣式表某條宣告裡的一個寫死數值換成 `var(--既有 token)`（1.4.0 起，只限屬性接受的型別）；或還原你最近的套用。不能建立檔案、不能寫任意文字：請求只能指名一個既有的 token，或固定清單裡的屬性與關鍵字；換掉寫死數值時寫入的只有 `var(`、索引裡的 token 名稱與 `)`，還原時寫回的是紀錄裡原本的數值。
- 開著 ngrok、port 轉送等通道時不要啟用 Code Layer：拿到網址的人等同於本機。
- 寫入前先在候選樹上跑綁定設定的檢查；檢查失敗時任何檔都不會被動到。每次寫入都有紀錄與備份（在狀態目錄），當機後重啟會自動復原。
- 啟用 AI 修改後，同一台機器上的程式也能送出 AI 請求，但每一筆都要你在瀏覽器外允許；就算被允許，結果仍受範圍關卡限制、可以還原。允許之前請看清楚對話框裡的請求文字。

## 已知限制

- 只處理 CSS 自訂屬性形式的 token。Sass 變數、CSS-in-JS、Tailwind 類別不在範圍內。
- token 檔裡只能有一條基本的頂層規則：`:root`，或 1.13.0 起 `tokens.scope` 指定的選擇器（例如 `.sv-theme`）；1.14.0 起後面可以再接 `tokens.themes` 列出的主題區塊，每個主題最多一條。其他頂層規則（沒列在 `tokens.themes` 的選擇器、`@media` 等 at-rule、寫在基本規則前面的主題）會讓 token 編輯停用、列出問題、不寫入任何檔。改動只會寫進已經宣告這個 token 的區塊，不會在主題區塊裡新增宣告；元件規格與配對不會因為主題區塊的改動而改寫。1.15.0 起，帶字面預設值的 `var()` 與別名可以改：預設值一律換成新 token 在基本區塊解析出的值（預設值只在所有範圍元素之外才會用到，那裡沒有主題）；別名不分主題，改寫別名就是每個主題都變。別名的別名、寫在行內樣式或沒有索引的樣式表裡的別名、預設值裡還有 `var()` 的值、`border: 1px solid var(--x, #000)` 這種預設值在多個值裡的寫法，仍只供檢視。範圍只能是一個複合選擇器，不能是後代選擇器或選擇器清單。前綴不屬於任何一層的宣告不列入 token 表（`token-without-tier`）。AI 的結果改到不可寫那一層的宣告時，整筆結果被拒絕（`tier-not-writable`）。
- 支援的書寫模式：`horizontal-tb`、`vertical-rl`、`vertical-lr`（`sideways-*` 的元素整個只供檢視）。
- 追蹤看得到的樣式表是 `document.styleSheets` 裡、而且內容與原始檔一致的那些。以 `adoptedStyleSheets` 掛上的樣式、含 `@import` 或 `url()` 的元件樣式表不納入；被這類規則蓋過的列會被判為無法確認。
- 偽元素（`::before`、`::after`）與互動狀態（`:hover`、`:focus`）的樣式不能選取或編輯。
- 一次套用只在目前這個 story 上驗證畫面；其他 story 用到同一個 token 的地方不會逐一檢查（報告會列出影響的宣告數與元件數）。
- 宣告範圍的 token 清單會列出同元件所有型別相容的 comp token，包含語意不相關的（例如線寬的候選裡有間距 token）；同一刻度的排在前面。
- 規格表只在精確比對成立時改寫（唯一的 `## Token Contract` 標題、唯一一列、第二格等於舊 token）。其他情況不猜，列為文件待同步。
- 沒有驗證過：story 的 play function、loader、story 開啟的 dialog／portal、Safari、Firefox，以及 Storybook 11.0.5 以外的 11.x 小版本。
- Chrome 159 起，沒有宣告的排列列（值來自沒有索引的規則或繼承）如果是 `flex-start`／`flex-end`，選項裡不會標出目前的值（瀏覽器回報的是 `flow-start`／`flow-end`）；選擇與寫入不受影響。
- 同一個專案同時只能跑一個 Storybook。
- 切換變體只支援 React 19 以上的 TypeScript 元件，一次改一個元件的一個屬性；Vue、Svelte 等其他框架不支援。樣式只用 class 區分、沒有變體屬性的元件，沒有東西可以切換。
- 3D 物件只能透過「請 AI 修改」改顏色與部件的材質（1.7.0 起，需要 Blender 原始檔），用「換成…」換成清單裡的另一個物件（1.8.0 起），以及用「大小」改程式碼裡寫成一個數字的大小（1.10.0 起）；形狀、位置、方向、各軸不同的縮放、新增物件都不在範圍內。
- 「換成…」只找得到以物件名稱字串放的物件；名稱由變數組出來、或放在這則 story 沒有用到的檔案裡時找不到，請改用「交給 AI…」。只支援 three.js（WebGL）；Babylon.js、PlayCanvas、`<model-viewer>` 與純 WebGPU 的場景選不到，會被當成一般的 canvas 元素。
- 3D 的尺寸是幾何外框在世界座標中的大小，位置、旋轉、縮放則相對於上一層；粒子、天空、海面這類沒有名字的網格也可以選，但名稱只會是類型。
- 同名的物件出現好幾次時，以出現的順序記住是第幾個；story 重新排列物件後，重新整理可能選到同名的另一個。
- 檢視器浮在畫布上，會蓋住一部分畫面：拖到別處，或收合成標題列。
- 排列只支援 flex 容器的四個屬性。不能改 `display`（把一般區塊變成 flex、改成 grid、隱藏）、不能調整子元素的順序或個別對齊、不能拖曳調整大小與位置。
- 新增的排列宣告只有一個位置：宣告 `display` 的那條規則。要只對某個變體設定，目前要請 AI 或手動在該變體的規則裡寫。
- 寫死的數值只能換成既有的 token，不能改成另一個寫死的數值，也不能新增 token；這兩種請用「複製物件參照」或「請 AI 修改」。
- 換 token 時的「數值相同」標示只對目前的主題成立：token 在另一個主題下可能是別的值，寫死的數值不會跟著變。
- AI 修改一次只能有一筆在進行；進行中其他寫入會等它結束。
- 綁定同時有 token 與 3D 寫入時（1.11.0 起），一筆 AI 請求只處理一種選取：要同時改元素的 token 和 3D 物件，請分成兩次送出。還原堆疊不分種類，只能從最新的一筆往回還原。
- AI 的結果在匯入前只跑綁定的 token 檢查與 CSS 解析，不跑型別檢查或建置（複本沒有 `node_modules`）。改壞元件程式碼時，畫面會立刻反映，請用「還原」。
- AI 不能新增 token 或檔案；需要新 token 時，請先由人新增，再請它改綁。
- 原生確認對話框在某些啟動方式下可能不出現；這時會自動改用終端機確認碼，不會變成不需確認。
- 按「允許」後建立工作副本、AI 結束後比對副本，都在 Storybook 的伺服器上同步進行。工作區很大時（例如上萬個檔、數百 MB 的圖片與字型），這段期間 Storybook 會停住幾秒。
- 直接以訊號強制結束 Storybook（例如 `kill -9`）時，正在工作的 AI 不會被一起結束，會跑到它自己的時限為止；下次啟動 Storybook 時，這筆執行會標為中斷並清掉副本，不會寫入專案。

## 量測（試驗場 80sJP-Fable，Chrome，Apple Silicon）

| 項目 | 結果 |
|---|---|
| 選取一個元素的樣式追蹤（29 列） | 12–35 ms（7 個元件根、多次執行的範圍） |
| 按下「套用到檔案」到報告顯示「已寫入並驗證」（兩筆變更：一個 token 檔＋鏡像＋規格檔） | 約 0.5 秒（515–532 ms）；套用後指令（兩個文件產生器）另需約 0.1 秒，在背景執行 |
| 請 AI 修改：按「允許」到匯入完成（Claude Code 2.1.308，小修改，改 1～2 個檔） | 17–37 秒（2026-11-26、27 共三次真實執行；Claude Code 本身 17–33 秒，其餘是建立副本、範圍關卡與寫入） |
| 請 AI 修改：每次的用量，照 API 價格換算（Claude Code 的預設模型 Opus 5.5） | 約 US$0.16（不載入 MCP 之後）；載入 claude.ai 連接器的那一次是 US$1.74。用 Claude 方案登入時，這是從方案額度扣的量，不是另外收的錢。1.3.1 起不保存對話紀錄，用量改由 Claude 帳號的用量頁查看 |

## 紀錄與命令列

狀態目錄（綁定的 `stateDir`）裡有 `journal.jsonl`（每次套用、還原的紀錄）、`backups/`（每次寫入前的備份，保留到你清除為止）、`pending-docs.json`（尚未處理的文件待同步項目）。不需要 Storybook 也能查：

```sh
cd <storybook 根目錄>
node .storybook/code-layer/server/cli.mjs status --project .
node .storybook/code-layer/server/cli.mjs sync-mirror --project . --dry-run     # 改成 --apply 才會寫入
node .storybook/code-layer/server/cli.mjs undo --project . --apply-id <套用代號>   # 代號在報告與 status 的還原堆疊裡
node .storybook/code-layer/server/cli.mjs recover --project .
```

`sync-mirror`（含 `--dry-run`）、`undo`、`recover` 與 dev server 用同一把 lock：Storybook 執行中它們會回報「locked」而不做事，請用檢視器，或先停掉 Storybook。`status` 隨時可以執行。

## 開發（維護這個 skill 的人）

```sh
# 模板 → 已安裝副本（單向；目的地被人改過時拒絕）。不要直接改 .storybook/code-layer/
node scripts/dev_sync.mjs --project <storybook 根目錄>

# 模板有任何變動後都要重建清單，否則安裝器的每個模式都會拒絕
node scripts/build_template_manifest.mjs

# 單元測試（CODE_LAYER_TEST_PROJECT 用來解析 Vite 與 PostCSS；CODE_LAYER_LAB_CONFIG 為選用，會多跑對真實專案的唯讀檢查）
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node --test 'test/*.test.mjs'

# 對執行中的 Storybook（預設 http://localhost:6006）：API 與瀏覽器（Chrome DevTools Protocol，真實輸入）
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node test/run_live_api.mjs
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node test/run_core_loop_browser.mjs --stage all

# 3D 檢視（唯讀；專案需有 three 與 scene 綁定）：一個單一物件的 story，加上選用的整個場景 story
CODE_LAYER_SCENE_URL=http://localhost:6006 CODE_LAYER_SCENE_STORY=<story id> CODE_LAYER_SCENE_WORLD=<story id> node test/run_scene_browser.mjs [--shots <資料夾>]

# AI 對話框（假的 AI 執行工具與測試用確認替身，不花費額度）：先 --setup，依它印出的變數重啟 Storybook；測完 --teardown，再正常重啟
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node test/run_agent_browser.mjs --setup
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node test/run_agent_browser.mjs --log <Storybook 的 log 檔>
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node test/run_agent_browser.mjs --teardown

# 換成別的物件（請用專案的複本：會真的寫入再還原；假的 AI 與確認替身，不花費額度）：先 --setup，依它印出的變數重啟 Storybook；測完 --teardown
CODE_LAYER_TEST_PROJECT=<複本> CODE_LAYER_SCENE_PROJECT=<複本> node test/run_scene_swap_browser.mjs --setup
CODE_LAYER_TEST_PROJECT=<複本> CODE_LAYER_SCENE_PROJECT=<複本> CODE_LAYER_SCENE_URL=http://localhost:<port> node test/run_scene_swap_browser.mjs [--shots <資料夾>]
CODE_LAYER_TEST_PROJECT=<複本> CODE_LAYER_SCENE_PROJECT=<複本> node test/run_scene_swap_browser.mjs --teardown

# 調整物件大小（請用專案的複本，綁定要有 scene.swap：會真的寫入再還原；不需要 AI，也不需要 --setup）
CODE_LAYER_SCENE_PROJECT=<複本> CODE_LAYER_SCENE_URL=http://localhost:<port> node test/run_scene_resize_browser.mjs [--shots <資料夾>]

# token 與 3D 用同一份綁定（1.11.0 起；請用專案的複本，綁定要有 tokens、scene.swap 與 agent：會真的寫入再還原；不送出 AI 請求）
# 選用：CODE_LAYER_COMBINED_OTHER_STORY（沒載入 token 檔的 story）、CODE_LAYER_COMBINED_SCOPE 與 CODE_LAYER_COMBINED_OUTSIDE（1.13.0：範圍外的元素看到 token 未定義）
# 選用：CODE_LAYER_COMBINED_THEME_CLASS（1.14.0：在範圍元素加上這個 class 就是主題 CODE_LAYER_COMBINED_THEME；檢查元素資訊列、寫進主題區塊、寫回基本區塊；sys 層要可寫，其餘變數見腳本開頭）
# 選用：CODE_LAYER_COMBINED_ALIAS_ELEMENT、_ALIAS_OTHER、_ALIAS_CHAINED（1.15.0：經過別名的列、改寫別名與預設值、深色時經過別名寫主題區塊、別名的別名唯讀；其餘變數見腳本開頭）
# 選用：CODE_LAYER_COMBINED_LITERAL、CODE_LAYER_COMBINED_FLEX（1.16.0：寫死的顏色換成 token、換排列關鍵字、新增一行排列宣告，樣式表是 CODE_LAYER_COMBINED_EDITS_FILE）；同一個頁面裡套用並還原後再暫存同一個修改（B21）、手動改檔後反向還原（B22）一律執行
CODE_LAYER_COMBINED_PROJECT=<複本> CODE_LAYER_COMBINED_URL=http://localhost:<port> node test/run_combined_browser.mjs [--shots <資料夾>]

# 切換元件的變體（1.17.0 起；請用 Mini Shop 範例的複本，綁定要有 components.variants：會真的寫入再還原；不需要 AI）
CODE_LAYER_VARIANTS_PROJECT=<複本> CODE_LAYER_VARIANTS_URL=http://localhost:<port> node test/run_variants_browser.mjs [--shots <資料夾>]

# build 產物不含 Code Layer（執行前先停掉 dev server）
CODE_LAYER_TEST_PROJECT=<storybook 根目錄> node test/run_build_check.mjs
```

瀏覽器測試會對真實專案套用並還原變更；每一項結束時、以及整個腳本結束時都會確認沒有留下未還原的套用。發行新版時把 `template/code-layer/package.json` 的版本號、`template/TEMPLATE_MANIFEST.json` 與 `template/KNOWN_MANIFESTS.json`（歷來版本的檔案雜湊，供升級時辨認舊版檔案）一起更新。

**使用者看得到的功能或介面文字有變動時，同一次修改要更新 `docs/code-layer-guide.html`**（repo 根目錄的 `docs/`）。它是這個工具唯一的使用說明，不另開新文件。檔案開頭的註解列出要改的地方：版本與日期、更新紀錄、使用者旅程（`JOURNEYS`）、介面導覽（`FIGURES`）、模擬器的介面文字（`L.zh`／`L.en`，要與 `shared/messages.*.ts` 一致）。它是可以直接開啟的完整 HTML；註解中的兩個標記之間是發佈成網頁時使用的內容。
