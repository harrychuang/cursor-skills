## Context

上游與本機在不同時間點分開。各 skill 的共同基準用檔案雜湊比對找出：uiux-director 為 5cb8ae0、design-system-extractor 為 c7a999b、ds-to-storybook 為 ee2e1a9、storybook-product-prototype 為 f8adb66、frontend-product-implementation 為 ce56542、storybook-code-layer 為 ab1e3ef。上游目標版本是 cf509c2。

## Goals / Non-Goals

In scope：上述六個 skill 的檔案、它們的測試，以及 docs/ 下 uiux-director 與 Code Layer 的說明頁。
Out of scope：design-system-governance、anti-ai-style、ui-visual-parity、已安裝的副本、git commit 與 push、上游的 openspec 與評估情境。

## Decisions

### 三方合併，先換名稱再合併

先把基準版和上游版的 skill 名稱、來源說明換成本機的，再與本機版做三方合併，只剩真正的內容衝突。替代方案是整包覆蓋後補回本機修改，但容易漏掉本機功能，所以不採用。

### 保留本機行為

保留 extractor 的 Naming Order、ds-to-storybook 依欄名讀表格、uiux-director 的影片與舊故事指令、Code Layer 依登入方式說明計費。上游 uiux-director 的 write-block 會不經詢問就寫入專案指令檔，因此不帶入。

### 範本以上游中性版為底

兩邊都做過中性化。上游版另外修正了鎖定檔、缺少的 token、淺色主題選擇器與 importer 檢查，所以以它為底，再補回本機指南頁專用的 token。範本裡的 openspec 紀錄不帶入。

### 規則前移後補回本機規則

採用上游的 SKILL.md 版面，再把本機獨有的規則放進對應段落；標記之前的內容不超過 19,000 字元。

## Implementation Contract

- 觀察得到的行為：`audit_storybook_gates.mjs --strict` 在 done 元件缺必要紀錄時以非零結束碼結束；`next_component.mjs` 只印下一個元件的資料；`reading-list.mjs build-small` 印出短清單；`project-memory.mjs skills` 列出登記檔的內容與問題；Code Layer 範本版本為 1.11.0；Figma export addon 版本為 0.15.0。
- 失敗情況：登記檔有問題的項目不採用，其他項目照常；專案沒有登記檔時行為與現在相同。
- 驗收：六個 skill 的測試全部通過，包含本機原有的測試；範本能安裝並建置 Storybook；帶入的檔案掃描不到公司名稱、上游 skill 名稱與投資類範例。

## Risks / Trade-offs

- [合併後漏掉本機修改] → 保留並執行本機原有測試，再比對本機相對基準的每個修改。
- [範本變動大] → 實際安裝一份並執行檢查與建置。
- [3D 測試需要 Blender 或瀏覽器] → 環境缺少工具時，列為未驗證，不當成通過。
