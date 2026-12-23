# 用隔離測試資料驗收

測試會啟動臨時的本機 HTTP server，並建立沒有登入資料的新 Chromium profiles。**不會開啟或連接你的瀏覽器、不會讀取個人 quota/cookies。** Playwright 只容許連到這個本機 server；第三方 JS、圖片、字體會在發送前被攔截。Firestore 測試使用程式內的交易模擬器，不用任何 Google 帳戶、Firebase 專案、憑證或正式記錄。

## 重跑（選用）

開發／測試環境需要 Python 3.10+、Playwright Python、Pillow 及其相容 Chromium（像素比對另需保留基線 Git commit）。完成安裝後，從 `quota-tracker/` 執行：

```sh
python -m playwright install chromium
python qa/browser_checks.py --suite all --json qa/results.json --screenshots qa/evidence
```

如已有可用的系統 Chromium，可指定 `CHROMIUM=/實際瀏覽器執行檔路徑`。Chrome for Testing 若無法啟動，先核實執行檔與 OS libraries，不要改用真實帳號的瀏覽器。可分開跑 `--suite manual`、`local` 、`cloud` 或 `parity`。任一斷言失敗會返回非零 exit code；整套成功才寫 results.json。瀏覽器模擬兩種 **視窗大小**，唔等於 Windows 原生 UIA 或真手機已通過。

### 測試位置

- `browser_checks.py`：臨時 server、阻擋外部請求、人工版主畫面、真正按「加一條記錄」、重整及設定頁、三次 UI 計時。
- `agent_checks.py`：從獨立 `?mode=owner` 頁開一輪、直接開 agent 頁、逐項/檔案/JSON/JS、兩個分頁撞提交、重試及跨午夜。透過人工版「匯出備份」檢查新增及舊資料是否可見，不單看成功字樣。
- `manual_parity.py`：從本機 Git 讀出舊 HTML，以固定時間及同一批合成資料實際渲染，逐像素及逐 ARIA 節點比對。
- `firestore_fixture.py`：測試用 compat 介面，以各文件修訂版作 optimistic concurrency control。支援兩個獨立瀏覽器 profile、提交後掉失確認、暫時斷線。沒有實作 Firebase 安全規則或真實計費，不能用這個結果代替正式服務端權限測試。
- `manual-before.json`：在原有版本、未接入 agent 模式前量得的六次人工介面**腳本**輸入（每種寬度各三次）。不是人手或 Skydiving 的實際操作耗時。

### 成效數字要分清楚

計時由「用量數據已經準備好」開始，到畫面出現收據完成。**不包括**五個供應商各自的登入、開顯示用量的頁面、下載及 UIA/OCR 採集。用戶提供的 Skydiving 225 秒為另一個真正端到端基線。兩者唔可以直接相減當作端到端速度提升，也不能用瀏覽器時間或按鈕次數推算 token／Computer Use 額度。
