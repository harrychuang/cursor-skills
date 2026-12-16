## Context

「請 AI 修改」的每一次請求，是 Code Layer 的 Storybook 伺服器透過 agent-automation 的 run-task.mjs 啟動 runner file 記錄的命令列工具；預設是 Claude Code，參數包含 restricted 模式與 -p。run-task.mjs 只把基本環境變數（PATH、HOME、USER、SHELL、TMPDIR、LANG 等）傳給工具，啟用腳本寫入的 inheritEnv 是空的。restricted 模式不讀使用者、專案與本機設定檔，只有 managed settings 和 --settings 仍然生效。結果是：Claude Code 一定用它自己登入的帳號（macOS 存在 Keychain），shell 裡的 ANTHROPIC_API_KEY、設定檔裡的 apiKeyHelper 都不會被用到。

Anthropic 的規則（2026-12-01 查證，support 文章「Use the Claude Agent SDK with your Claude plan」2026-10-30 版）：用 Claude 方案登入時，claude -p 與 Agent SDK 仍從方案的用量上限扣；原本預計 2026-06-15 另外計算的改動已暫停。另一篇 support 文章說明 usage credits：開啟後，額度用完的部分照 API 價格收費。

在 Harry 的電腦上，用 runner 的環境變數執行 Claude Code 的登入狀態查詢，結果是 claude.ai 登入、Pro 方案。VS Code／Cursor 的 Claude Code 擴充功能只在終端機設定 CLAUDE_CODE_SSE_PORT，不把內建的 claude 加進 PATH，也不安裝獨立的命令列工具；它的路徑含版本號，幾天內就更新了四次。

現在的文件：SKILL.md 第 6 節要 AI 說「start a paid command line tool … uses their own account」；README「你需要知道的事」只寫「使用你自己帳號的額度」，量測表寫「每次的費用 US$0.16」；docs/code-layer-guide.html 的 FAQ「要花錢嗎？」回答「會」。

## Goals / Non-Goals

**Goals:**

- 啟用前，AI 依使用者實際的登入方式，說清楚每次請求用哪個帳號、會不會另外收費。
- 只裝了編輯器擴充功能的人，在啟用時知道要另外裝命令列工具，而且 AI 不會用一個下次更新就失效的路徑來「修好」它。
- README 與使用指南對費用和所需工具的說法，跟 SKILL.md 一致。

**Non-Goals:**

- 不改 template 的程式碼與介面字串（messages.zh-Hant.ts、messages.en.ts 的 agent.cost、確認視窗的 cost 文字），template 版本維持 1.4.0。
- 不改 enable_agent.mjs 找命令列工具的邏輯，也不改 agent-automation。
- 不同步上游 skills repo，不更新 ~/.claude/skills 等安裝副本。
- 不處理課程講義（已在 change 之外改好）。

## Decisions

### 依實際登入方式說明計費

同一個 skill 會被 Pro、Max、Team 的使用者，也會被用 Console 帳號或 API key 的使用者安裝。一律說「付費」會嚇到方案使用者，一律說「不另外收費」對 Console 使用者是錯的。所以 SKILL.md 要 AI 先查登入方式，再說對應的那一種：Claude 方案（從 5 小時和每週用量扣、跟其他 Claude 用量共用、不另外收費；開了 usage credits 才會在額度用完後照 API 價格收費）、Console 或 API key（照 token 計費）、Codex（用 OpenAI 帳號）。另外一律說明：只用檢視器換 token、套用、還原，都不會啟動 AI。

考慮過的做法：維持「用你自己的帳號」這種籠統說法（就是現在的問題）；讓 enable_agent.mjs 輸出登入方式（要改腳本與測試，超出這次只改文件的範圍）。

### 用 runner 的環境查登入狀態

使用者的 shell 可能有 ANTHROPIC_API_KEY 或其他 runner 不會傳的變數，直接查登入狀態，看到的可能跟 runner 實際用的不同。所以查詢要用跟 runner 一樣的環境：在 macOS 與 Linux 用 env -i，只放 PATH、HOME、USER、SHELL、TMPDIR、LANG，執行啟用腳本找到的那個 claude 的 auth status --text。只轉述登入方式與方案，不念出 email 和組織名稱。查詢指令失敗或不存在（舊版）時，改為說明三種情況，請使用者自己確認。在 Windows 上沒有 env -i，照一般方式查；結果顯示的是環境變數裡的 API key 時，說明 runner 不會用那個變數。

### 標註查證日期與來源

Anthropic 寫的是「目前」暫停，規則可能再變。SKILL.md 寫出查證日期（2026-12-01）與 support 文章名稱，要 AI 在規則看起來不同時以那篇文章為準；README 與使用指南寫出查證的年月。

### 不讓啟用腳本使用擴充功能內建的 claude

擴充功能內建的 claude 在 ~/.cursor/extensions 或 ~/.vscode/extensions 底下、路徑含版本號；runner file 記錄絕對路徑與版本，擴充功能一更新就會變成 runner-missing 或 runner-version-changed。所以 SKILL.md 寫明：啟用腳本回報找不到 Claude Code 時，說明原因、不要用 --claude 指向擴充功能的資料夾，提議安裝獨立的命令列工具並用 claude auth login 登入，裝好後先 dry run 再重跑啟用腳本。

考慮過的做法：讓 candidatePaths 也找擴充功能的資料夾（每次更新都會失效，而且是腳本行為的改動，不在這次範圍）。

### 文件改說用量而不是費用

README 的 US$0.16 是 Claude Code 照 API 價格換算的值；對方案使用者，這是從額度扣的量，不是帳單上的錢。保留這個數字當作大小的參考（對 API key 使用者也還有用），但標成「照 API 價格換算的用量」，並註明用方案登入時是從額度扣。使用指南的 FAQ「要花錢嗎？」改成先說用哪個帳號，再說三種情況，不再無條件回答「會」。兩份文件都補上：需要獨立的 Claude Code 命令列工具並登入，編輯器擴充功能內建的不算。

### 介面字串這次不改

檢視器的「費用算在你自己的帳號」和確認視窗的「會使用你自己帳號的額度」說的是「算在誰的帳號」，沒有說會另外收錢，跟新的說法不衝突。改它們要升 template 版本、重建 TEMPLATE_MANIFEST.json、更新 KNOWN_MANIFESTS.json 和使用指南裡內嵌的字串副本，成本跟好處不成比例，留到下一次 template 改版。

## Implementation Contract

- **行為**：使用者請 AI 啟用「請 AI 修改」時，照 SKILL.md 做的 AI 會（1）用 runner 的環境查 Claude Code 的登入狀態；（2）說明這台電腦的情況屬於哪一種計費，只提登入方式和方案；（3）說明檢視器的操作不會用到 AI；（4）提到這條規則的查證日期。啟用腳本回報找不到 Claude Code 時，AI 說明編輯器擴充功能內建的 claude 不會被用到，提議安裝獨立的命令列工具並登入，不會把 --claude 指向擴充功能的資料夾。
- **文件**：README「你需要知道的事」的費用條目、啟用腳本段落的需求說明、量測表的 AI 費用列；使用指南 FAQ 的「要花錢嗎？」與「看不到 AI 按鈕，或按鈕是灰的？」。
- **失敗時**：登入狀態查不到（指令不存在或失敗）→ 說明三種情況並請使用者確認；沒有登入 → 請使用者先登入，再查一次才繼續啟用。
- **驗收**：SKILL.md 不再出現 paid command line tool；README 不再出現「每次的費用」；使用指南的 FAQ 答案不再以「會。」開頭，且以 python3 的 html.parser 解析沒有錯誤；三份文件的三種計費情況、查證日期與「需要獨立命令列工具」說法一致；git diff 只動到這三個檔與這個 change 的資料夾，storybook-code-layer/template 底下沒有任何變更。
- **範圍**：只改 storybook-code-layer/SKILL.md、storybook-code-layer/README.md、docs/code-layer-guide.html。template、scripts、test、agent-automation、上游 repo、安裝副本都不在範圍內。

## Risks / Trade-offs

- [Anthropic 恢復另外計費或改變方案額度] → 文件寫了查證日期與來源；SKILL.md 要 AI 以 support 文章為準。課程講義的同一段也要一起改。
- [auth status 的輸出格式改變] → 只要求轉述登入方式與方案；查不到時退回說明三種情況。
- [只改文件、沒有測試覆蓋] → 驗收用 grep 與 html.parser 檢查；行為由 SKILL.md 指示，無法自動測。
- [介面字串仍說「費用算在你自己的帳號」] → 說法沒有錯，只是不夠細；記在 Open Questions，下次 template 改版處理。

## Migration Plan

只有文件，不需要遷移。已安裝的專案不受影響；使用者下載新版 skill 後，下一次啟用時就會照新的說明。要退回時 revert 這三個檔即可。

## Open Questions

- 下一次 template 改版時，是否把檢視器的 agent.cost 與確認視窗的 cost 字串改成「用量算在這台電腦上 AI 工具登入的帳號」。
