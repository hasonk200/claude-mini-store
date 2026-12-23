# OnTime × Muse｜私人作息助手

**例：**「我朝早六點四十五起身。」已同步入睡紀錄 → 記實際起身時間 → 回覆起訖、睡眠長度、所屬工作日；冇入睡紀錄就追問，唔會猜。要改返，揀最近一個有回條嘅改動復原。手機離線未同步嘅資料，助手唔會睇到。

## 由邊度入手
1. 後端預設關閉。先睇 [啟用及 IAM 風險清單](docs/DEPLOY.md)，唔好未核實 Rules 就部署。不需要開 bot 或電話服務。
2. 若你用緊嘅 Muse 版本支援 **remote MCP + Streamable HTTP + OAuth（S256）**，在 OnTime → 設定 →「AI 連線與改動紀錄」複製 MCP URL，將它加成工具，先選「只准睇」。用你自己 OnTime 嘅 Google 帳戶授權，再試「我最近有咩未記？」。需要寫先另行授權讀寫。不要將 Firebase ID 或 API token 貼入聊天。
3. 若 Muse 支援自訂 HTTPS 而唔支援上述 OAuth，用自己裝置嘅安全憑證欄存單一用途 REST token。兩種都唔支援就由手機捷徑做入口；唔會假裝所有 Muse 版本都已可用。
4. 新增與修改有獨一 requestId；斷線用**同一個**重送，唔好用新 ID 再寫。舊紀錄、刪除或超過兩筆會先俾你睇預覽，再次確認才可寫入。結果講「未能核實」就用時間線核對，唔好當成功／失敗再亂補。

## 讀、改、還原
MCP 同 REST 共用 19 個具名操作：6 個讀取（目前狀態、時間線、統計、缺項、原有餐相、改動）；8 個打卡／補記；2 個排班或規劃；3 個修改／刪除／還原。收入唔明就唔填，缺資料唔等於零。不可做全帳替換。伺服器使用 America/Toronto 及 PWA 原有規則；原本 UI 及運作方式唔變。所有頁面只在你有意連線時呼叫 AI 服務。

每天**第一次 AI 改動前**備份，唔係每晚排程；14 日內可還原未被手動覆寫嘅項目。跨兩個 Firebase 專案唔係單一交易：先寫操作計畫，再以來源交易更新＋回條標記，最後核對及完成日誌；衝突會拒絕，不用舊快照覆蓋手動資料。見 [儲存協議](docs/STORAGE.md)。

## 開發者驗收（只用合成資料）
需要 Node 22、npm；本機測試另需 JDK 21、Firebase CLI。由 repo 根目錄：
```sh
cd ontime && npm test
cd ai && npm ci && npm run check && npm run build && npm test
npm run test:emulated
```
Firebase 測試只接受 loopback 及 demo project。PWA 瀏覽器煙霧測試見 `test/*_ui_smoke.py`（另需 Playwright Chromium）。npm tests 未啟 emulator 時會明確 skip 真 emulator 案例。Cloud Build 只載入預先編譯嘅 lib/index.js。測試唔能夠代表正式 IAM、真機語音速度或付費額度；無需亦唔好喺測試設定真實權杖。

## 嘗試 Muse 或免開 App 打卡

先睇 [Muse 快速設定](docs/MUSE-FIRST.md)。可配 [Android](docs/ANDROID-MACRODROID-RECIPES.md)／[iOS](docs/IOS-SHORTCUTS.md) 捷徑，先試唔啟用裝置事件，用一句話打卡，再按需要只開一個有情境保護嘅觸發器。[飯相](docs/PHOTOS.md)、[可選外部辨識](docs/OPTIONAL-MEDIA.md) 同 [Telegram](docs/OPTIONAL-TELEGRAM.md) 係分開嘅選項，預設都唔將私人資料交畀第三方。
