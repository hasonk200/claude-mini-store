# Android 一句記／三個背景事件

前置：先用 [Muse 設定](MUSE-FIRST.md) 試 `get_now_context`。確認「我的 → 裝置自動打卡 → 讀取雲端開關」可用；開你要用的項目後按儲存。**第一次只揀一個**。唔好為 Wi-Fi 觸發設定全程位置上傳：SSID/BSSID 同藍牙地址只在手機比對，HTTP body 不傳。

MacroDroid 用「觸發 → 條件 → HTTP Request → 依結果通知」，本文係操作指引，並非實機截圖。各 Android／鬧鐘 app 提供的事件有差異；若只能偵測鬧鐘**響起**而不能證明已**關掉**，不要預設已起身，改用「我起身」捷徑。參考 [MacroDroid 官網](https://macrodroid.com/) 及 [Android Wi-Fi 權限](https://developer.android.com/develop/connectivity/wifi/wifi-permissions)。

|宏|手機選的觸發|權限與 POST|應該見到咩|
|---|---|---|---|
|起床|本人常用鬧鐘的「已停止」，唔係響起或 snooze|`ontime:auto`；`alarm_dismiss`|進行中睡眠 ≥1h 才收尾。冇開睡眠會提示補開始時間。|
|離家|指定住家 Wi-Fi 中斷；裝置 debounce 例如 90 秒再檢查仍未連回|`ontime:auto`；`wifi_leave_home`|非休假、未來三小時有排班、未經記錄出門先寫。放假預期 `skipped`。|
|返家|連上自己指定住家 SSID；避免 Wi-Fi 漫遊重觸|`ontime:auto`；`wifi_join_home`|有近期收工／回程線索先記到家。單靠「人在家」唔算。|
|鎖屏一句記|快捷磁貼／桌面捷徑手動啟動語音輸入；裝置聽寫（可選離線語音包）|另用讀寫 token；`POST /api/v1/ingest`|將文字 + clientNow + requestId 送入，讀返 `spokenSummary`，有歧義不寫。|

### 在 HTTP Request 動作填

- URL：`{BASE}/api/v1/auto-event`；Method **POST**；Content-Type `application/json`；Authorization header `Bearer {只限自動打卡 token}`。不可將 token 放 URL、群組、共享宏或系統日誌。
- 在觸發嗰刻將「目前毫秒數」存為 `capturedAt`，產生安全隨機 UUID 存為 `eventId`（**不要用帳號、位置做 ID**）。例：`{"trigger":"alarm_dismiss","at":1798026600000,"requestId":"a-random-unique-id"}`。替換示範 timestamp；資料要是真實事件。
- 手機以本地時間入參時請產生含 offset 的完整 ISO；**唔好**送 `06:45` 或 locale 日期。換時區／遇到 DST 以 capture instant 為準。
- 設定 timeout。收到 2xx 亦要讀 JSON：`recorded` 或 `committed` 先係有寫，`skipped` 守門係正常，`needs_sleep_start` 才顯示追問。401 提示用戶重連，403 不升權。斷線、timeout 或 5xx 不當成功；本機加密暫存最多一個事件，復線且未過 15 分鐘可用**原組 payload**重送。不要將 token 放入暫存 payload。
- NFC 或車用藍牙：可用 `nfc_tap` 或 `bt_car_connect`，但**必須由本人在 OnTime 另揀對應動作**（離家、返家、入睡、起身）。裝置 macro 只限自己選定的 tag／車。不可由 QR、標籤內容或 `meta` 自行決定操作。`sleep_focus_on`亦預設關，開啟專注模式並不代表一定睡著，發現誤記應關閉。

### 上線後本人驗收

休假日離家應不寫 → 暫時關掉該觸發器，任何事件應 `skipped` → 在真實排班情境用一個事件，確認「未核對」＋工作日 → 用**同一 ID**再送一次，不多一筆 → 撤銷自動 token 後應 401。不要拿真實私人資料做試寫。
