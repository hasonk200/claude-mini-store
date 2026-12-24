# 進階：外部圖片／錄音草稿（預設完全關閉）

本地語法＋手機聽寫毋須 OnTime 呼叫任何生成模型。請先用 Muse。只有另行同意把相片／聲音交給 Google 處理、已核實地區與模型可用、接受自己帳戶的價格，才手動設定 `ONTIME_ENABLE_EXTERNAL_MEDIA=true`、機密 `ONTIME_GEMINI_KEY` 和每日最多 `ONTIME_MEDIA_DAILY_LIMIT`（1–8，係呼叫次數，**不是**帳單硬上限；另設供應商預算告警）。不可在 Git、前端、聊天記錄或公開設定中保存 key。

打 `/api/v1/ingest` 時仍須每次明確 `mediaConsent:true`；不會因開關開咗就自動傳送相簿。語音用 `audioBase64` 與 `audioMimeType`；或 `images:[{"mimeType":"image/jpeg","data":"<base64>"}]`，每次最多兩張 PNG/JPEG/WebP、或一個 OGG/WAV/MP4/WebM 聲音。每項上限 256 KiB。不收 URL。先在自己裝置裁走姓名、住址、聯絡資料及相片定位 metadata。只送此次附件／文字，不送舊紀錄、全份手帳或 token。傳送聲音有地區、語言、網絡和平台限制，服務唔保證 1–2 秒。

唯一固定 backend 係 `gemini-2.5-flash`。先查 [Google 模型生命週期](https://ai.google.dev/gemini-api/docs/deprecations) 和 [generateContent 合約](https://ai.google.dev/api/generate-content)；帳戶用不到則明示失敗，不自行轉用另一款或另一個價格。每個 requestId 預留 1 次配額，狀態未核實時**不自動再花多次錢**。在 Orbit 專案另為 collection-group `mediaRequestReceipts` 和 `mediaDailyCounts` 的 `expiresAt` 設 TTL；關閉此功能不會啟動任何背景服務，沒有部署／註冊代用金鑰。

供應商的輸出必須過白名單。餐圖一定先預覽＋核對餐時，回覆不是已經儲存原圖；外賣截圖最多只提供手動核對的 `platform/amount/orders`，模糊值為 null。單平台小計不可直接覆寫全班總額。原圖入帳用 OnTime PWA，或對明確 `mealId` 的 `/api/v1/upload-photo`（PR3）：私有寫入 token、`Idempotency-Key`、真正相片 binary；不接受任意路徑／相簿整批匯入。
