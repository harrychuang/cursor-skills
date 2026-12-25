## Why

Code Layer 目前能改 token、寫死的數值、flex 排列和 3D 物件，但不能把畫面上的 `<Button variant="with-icons">` 換成 `"text-only"`。設計師在 Figma 裡習慣直接切換元件屬性；在 Storybook 只能用 Controls 看效果，不會寫回程式碼，而且 Controls 只管得到 story 的主元件，管不到畫面裡的其他元件。

## What Changes

- 選取元件後，檢視器多一個「變體」區塊，列出該元件的文字選項屬性（下拉選單）和開關屬性（switch），並顯示目前的值。
- 改選項時先在畫面上預覽，不寫檔；按「套用」才寫回程式碼，一次套用是一筆可還原的紀錄，與現有的還原紀錄共用。
- 寫回的位置有兩種：畫面程式碼裡使用元件的那一處 JSX，或 story 自己的 `args`。
- 改不了的屬性照樣列出，並說明原因（例如值由程式決定）。
- 同一處程式碼在畫面上產生多個元件時，套用前先說明會一起改變幾個。
- 綁定新增選用設定 `components.variants`；沒有設定的專案行為完全不變。`derive_binding.mjs` 會在適合的專案提出建議，由使用者確認後才加入。
- 第一版支援 React 19、Vite、TypeScript 元件。
- template 版本升為 1.17.0，並更新使用說明。

## Capabilities

### New Capabilities

- `code-layer-component-variants`: 在 Code Layer 檢視器列出、預覽、寫回與還原 React 元件的變體屬性

### Modified Capabilities

(none)

## Impact

- Affected specs: `code-layer-component-variants`（新增）
- Affected code:
  - New:
    - storybook-code-layer/template/code-layer/server/component-props.mjs
    - storybook-code-layer/template/code-layer/server/component-variants.mjs
    - storybook-code-layer/template/code-layer/server/place-writer.mjs
    - storybook-code-layer/template/code-layer/runtime/react-props.ts
    - storybook-code-layer/template/code-layer/manager/variants.ts
    - storybook-code-layer/template/code-layer/manager/components/VariantSection.tsx
    - storybook-code-layer/test/test_component_props.test.mjs
    - storybook-code-layer/test/test_component_variants.test.mjs
    - storybook-code-layer/test/run_variants_browser.mjs
  - Modified:
    - storybook-code-layer/template/code-layer/preset.js
    - storybook-code-layer/template/code-layer/package.json
    - storybook-code-layer/template/code-layer/server/config.mjs
    - storybook-code-layer/template/code-layer/server/plugin.mjs
    - storybook-code-layer/template/code-layer/server/write-routes.mjs
    - storybook-code-layer/template/code-layer/server/scene-engine.mjs
    - storybook-code-layer/template/code-layer/server/transaction.mjs
    - storybook-code-layer/template/code-layer/runtime/index.ts
    - storybook-code-layer/template/code-layer/manager/Inspector.tsx
    - storybook-code-layer/template/code-layer/shared/api-contract.mjs
    - storybook-code-layer/template/code-layer/shared/protocol.ts
    - storybook-code-layer/template/code-layer/shared/messages.zh-Hant.ts
    - storybook-code-layer/template/code-layer/shared/messages.en.ts
    - storybook-code-layer/scripts/derive_binding.mjs
    - storybook-code-layer/SKILL.md
    - storybook-code-layer/README.md
    - docs/code-layer-guide.html
  - Removed: (none)
- Dependencies: 不新增套件；沿用專案自己的 `typescript` 和 Node 內建模組
