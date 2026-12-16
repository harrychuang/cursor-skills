## Why

storybook-code-layer 的「請 AI 修改」會在使用者的電腦上用 Claude Code（claude -p）執行每一次請求，但說明文件沒有講清楚三件事：用的是哪個帳號、會不會另外收費、需要裝什麼工具。SKILL.md 要 AI 在啟用前說「會啟動付費的命令列工具」，README 的量測表寫「每次的費用 US$0.16」，使用指南的 FAQ「要花錢嗎？」回答「會」，使用者很容易以為每次請求都另外收錢。

實際的情況（2026-12-01 查證）：

- runner 只把 PATH、HOME 這類基本環境變數傳給 Claude Code，shell 裡的 ANTHROPIC_API_KEY 傳不進去；runner 用的 restricted 模式也不讀使用者設定檔，設定裡的 apiKeyHelper 不會生效。所以 Claude Code 一定用它自己登入的帳號。
- 用 Claude 方案（Pro、Max、Team）登入時，claude -p 從方案的 5 小時和每週用量扣，跟其他 Claude 用量共用，不另外收費。Anthropic 原本預計 2026-06-15 把 claude -p 和 Agent SDK 改成另外計算，當天宣布暫停，support 文章 15036540 的 2026-10-30 版仍寫「still draw from your subscription limits」。只有使用者開了 usage credits，額度用完之後才會照 API 價格收費。
- VS Code 和 Cursor 的 Claude Code 擴充功能把 claude 放在擴充功能自己的資料夾裡，不加進 PATH；啟用腳本只找 PATH、~/.local/bin、/opt/homebrew/bin、/usr/local/bin，所以只裝了擴充功能的人會在啟用時得到 runner-missing，文件沒有說明要另外裝命令列工具。

課程講義的補充教材已經改成這個說法，skill 自己的文件要跟著一致。

## What Changes

- `storybook-code-layer/SKILL.md` 第 6 節「AI requests」：
  - 啟用前要說明的第一點改寫：每次請求在這台電腦上執行 AI 命令列工具、用它登入的帳號、需要一些時間；再依登入方式說明計費（Claude 方案從 5 小時和每週用量扣、不另外收費，開了 usage credits 才會在額度用完後照 API 價格收費；Console 帳號或 API key 照 token 計費；Codex 用使用者的 OpenAI 帳號）；只用檢視器不會啟動 AI。
  - 說明之前，先在只有 runner 基本環境變數的環境下查 Claude Code 的登入狀態，確認是哪一種，只轉述登入方式和方案，不念出 email 或組織名稱。
  - 寫明這條計費規則的查證日期與來源，Anthropic 若改變規則要更新。
  - 新增：啟用腳本回報找不到 Claude Code 時，說明編輯器擴充功能內建的 claude 不會被使用、不要用 --claude 指向擴充功能的資料夾，提議安裝獨立的命令列工具並登入，再重跑啟用腳本。
- `storybook-code-layer/README.md`：「你需要知道的事」的「費用」改成同樣的說法；啟用腳本的段落補上需要獨立的 Claude Code 命令列工具；量測表「每次的費用」列改成照 API 價格換算的用量，並註明用方案登入時是從額度扣，不是另外收錢。
- `docs/code-layer-guide.html`：FAQ「要花錢嗎？」改寫，不再回答「會」；「看不到 AI 按鈕，或按鈕是灰的？」補上要先裝好並登入 Claude Code 命令列工具。

## Capabilities

### New Capabilities

- `code-layer-ai-request-disclosure`：啟用「請 AI 修改」之前，skill 依實際的登入方式說明每次請求用哪個帳號、怎麼計費；找不到 Claude Code 命令列工具時的處理；README 與使用指南對費用和所需工具的說法。

### Modified Capabilities

(none)

## Impact

- Affected specs: code-layer-ai-request-disclosure（新增）
- Affected code:
  - New: (none)
  - Modified:
    - storybook-code-layer/SKILL.md
    - storybook-code-layer/README.md
    - docs/code-layer-guide.html
  - Removed: (none)
- template（storybook-code-layer/template/）不變，版本維持 1.4.0，TEMPLATE_MANIFEST.json 不用重建；已安裝的專案不受影響。
- 不修改上游 skills repo，也不修改 ~/.claude/skills、~/.codex/skills 等安裝副本。
