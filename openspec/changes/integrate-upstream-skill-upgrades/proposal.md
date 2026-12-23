## Why

上游 skills repo 到 2026-12-23 為止有一批更新，本機對應的 skill 還沒有。最需要處理的是長任務中規則會消失：上游實測，Claude Code 壓縮對話後每個 skill 只留開頭 20,000 字元，而本機 extractor 的 Gates 從第 37,411 字元、ds-to-storybook 的 Gates 從第 59,028 字元才開始。另外 Figma export addon 停在 0.9.0、Code Layer 停在 1.4.0、UI Flow 還是舊版檢視器。

本機有自己的修改（Naming Order、依欄名讀表格、中性範本、AI 計費說明、影片輸出），上游檔案也帶有不能放進公開 repo 的字樣，所以不能整包覆蓋。

## What Changes

- extractor 與 ds-to-storybook 的 SKILL.md 把必守規則移到開頭，細節拆到 references；ds-to-storybook 新增完成檢查與續跑摘要腳本，重跑規劃腳本時保留人工紀錄。
- uiux-director 新增小修改用的短清單 `build-small`，以及專案自己的 skill 登記檔 `product-design/SKILLS.md`。
- storybook-product-prototype 更新到上游現行版：UI Flow 畫布、留言釘點、自動排版、Vue 範本、交接驗證。
- ds-to-storybook 內附範本改以上游中性版為底，與 prototype 共用同一份 Inspector；Figma export addon 更新到 0.15.0，importer 一起更新。
- frontend-product-implementation 補上上游的交接驗證內容與腳本。
- storybook-code-layer 更新到 1.11.0：中英切換、3D 物件檢視與修改。
- 所有帶入的檔案改用本機 skill 名稱、指向 harrychuang/cursor-skills，投資類範例改成 Mini Shop。

## Non-Goals

- 不帶入上游 uiux-director 未經詢問就寫入 AGENTS.md 與 CLAUDE.md 的行為。
- 不改 design-system-governance、anti-ai-style、ui-visual-parity。
- 不帶入上游的 openspec 紀錄、評估情境與安裝程式。
- 不 commit、不 push，也不更新使用者家目錄裡已安裝的 skill。

## Capabilities

### New Capabilities

- `skill-instruction-durability`: 兩個設計系統 skill 的必守規則在對話壓縮後仍看得到，或會被重讀。
- `storybook-build-gates`: ds-to-storybook 的元件完成檢查、續跑摘要與 queue 紀錄保留。
- `upstream-skill-integration`: 上游更新併入時保留本機行為，並維持公開 repo 的內容中性。

### Modified Capabilities

- `director-lifecycle`: 新增小修改短清單與專案 skill 登記。

## Impact

- Affected specs: skill-instruction-durability、storybook-build-gates、upstream-skill-integration（新增）、director-lifecycle（修改）
- Affected code:
  - Modified:
    - design-system-extractor/
    - ds-to-storybook/
    - uiux-director/
    - storybook-product-prototype/
    - frontend-product-implementation/
    - storybook-code-layer/
    - docs/uiux-director-guide.html、docs/code-layer-guide.html
  - New:
    - design-system-extractor/references/post-checkpoint-passes.md
    - ds-to-storybook/scripts/audit_storybook_gates.mjs
    - ds-to-storybook/scripts/next_component.mjs
    - uiux-director/references/skill-registry.md
    - uiux-director/assets/SKILLS.template.md
  - Removed:
    - ds-to-storybook/storybook-template/scripts/build-figma-plugin.mjs
