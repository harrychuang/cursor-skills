## Context

上游 harrychuang-cm/skills 5cb8ae0 使用不同安裝機制和影片格式。本機已有專項技能與影片指令。

## Goals / Non-Goals

In scope：四階段整合至 uiux-director 與相關測試。
Out of scope：更換安裝器、改寫其他技能、變更使用者專案的指令檔。

## Decisions

保留本機技能路由，另設驗收指南，按任務提供證據。保留原影片 CLI，獨立提供新版投影片和影片，避免舊故事資料失效。改版使用日期封存與預演，既有確認內容維持有效直到明確重開。

## Implementation Contract

沿用上游模板、規則及腳本，在本機保留既有技能名稱與啟用流程。用 Node 測試覆蓋四階段和相容性。

## Risks / Trade-offs

兩版故事入口可能混淆，文件明列適用情境。跨平台缺圖時須回報未驗證。
