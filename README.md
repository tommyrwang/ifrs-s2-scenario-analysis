# IFRS S2 氣候情境分析引導工具

作者：王韜儒 Tao-Ru Wang

協助第一次編製 IFRS S2 報告的公司，依序想清楚氣候情境分析：「先看懂自己，再選情境」。工具只做引導，不替使用者做判斷：不預選選項、不自動加權，每個選擇都要求使用者寫下理由並留存紀錄。

## 五個步驟

1. 商業模式：營收、成本、資產結構與價值鏈位置
2. 氣候切入點：轉型與實體風險、機會、時間範圍
3. 關鍵不確定性：影響程度 × 不確定程度矩陣，區分共同假設與關鍵不確定性
4. 選擇情境：NGFS、IEA、SSP 情境庫與一致性檢查
5. 韌性評估：策略調整選項，並產出 IFRS S2 第 22 段揭露草稿

v1 另含台灣碳費半量化計算，比較三種碳價轉譯方法：
- 方法一：NGFS 碳價（2010 年美元）× 通膨調整 × 匯率
- 方法二：300 元 × P(t) ÷ P(基準年)，基準年由使用者選 2025 或 2030
- 方法三：使用者自行輸入費率

## 使用方式

純靜態網頁，不需建置。以任一靜態伺服器開啟：

```
python3 -m http.server 8765
```

資料只存在瀏覽器 IndexedDB，不會上傳。可匯出 JSON 備份、揭露草稿與佐證紀錄（Word）。

## 資料來源與授權說明

- IFRS S2 條文：工具只顯示作者自行整理的條文要旨並連結官方網站，不轉載 IFRS 原文。IFRS Accounting 與 IFRS Sustainability Disclosure Standards 之著作權屬 IFRS Foundation。
- 台灣法規：溫室氣體排放量收費辦法等，依著作權法第 9 條不得為著作權標的；費率以 2026-12-14 查證之版本為準，請以全國法規資料庫最新版本為準。
- NGFS 碳價：NGFS Climate Scenarios Phase V（IIASA NGFS Scenario Explorer，https://data.ene.iiasa.ac.at/ngfs），變數 Price|Carbon，單位 US$2010/t CO2，下載日 2026-12-14。僅嵌入 3 個模型、7 個情境、5 個年份之碳價摘錄，並註明出處。
- vendor/docx.iife.js：docx 9.16.2，MIT License（見 vendor/docx.LICENSE）。

## 免責聲明

本工具產出的文字為草稿，不構成會計、法律或確信意見。揭露內容由使用者自行判斷並負責。
