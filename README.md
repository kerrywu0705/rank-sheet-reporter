# Rank Sheet Reporter

**Summary (EN):** A Google Sheets ranking dashboard I built for an online gaming operator that tracks 246 keywords across 41 Google search engines in 21 markets. An Apps Script pulls each keyword's top search results from a rank-tracking vendor's REST API (OAuth2), flattens them into an Export tab, and tags the client's own sites with a lookup formula. The Dashboard tab is pure formulas: best position of the client's sites, movement against a comparison date, the top 10 domains per keyword, and colour coding by site type (own, sister, affiliate, competitor, other, social). The script runs from a custom menu, or from a Web App URL so the client's team, whose network blocks external content, can refresh the data without leaving their environment. Stack: Google Apps Script (JavaScript), Google Sheets formulas, OAuth2 REST API.

The script is the one I used at work with identifiers removed. Client data can't be published, so the data in this repo and in the demo sheet is synthetic, with fictional brands.

**Demo sheet:** [Google Sheets（虛構資料，唯讀）](https://docs.google.com/spreadsheets/d/1_xq1x35nrQcnu4c7HV4VQQNgDpgCH4kgXqO9AurEqig/edit?usp=sharing)

---

這是我替一家線上博弈營運商做的 Google Sheets 排名報表。客戶在 21 個市場、41 個 Google 搜尋引擎（桌機、手機、不同語言）追蹤 246 個關鍵字。Apps Script 從排名追蹤廠商的 API 抓每個關鍵字的搜尋結果，寫進 Sheet；Dashboard 用公式算出客戶網站的排名、和比較日相比的變化，以及每個關鍵字前 10 名是誰。

腳本是我在工作上用的版本，帳號、workspace 和 API 網址都拿掉了。客戶資料不能公開，所以 `data/` 和 demo sheet 裡是我用同樣格式生成的假資料，品牌都是虛構的。

![Dashboard](docs/img/dashboard.png)

## Situation 情境

客戶在很多市場經營好幾個品牌的網站，想拿兩天的搜尋結果快照來比較（例如兩個月底各一天）：自己的網站在各市場的重點關鍵字排第幾，兩天之間進步還是退步，以及前 10 名被誰佔走，是自家其他網站、聯盟行銷網站，還是競爭對手。

廠商介面看得到排名，但一次只能看一個市場、一個搜尋引擎。41 個搜尋引擎要一個一個點，也沒辦法把「哪些網域屬於哪一類」照客戶自己的分法標出來。客戶團隊平常用 Google Sheets，希望結果直接放在 Sheet 裡，網站分類也能自己改。

## Task 任務

做一份 Google Sheet：

- 一鍵抓兩個日期（本期和比較日）所有市場、所有搜尋引擎的搜尋結果。
- 每個關鍵字顯示客戶網站的最佳排名、和比較日相比的變化、前 10 名的網域。
- 前 10 名依網站類型上色，分類清單由客戶自己維護。
- 客戶公司的網路封鎖外部內容，客戶團隊要能在自己的環境裡更新資料。

## Action 做法

```mermaid
flowchart LR
    A["選單 Rank Data<br/>或 Web App 網址"] -->|"1 promptForDateAndRun()<br/>doGet()"| B["2 mainPosUS()<br/>41 個搜尋引擎 × 2 個日期"]
    B -->|"3 grabPositionsUS()<br/>vendor API → 一個結果一列"| C["Export 分頁<br/>J 欄：是否為客戶網站"]
    C -->|"4 MINIFS / FILTER"| D["Dashboard 分頁<br/>排名、變化、前 10 名"]
    E["Dashboard Q:V<br/>網站分類清單"] --> C
    E -->|"5 條件式格式"| D
    C --> F["Date List 分頁<br/>日期選單、缺資料的關鍵字"]
    F --> D
```

### 1. 兩種觸發方式

`apps_script/Code.gs` 的 `promptForDateAndRun()`、`doGet()`

Sheet 開啟時會加一個「Rank Data」選單，問開始和結束日期，日期格式不對就停下來。同一段邏輯也發佈成 Web App：設定為以我的帳號執行。客戶公司的網路封鎖外部內容，沒辦法在他們那邊授權或執行外部腳本，所以客戶團隊只要開網址（帶 `start`、`end` 和一組共用的 `key`）就能更新資料，不需要離開自己的環境，也不需要自己授權 API。

### 2. 逐一抓取

`mainPosUS()`

先清空 Export（保留表頭），再對 41 個 workspace × 搜尋引擎組合、每個日期各呼叫一次 API。結果先累積在記憶體裡，最後一次寫進 Sheet，不逐列寫，這樣 Apps Script 的執行時間比較短。

### 3. 攤平

`grabPositionsUS()`

API 回傳的是 keyword → `results` 的巢狀 JSON（範例：[`data/api_response_sample.json`](data/api_response_sample.json)）。每個結果攤成一列：日期、市場、關鍵字、URL、排名、SERP 類型、標題、搜尋引擎、attributes。People Also Ask 這類沒有自己排名的區塊，沿用前一個結果的排名，所以在頁面上的位置還看得出來。沒有任何結果的關鍵字也留一列，Dashboard 才知道它缺資料。

寫入時，J 欄同時寫一條公式：從 URL 取出網域、去掉 `www.`，看它在不在 Dashboard 的「Our main sites」清單裡。

### 4. Dashboard 公式

Dashboard 分頁

| 欄位 | 公式邏輯 |
|---|---|
| Position | `MINIFS`：B1 那天、這個關鍵字和搜尋引擎下，J 欄 = 1 的最小排名。找不到就顯示 `100+` |
| Movement | 同樣算 D1（比較日）的排名，減掉本期排名。正數是進步 |
| 1–10 | `FILTER` 出該排名的 URL，`SPLIT` 取網域 |

B1、D1 是下拉選單，選項來自 Date List（Export 裡有的日期），換日期整張表就重算。

### 5. 網站分類與上色

Dashboard Q:V 是六類網站清單：客戶主站、客戶其他網站、聯盟行銷、其他營運商、其他、社群平台。前 10 名的格子用條件式格式比對這六個清單上色，Movement 用紅黃綠色階。客戶要改分類，只要改清單，不用動公式或腳本。

### 6. 缺資料檢查

Date List 分頁

C:F 欄列出前 10 名全部空白的關鍵字。通常代表廠商那天沒抓到，或關鍵字被移出追蹤，送出報表前先看這裡。

### 三個取捨

報表用公式算，不在腳本裡算。腳本只負責把原始結果放進 Export，排名、變化、分類都是公式。客戶想加一個網站分類或換比較日期，在 Sheet 上就能改，不用等我改程式。

Export 每次只放兩個日期。每次執行會清空再寫，Sheet 不會越跑越大，公式也維持在可以接受的速度。代價是 Sheet 裡沒有歷史，要看長期趨勢得回廠商介面。

Web App 以我的帳號執行。客戶團隊不需要 API 金鑰也不用授權，但任何拿到網址和 key 的人都能觸發抓取，所以 key 要像密碼一樣保管，只給需要的人。

## Result 結果

- 選好兩個日期、等腳本跑完，41 個搜尋引擎、246 個關鍵字的排名和前 10 名就在同一張表上，不用在廠商介面逐一切換。
- 客戶團隊直接在 Sheet 上看排名和前 10 名，網站分類自己維護。
- 客戶團隊透過 Web App 自己更新資料，不需要經過我，也不受他們公司網路封鎖外部內容的影響。

## 發現與建議

下面是我用 demo sheet 看這份資料（2026 年 11 月 30 日對比 10 月 31 日）的結論。資料是生成的，但看資料的方式和寫給客戶的方式，是照實際工作的做法。

**1. 一半的搜尋量排在前 10 名，各市場差很多。** 246 個關鍵字裡，客戶網站有 135 個在前 10 名、53 個在前 3 名，41 個在前 30 名找不到。以搜尋量加權，前 10 名涵蓋約 52% 的月搜尋量。最弱的是丹麥（約 10%）和哥倫比亞（約 21%），最強的是加拿大和祕魯（都超過 90%）。建議客戶：資源先放在丹麥、哥倫比亞這類搜尋量不小、排名卻落後的市場。

**2. 有 14 個關鍵字掉出前 10 名，其中幾個是從第 1 名直接消失。** 阿根廷桌機「casino online」、瑞典「casino」在 10 月 31 日都是第 1 名，11 月 30 日在前 30 名都找不到；法國「bonus casino」從第 5 名消失。一次掉這麼多，比較像頁面被移除、轉址或索引出問題，不太像是排名慢慢下滑。建議客戶：先檢查這幾個關鍵字原本排名的頁面還在不在、有沒有改網址，再談內容。

**3. 整體變化以小幅波動為主。** 54 個關鍵字進步、71 個退步、68 個不變，大部分變動在 4 名以內。12 個關鍵字這次新進入前 30 名。建議客戶：小幅波動不必逐一處理，報告重點放在第 2 點這種大幅變動。

**4. 有 2 個關鍵字本期沒有資料。** 加拿大手機「football betting」和希臘手機「live καζινο」在 11 月 30 日沒有任何結果，Date List 會列出來。這通常是追蹤設定的問題，不代表排名消失，送出報表前要先跟廠商確認。

## 附：資料說明

| 檔案 | 內容 |
|---|---|
| `data/export_sample.csv` | Export 分頁的內容：2 個日期，每個關鍵字前 30 名，共 14,858 列 |
| `data/dashboard_keywords.csv` | Dashboard A:D：搜尋引擎、市場、關鍵字、月搜尋量（246 列） |
| `data/site_groups.csv` | Dashboard Q:V：六類網站清單 |
| `data/settings.csv` | 搜尋引擎對應的市場 |
| `data/api_response_sample.json` | API 回應範例，`grabPositionsUS()` 的輸入 |

Export 欄位：

| 欄位 | 說明 |
|---|---|
| `Date` | 抓取日期 |
| `Category` | 市場（workspace 名稱） |
| `SearchTerm` | 關鍵字 |
| `URL`、`PageTitle` | 搜尋結果的網址和標題 |
| `Position` | 排名；沒有自己排名的區塊沿用前一個結果 |
| `SERPFeature` | 結果類型，例如 `classicLink`、`peopleAlsoAsk` |
| `SearchEngine` | 搜尋引擎（國家、語言、裝置） |
| `Attributes` | 原始 attributes，存成 JSON 字串 |
| `Own Site` | 腳本寫入的公式，1 表示是客戶主站 |

實際腳本每個關鍵字抓前 100 名，demo 資料只生成前 30 名，所以客戶網站不在前 30 名時 Dashboard 會顯示 `100+`。關鍵字是各市場常見的博弈用語；客戶品牌（Nordvik Bet、Aurora Casino）、競爭對手和聯盟行銷網站都是虛構的，只有 Wikipedia、YouTube、Facebook 這類大型公開平台用真名。腳本裡的 workspace、搜尋引擎和關鍵字群組 ID 都是假的。
