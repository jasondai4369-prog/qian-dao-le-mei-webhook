# 籤到了沒：AI 解籤師 LINE 聊天機器人（第 08 組）

組員：邱立埕 12173123、戴誌賢 12173124、熊昭凱 12173133、連大安 12173232

## 檔案說明

| 檔案 | 說明 |
| --- | --- |
| `webhook/index.js` | Dialogflow ES webhook（Node.js + Express）：擲筊判斷、抽籤、解籤 |
| `webhook/lots.json` | webhook 讀取的籤詩資料 |
| `webhook/test.js` | 本機測試，模擬整個求籤流程（`npm test`） |
| `data/lots.json` / `data/lots.csv` | 籤詩資料集：10 支六十甲子籤，含籤詩、白話解釋、典故、五類問事建議 |
| `build_agent.py` | 產生 Dialogflow agent 匯入檔的程式 |

## 對話流程

```
問事（抓 category、time_range）
  → 擲筊（聖筊 1/2、笑筊 1/4、陰筊 1/4；連續 3 次沒聖筊就請使用者重問）
  → 抽籤（要有聖筊才能抽，抽完要重新擲筊才能再抽）
  → 解籤（白話解釋 + 典故 + 針對問事類別的建議）
```

用到的 Context：`asked`（已問事）、`thrown`（已擲出聖筊）、`drawn`（已抽籤）。

## 一、匯入 Dialogflow agent

1. **先備份**：Dialogflow 設定 → Export and Import → Export as ZIP，把目前的版本存下來。
2. 同一頁選 **Restore from ZIP**，上傳 `第08組_籤到了沒_Dialogflow_agent.zip`。
   - Restore 會整個覆蓋 agent。如果想保留原本的 Intent，改用 **Import from ZIP**（同名的會被取代，其他保留），但要把舊的「04 解籤-第一籤」這類 Intent 刪掉，避免跟新的「04 解籤」搶同一句話。
3. 匯入後再 Export as ZIP 一次，那份就是要繳交的檔案。

## 二、部署 webhook（以 Render 免費方案為例）

1. 把 `webhook` 資料夾推到 GitHub。
2. Render → New → Web Service → 選這個 repo。
   - Build Command：`npm install`
   - Start Command：`npm start`
3. 部署完成後會拿到網址，例如 `https://xxx.onrender.com`。
4. Dialogflow → Fulfillment → 開啟 Webhook，URL 填 `https://xxx.onrender.com/webhook` → Save。
5. 用右上角 Try it now 測試：「最近桃花如何」→「擲筊」→「抽籤」→「解第X籤」。

> Render 免費方案閒置後會休眠，第一次請求可能要等 30 秒以上。錄影前先打開網址叫醒它。

本機測試：

```bash
cd webhook
npm install
npm test     # 跑完整流程測試
npm start    # 在 http://localhost:3000 啟動
```

## 三、串接 LINE

1. LINE Developers → 建立 Provider → 建立 Messaging API channel。
2. 記下 **Channel ID**、**Channel secret**（Basic settings），並發行 **Channel access token**（Messaging API 分頁）。
3. Dialogflow → Integrations → LINE → 填入上面三個值 → 複製 Dialogflow 給的 Webhook URL → Start。
4. 回到 LINE Developers → Messaging API → Webhook URL 貼上、按 Verify、開啟 **Use webhook**。
5. LINE Official Account Manager → 回應設定 → 關閉「自動回應訊息」和「加入好友的歡迎訊息」，避免跟機器人重複回覆。
6. 用手機掃 QR code 加好友測試。

選用：在 Render 的環境變數加上 `USE_LINE_QUICKREPLY=true`，LINE 上會出現快速回覆按鈕（例如「擲筊」「抽籤」）。

## 籤詩資料說明

- 籤詩採用台灣媽祖廟常見的「六十甲子籤」，目前收錄第 1、7、9、12、16、20、35、45、47、60 籤。
- 籤詩文字和卦頭故事（典故）參考公開的籤詩整理與報導；各廟版本的字句和故事會有差異。
- 吉凶等級各廟標法不同，本資料依常見標示與籤詩語意整理，僅供參考。
- 白話解釋、典故說明與五類建議由組員自行撰寫。
- 新增籤詩：在 `lots.json` 照同樣格式加一筆，webhook 會自動讀到，不用改 Dialogflow。
