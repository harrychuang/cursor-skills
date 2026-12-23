## 1. 設計系統 skill 的規則與腳本

- [x] 1.1 依「三方合併，先換名稱再合併」與「規則前移後補回本機規則」，讓 design-system-extractor 符合 Standing rules come first 與 Rules are re-read after compaction，並保留 Naming Order；以 extractor 全部測試（含 test_skill_layout 與 test_naming_order）驗證
- [x] 1.2 ds-to-storybook 的 SKILL.md 與 references 採用同樣版面，補回本機獨有的規則；以 test_skill_layout 驗證
- [x] 1.3 ds-to-storybook 具備 Completion audit、Queue records survive replanning，並維持 Tables are read by header name；以 test_storybook_gates、test_planner_queue 與本機 test_trace_and_plan_contract 驗證，後者原有的失敗一併修正

## 2. uiux-director

- [x] 2.1 加入 Short reading list for small edits；以 test_reading_list 驗證清單字數上限與補讀結果
- [x] 2.2 加入 Project skill registry；以 test_project_memory 驗證有效、無效與沒有登記檔三種情況
- [x] 2.3 依「保留本機行為」落實 Instruction files need consent；以測試確認狀態檢查沒有未經詢問就寫入的項目，並跑完 uiux-director 全部測試

## 3. 原型、範本與交接

- [x] 3.1 storybook-product-prototype 更新到上游現行版並換成本機 skill 名稱；以該 skill 的 Node 與 Python 測試驗證
- [x] 3.2 依「範本以上游中性版為底」完成 Neutral Storybook template 與 One Prototype Inspector，addon 為 0.15.0；以 test_template_content、addon 測試，以及實際安裝後的檢查與建置驗證
- [x] 3.3 frontend-product-implementation 補上交接驗證內容與腳本；以合併結果無衝突標記、引用的檔案都存在驗證

## 4. Code Layer 與收尾

- [x] 4.1 storybook-code-layer 更新到 1.11.0，保留依登入方式說明計費；以該 skill 的 Node 測試驗證，沒跑的瀏覽器與 Blender 端到端腳本記錄為未驗證項目
- [x] 4.2 完成 Neutral public content 與 Local behaviour is preserved：掃描六個 skill 的公司字樣與上游名稱、確認 SKILL.md 引用的檔案存在，並更新 docs/uiux-director-guide.html 與 docs/code-layer-guide.html 的說明；以掃描結果為零與 spectra validate 驗證
