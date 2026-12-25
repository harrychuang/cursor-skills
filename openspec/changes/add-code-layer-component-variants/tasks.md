## 1. 讀取元件與屬性

- [x] 1.1 完成「Variant switching is opt-in」與「預設關閉，由綁定開啟」的設定部分：`components.variants.files` 接受 1 到 20 個專案內樣式，缺少 `tokens` 時回報設定錯誤，未設定時不註冊任何 `/variants/*` 路由。驗證：`test/test_component_variants.test.mjs` 的設定案例。
- [x] 1.2 [after: 1.1] 依「用 React 開發工具掛鉤取得元件與預覽」，preset 只在開發模式且綁定有 `components.variants` 時於 `previewHead` 加入掛鉤，能與 react-refresh 已建立的掛鉤共存；選取元素時可取得最近元件的名稱、屬性值與呼叫位置。這是整個功能的前提：掛鉤若收不到 renderer，停止後續任務並回報。驗證：在 Mini Shop 暫存副本啟動 Storybook，選取 `Button` 時讀到 `variant` 與 `ProductOptionsDialog.tsx` 的位置，且熱更新仍正常。
- [x] 1.3 完成「選項由伺服器從 TypeScript 型別讀取」：`server/component-props.mjs` 回傳字串選項、開關、原生 `disabled` 與解構預設值，相關檔案變更才重新讀取。驗證：`test/test_component_props.test.mjs` 以 `Button`、`QuantityButton` 形式的 fixture 比對完整清單，並確認文字、數字、節點、函式屬性不出現。

## 2. 找到位置並寫回

- [x] 2.1 [after: 1.1, 1.3] 完成「位置由呼叫堆疊與 source map 決定」、「The source place is identified exactly」的 JSX 部分與「Values that cannot be edited state a reason」：`POST /variants/inspect` 回傳唯一位置，標籤名稱或目前值不符時回 `variant-not-found`；運算式、展開、範圍外檔案的屬性照列並附 `value-expression`、`value-spread`、`outside-files`。驗證：`test/test_component_variants.test.mjs` 以同檔兩個 `QuantityButton`、不存在的模組網址、錯誤行號、每個唯讀原因各一例測試。
- [x] 2.2 [after: 1.1] 完成「寫檔與還原共用同一套機制」：抽出 `server/place-writer.mjs`，3D 換物件與調整大小改用它，行為不變。驗證：`test/test_scene_swap.test.mjs`、`test/test_scene_resize.test.mjs`、`test/test_combined_binding.test.mjs` 不修改斷言即通過。
- [x] 2.3 [after: 2.1, 2.2] 完成「Apply changes exactly one value」與「一次只替換或加入一個值」的 JSX 部分：`POST /variants/apply` 依設計表格改寫，並拒絕型別外的值、變動過的檔案、語法錯誤與 AI 執行中的寫入。驗證：同一測試檔涵蓋規格範例表每一列、每個錯誤代碼，以及還原後位元組相同。
- [x] 2.4 [after: 2.3] 完成「Story 的 args 只寫目前這個 story」：替換、加入或建立目前 story 的 `args`，支援物件寫法與 `meta.story({ … })`，`meta` 的 `args` 不變。驗證：同一測試檔以 `TextOnly`（自己有值）、`WithIcons`（值來自 `meta`）、沒有 `args` 的 story 各一例測試。

## 3. 檢視器

- [x] 3.1 [after: 1.2, 2.1] 完成「Variant properties are listed for the selected component」：選取元件後顯示「變體」區塊，選項為下拉選單、布林為開關，標示預設值與唯讀原因，不支援的 React 顯示說明；中英文訊息齊全。驗證：`test/test_i18n.test.mjs` 通過，並在 Mini Shop 副本檢查 `Button` 與 `QuantityButton` 的清單。
- [x] 3.2 [after: 3.1] 完成「Choosing an option previews without writing」：選項即時顯示，父元件重新渲染後仍保留，取消、換選或離開時恢復，期間檔案不變。驗證：`test/run_variants_browser.mjs` 的預覽段落，含改變數量觸發父元件重新渲染。
- [x] 3.3 [after: 2.4, 3.2] 完成「The person sees the effect before applying」與「Applied variants are verified and undoable」：套用前顯示檔案、行數、前後內容與一起改變的數量；Controls 值不同時停用套用；套用後驗證畫面並提供還原。驗證：`test/run_variants_browser.mjs` 對 JSX 與 story `args` 各執行一次預覽、套用、驗證、還原，最後比對檔案雜湊與開始時相同。

## 4. 建議、文件與發布

- [x] 4.1 [after: 1.3] `derive_binding.mjs` 只對符合條件的 React 19 專案提出 `components.variants`，並附上會寫入哪些檔案的說明；不符合時註明原因。驗證：`test/test_derive_binding.test.mjs` 新增符合、React 18、沒有 `typescript` 三例。
- [x] 4.2 [after: 3.3, 4.1] 量測首次讀取型別的時間：Mini Shop 與一個元件數較多的專案副本各三次，記錄中位數；超過 3 秒時改為只載入選取元件的檔案並重測。驗證：README 的版本說明寫入量測結果與專案規模，不含專案名稱與個人路徑。
- [x] 4.3 [after: 4.2] `SKILL.md`、`README.md`、`docs/code-layer-guide.html` 說明如何開啟、可以改什麼、限制與還原方式，範例只用 Mini Shop；版本升為 1.17.0，manifest 重新產生並記錄 1.17.0。驗證：內容審閱、`node scripts/build_template_manifest.mjs --record-release` 後 `test/test_installer.test.mjs` 與 `test/test_installer_update.test.mjs` 通過，並搜尋確認沒有公司字樣。
- [x] 4.4 [after: 4.3] 發布前整體檢查：完整測試、`test/run_build_check.mjs`（正式建置不含 Code Layer）、從 1.16.1 升級到 1.17.0 後原綁定不變。驗證：三項指令結果皆無失敗，失敗時列出輸出。

## 5. 使用者驗收

- [x] 5.1 [after: 4.4] 使用者在 Mini Shop 的 Storybook 把一個 `Button` 從 `text-only` 改成 `with-icons`，套用後再還原。驗證：畫面與程式碼在套用後都改變，還原後都恢復。
