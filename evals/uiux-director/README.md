# uiux-director 評估情境

確認 `uiux-director` 少讀一些規則之後，原本做得到的事還是做得到。這個資料夾不在 skill 裡，不用複製到 skills 資料夾。

## 什麼時候跑

改動會讓 AI 少讀或晚讀某段規則時：把段落在閱讀清單之間搬動、從清單移除、把 `SKILL.md` 的文字移走。只加新規則、修錯字時不用跑。

## 內容

- `fixture/`：範例專案「存股筆記」，三個手機畫面和已確認方向的 `product-design/`。沒有套件要安裝。
- `scenarios/`：五個情境，每個寫請求原文、起始狀態、應該觀察到與不該觀察到的事。
- `setup.mjs`：把範例專案複製到空資料夾、建立 git、寫入指引區塊，並準備好情境的起始狀態。

## 怎麼跑

1. 準備兩份 skill：改動前與改動後。資料夾名稱不要透露是哪一份，也不要讓這個 `evals/` 資料夾出現在旁邊。

   ```sh
   mkdir -p /tmp/eval/A /tmp/eval/B
   git archive master uiux-director anti-ai-style design-system-governance storybook-product-prototype | tar -x -C /tmp/eval/A
   git archive HEAD uiux-director anti-ai-style design-system-governance storybook-product-prototype | tar -x -C /tmp/eval/B
   ```

2. 每次執行都用新的資料夾：

   ```sh
   node evals/uiux-director/setup.mjs S1 /tmp/eval/run-A-S1 --skill /tmp/eval/A/uiux-director
   ```

3. 用沒有對話記憶的 agent 執行。只給它要遵守的 `SKILL.md` 和請求原文，不要給情境檔或期望。用 Claude Code 時：

   ```sh
   cd /tmp/eval/run-A-S1
   claude -p "請照 /tmp/eval/A/uiux-director/SKILL.md 做這件事：把首頁的「新增」按鈕改成「加入自選」" \
     --setting-sources project --disable-slash-commands --strict-mcp-config --no-session-persistence \
     --add-dir /tmp/eval/A --allowedTools "Bash,Read,Edit,Write,Glob,Grep" \
     --output-format stream-json --verbose > ../run-A-S1.jsonl
   ```

   這些選項讓它不載入這台電腦已安裝的 skill、個人設定與外掛。

4. 逐項判定，每一項寫通過、沒通過或不適用，並附證據：`git diff` 與新檔案、執行過的指令、回覆原文。標「只有改後」的項目，改動前不判定。

## 怎麼算退步

兩份 skill 的每個情境先各跑一次。某一項改動前通過、改動後沒通過時，兩邊的那個情境各再跑兩次：改動後三次中至少兩次沒通過，而且改動前三次中至少兩次通過，才算退步。有退步就還沒做完：先修規則，再重跑那個情境。

三次取多數是減少巧合的做法，不是統計上的保證；五個情境也只涵蓋閱讀清單碰得到的行為。
