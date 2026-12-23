# Windows 一鍵額度記錄

程式先收集、一次批量提交，只把仍未辨認的項目交給 Computer Use。**有讀到**跟**已寫入**分開：收齊四個、只落到三筆就報三筆。終點係同一個 runId 的網站收據，不是讀數數目。完全不用 MCP、贊助點數、付費 API 或常駐 HTTP 服務。

**已有 Windows 五供應商原型？** [直接接上 last-collect.json、排程與實機限制](WINDOWS-BRIDGE.md)。原有人工頁不用改。另見 [一次點擊自動開輪／採集／提交](ONE-CLICK.md)。

## 第一次設定

1. 需 Windows 10/11、Node.js 20+、Chrome、PowerShell 7（或系統允許執行本機腳本的 Windows PowerShell）。先在此目錄執行 `npm ci --ignore-scripts`。依賴有 lockfile；只用本機 Chrome，不另下載 Chromium。若用 Edge，在 config 的 `browserChannel` 填 `msedge`。
2. 複製 `config.example.json` 為 `config.json`。請等版本獲准部署後才用正式網址；測試時填**自己的 localhost 測試網站** `http://127.0.0.1:PORT/?mode=agent`。工具不接受任意遠端接收網址。
3. 在 PowerShell 7 執行 `.\update-quota.ps1 -Setup`：**專用獨立 Chrome 設定檔**開啟 `?mode=owner`；如需雲端請親自登入正確帳戶，並在此檔登入你想讀的 Gemini 等用量頁。**不會沿用日常 Chrome 登入**，不會擷取或匯出任何 cookie、token、密碼、對話或瀏覽歷史。這個專用設定檔存於目前 Windows 使用者的 `%LOCALAPPDATA%\QuotaTrackerV2\isolated-browser`，請不要分享或提交到 Git。確認使用正確帳戶，在 owner 頁開始一輪，回到終端按 Enter 結束設定。次日新一輪仍由人開；AI 不能自己開新一輪或刪除以往記錄。
4. 先用 `.\update-quota.ps1 -DryRun` 驗證讀數及各來源；日常用 **`.\update-quota.ps1`**。瀏覽器預設 headless；若另行啟用原生桌面讀取，可短暫切換視窗。發現已完成或沒有已開啟的批次，即停。連線或收據不明也不自動重送。**此版本只是 PR，勿對未部署的舊版進行寫入測試。**
5. 如果系統唔准執行 .ps1，唔使改公司或整機安全設定。可直接 `node cli.mjs setup` / `node cli.mjs update --dry-run` / `node cli.mjs update`；UIA 讀取另外受本機 PowerShell 執行政策規管，失敗會降級。

## 每個來源點用

- **Antigravity**：預設執行已安裝官方 `agy.exe usage --json`（若 PATH 缺失，試 `%LOCALAPPDATA%\agy\bin\agy.exe`）。只接受唯一 **Gemini Models** 的 `weekly` 及 `5h`；`remaining_fraction` 轉 `remaining` 百分比，短期重設取官方 UTC。沒有 Gemini Models、只回次數或工作帳戶不可見額度即 pending；不叫模型，絕不讀 Claude/GPT 組、overage 或 credit balance。
- **ChatGPT**：優先可選官方 Codex app-server `account/rateLimits/read`（唯讀 STDIO，無網絡 listener）。**Codex 額度不一定是你想追蹤的 ChatGPT Plus 額度**！預設不使用。要先自行比對相同帳戶、相同週期同兩個百分比；確定同一個池先設 `providers.gpt-plus.codexPoolConfirmed: true`。僅接受 codex bucket、正好 300/10080 分鐘、正確 reset，不用 lifetime/API 帳單。否則只讀已開的 ChatGPT quota panel。
- **Claude**：只認「您的方案／Your plan」，停止在 Duet、額外用量或其他付款區前。選用 Claude Code 官方 status line：在**已確認為同一個訂閱配額**的現有 statusline 配置中串接 `node "/absolute/path/to/providers/claude-statusline.mjs"`。唔會代改設定或覆蓋你原有 statusline。不保留傳入整段 JSON，只存 five_hour/seven_day 及觀測時間到 `%LOCALAPPDATA%\QuotaTrackerV2\claude-quota.json`。設 `claudeExportConfirmed: true` 才讀，過 120 秒不用。不觸發模型談話刷新快取。否則試 scope-limited UIA，再試 `https://claude.ai/settings/usage`；唯有登入正確帳戶及有可辨認具名 region 才採集。
- **Gemini**：直接**背景**打開 [Gemini 用量頁](https://gemini.google.com/usage)，在專用 profile 讀可見 main 的 weekly / short-term / 5-hour 及 accompanying unit、reset；不讀一般聊天頁、不把 API billing／Cloud project／Google AI credits 當 quota。登入重導向、見唔到欄位、標籤不同即 pending。可用 `providers.gemini.dom.accountLabel` 設定要吻合的帳戶按鈕 accessible name；唔需要交畀任何人。
- **Muse**：只認使用者本機開啟的 Muse 桌面免費方案區。只有 `weekly`，`short:null`，不分配 5 小時 reset。**未確認此 Muse 的實際網站，沒有猜網址、沒有使用 Muse DOM**。如果是不同廠牌，舊資料與其他供應商不受影響。
- **優先次序**：官方可用介面 → 個別 App 的 Windows UIA → 指定用量頁可見 DOM → 本地限定範圍 OCR → 人／AI 只補缺失。**Gemini 例外：官方網頁以背景 DOM 優先於 UIA**。互不阻塞失敗：CLI 可並行，需操作桌面的 UIA 讀取串行，最多一次 submit；失敗不會令其他項目回滾。輸出 `sources`（方式或失敗分類）、`completed`、`pending`、`computerUseFor`、`requiresComputerUse`；從不在 log 打出 UI 文字、畫面、憑證。

## 如果 UIA 未能讀取

不啟用新增桌面 reader 時，native app 需已顯示**真正用量面板**，UIA 不會按開設定或切窗。在 Accessibility Insights / Inspect.exe 手動確認 **Group/Pane/Custom** 及其 **Name**，不是整個桌面；按實際名稱填 config：

```json
{"uia":{"processName":"Claude","panelName":"您的方案|Your plan"}}
```

如果 UIA 只輸出「名稱」冇量度值、面板唔唯一、超過 128 文字控制項/8KB，該項唔寫；Electron 有否公開 accessibility tree 取決於目前 App 版本與視窗狀態。Browser process 如要用 UIA，另外必填完整精確 `windowTitle`。DOM 用 `dom.url` + `role`（預設 region）+ `panelName`，只到列入清單的官方 host，再校驗頁面 path。登入／改了語言時在專用 profile 處理。唔會用私人 API、讀網絡 DevTools 封包或匯出瀏覽器資料。

如安裝 Tesseract，可由你先**自行裁剪**該 App 唯一用量區域的 PNG（包括標題和單位，≤2 MB，2 分鐘內，唔好用全螢幕圖），再加 `"ocr":{"png":"C:\\QuotaCrops\\claude-panel.png","lang":"eng+chi_tra"}`。只在本機做 OCR，不會截完整桌面、啟動鏡頭、雲端上傳或自動安裝 OCR。格式／數字模糊一律 pending。首次啟用或 App 更新後宜先 Dry Run 比對畫面。

## 冇專用瀏覽器？一次 JSON 備援

在 owner 版開輪，記下網站真實 runId 和未完成 ID，再執行：

```powershell
.\collect-quota.ps1 -RunId 'COPY-THE-OWNER-RUN-ID' -Pending 'gpt-plus','claude','gemini','antigravity','muse'
```

輸出 `file` 是你的本機 JSON，`submitted:0`（**未寫入**）；可在原已登入的 `?mode=agent` 一次匯入、預覽、提交。此純採集模式不開瀏覽器，因此需要 DOM 的 Gemini 可能 pending。保留原始檔方便憑同一 runId 查收據，勿改採集時間。全部未讀到就不建立空檔。不要用 `getStatus` 的百分比反推新讀數；重複 replay 應回 `DUPLICATE_SKIPPED`，同輪有不同內容則交本人覆核。

## 驗證

```powershell
npm test
pwsh -NoProfile -File .\tests\windows-smoke.ps1
# 完整瀏覽器整合（本機測試庫、所有供應商回應攔截為合成樣本）
# CHROMIUM 指到現有 Chrome 可執行檔；不需要登入。
$env:CHROMIUM = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node tests/browser-integration.mjs
```

見 [實測、限制、官方來源](SUPPORT.md) 和 [兩款操作提示詞](PROMPTS.md)。實際帳戶、權限、App 版本、官方版面會變；未驗證資料不算完成，沒有把 225 秒影片換算成 token。
