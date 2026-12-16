## 1. SKILL.md 的啟用說明

- [x] 1.1 依「Billing explanation follows the runner's sign-in」與「Billing rule carries its source and date」（設計：依實際登入方式說明計費、用 runner 的環境查登入狀態、標註查證日期與來源），改寫 `storybook-code-layer/SKILL.md` 第 6 節「Before enabling, tell the person…」的第一點：AI 先在只有 PATH、HOME、USER、SHELL、TMPDIR、LANG 的環境下，執行啟用腳本找到的 claude 的 auth status（文字輸出），只轉述登入方式與方案；再依登入方式說明三種計費情況（Claude 方案從 5 小時和每週用量扣、不另外收費，開了 usage credits 才在額度用完後照 API 價格收費；Console 或 API key 照 token 計費；Codex 用 OpenAI 帳號），以及檢視器的操作不會啟動 AI；沒有登入時先請使用者用 claude auth login 登入、再查一次才寫 runner file；查詢失敗時說明三種情況；寫出 2026-12-01 查證與 support 文章「Use the Claude Agent SDK with your Claude plan」，文章說法不同時以文章為準。驗收：grep 找不到 paid command line tool；內容檢查 spec 這兩個 requirement 的八個 scenario 都有對應的指示。
- [x] 1.2 依「Missing Claude Code command line tool」（設計：不讓啟用腳本使用擴充功能內建的 claude），在 `storybook-code-layer/SKILL.md` 第 6 節啟用腳本的說明之後加一段：啟用腳本回報 runner-missing（Claude Code）時，說明 VS Code／Cursor 擴充功能內建的 claude 放在擴充功能資料夾、不在 PATH、每次更新路徑都會變，所以不會被使用；不要用 --claude 指向擴充功能的資料夾；提議安裝獨立的 Claude Code 命令列工具並用 claude auth login 登入，裝好後先 dry run 再正式執行啟用腳本。驗收：內容檢查兩個 scenario 的行為都寫進去，且文字明確禁止 --claude 指向 extensions 資料夾。

## 2. README

- [x] 2.1 [P] 依「Documentation describes usage, not a per-request charge」與「Billing rule carries its source and date」（設計：文件改說用量而不是費用），更新 `storybook-code-layer/README.md`：「你需要知道的事」的費用條目改成用量的說法（用哪個帳號、三種計費情況、檢視器不用 AI、2026-12 查證）；「請 AI 修改」的啟用腳本段落寫明需要獨立的 Claude Code 命令列工具並登入、編輯器擴充功能內建的不算；量測表的 AI 列改成照 API 價格換算的用量（約 US$0.16），註明用方案登入時是從額度扣、不是另外收錢。驗收：grep 找不到「每次的費用」；內容檢查三處說法與 SKILL.md 一致。

## 3. 使用指南

- [x] 3.1 [P] 依「Documentation describes usage, not a per-request charge」與「Billing rule carries its source and date」（設計：文件改說用量而不是費用），更新 `docs/code-layer-guide.html` 的 FAQ：「要花錢嗎？」先說用的是這台電腦上 AI 命令列工具登入的帳號，再說三種計費情況與 2026-12 查證，保留「只用檢視器不會用到 AI」；「看不到 AI 按鈕，或按鈕是灰的？」補上要先裝好並登入獨立的 Claude Code 命令列工具，編輯器擴充功能內建的不算。驗收：python3 的 html.parser 解析整頁沒有錯誤；FAQ 答案不再以「會。」開頭。

## 4. 驗證與收尾

- [x] 4.1 跨檔一致性與範圍檢查（設計：介面字串這次不改）：三份文件的三種計費情況、查證日期、「需要獨立命令列工具」說法一致；git status 只顯示 `storybook-code-layer/SKILL.md`、`storybook-code-layer/README.md`、`docs/code-layer-guide.html` 與這個 change 的資料夾有變更，`storybook-code-layer/template` 底下沒有任何變更（介面字串與版本 1.4.0 維持原樣）；新文字不含使用者的 email、公司或產品名稱。驗收：上述 git status 與 grep 的輸出。
