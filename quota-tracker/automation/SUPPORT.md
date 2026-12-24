# Windows 收集支援與驗收 · 2026-12-23

最新 Windows 快照橋接及原生 reader 見 [實機驗證分項](WINDOWS-BRIDGE.md)。下面保留 PR #88 時的基線。

**當時真機已讀到 1/5，不等於已向網站提交 1 筆。** 實測沒有寫入正式歷史，沒有登入其他帳戶、讀憑證、切前台或截取桌面。

| 供應商 | 正式支援／可配置入口 | 真機實測（成功和限制分開） |
|---|---|---|
| Antigravity | [官方 usage 命令](https://antigravity.google/docs/cli/commands/usage/)；`agy.exe usage --json`，只認 Gemini Models 兩個窗口 | Windows CLI 1.6.3 的正式 reader 成功，5h、weekly 及 UTC reset 數據齊；收集（不寫網站）3,335 ms。官方輸出回報這次命令未啟動模型回合，沒有 ChatGPT/Claude/Gemini 全帳戶 token 計量。 |
| Gemini | [Gemini 用量管理](https://support.google.com/gemini/answer/16275805?hl=en-CA)／[個人 usage 頁](https://gemini.google.com/usage)，專用背景瀏覽器讀取已登入的版面 | 公開入口在未登入時顯示登入要求；本次未有登入正確帳戶的專用 profile，真實讀數**未驗證**。已測登入後形狀的模擬 DOM，不等同實測 Google 帳戶。 |
| ChatGPT | [OpenAI 官方 Codex app-server](https://developers.openai.com/codex/app-server/)的額度讀取僅在持有人比對同一個配額池後使用；否則取 ChatGPT App 具名用量區 | 真機 ChatGPT 視窗存在，但當時未見唯一用量面板。Codex 可執行檔存在，不代表可替代這個 tracker；沒有讀來冒充 ChatGPT 全方案。 |
| Claude | [官方用量設定](https://support.claude.com/en/articles/9797557-usage-limit-best-practices)、[官方 status line 的 rate_limits](https://code.claude.com/docs/en/statusline)。另支援 App 的「您的方案」及設定頁相符的具名 region | 沒有唯一可見 Claude 原生主視窗，沒有讀到真實數字。statusline 官方格式、跳過 Duet 金額、英文/繁中區塊均以 fixture 驗證；真帳戶須先核對。 |
| Muse | 只取**已確認為該 App**的免費方案百分比。沒有從相似品牌名字推算官方 API／網址；不配置未知 DOM 來源 | 沒有唯一可見 Muse 主視窗。free-plan fixture 通過且不會產生 short 資料；真實 App 計量方向須對照畫面，無法辨認即 pending。 |

原生視窗只用 [Microsoft UI Automation](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/using-ui-automation-for-automated-testing) 取單一 App 的指定用量區。DOM 用 [Playwright 專用持續性瀏覽器](https://playwright.dev/docs/api/class-browsertype#browser-type-launch-persistent-context)，不掛接日常瀏覽器。沒有可確認版面時，請打開正確用量頁或手動補該項，不會掃其他資料當替代。

## 已跑過，並非估算

- **Windows PowerShell 7.7.1 + Node 24.22.1**：`pwsh -NoProfile -File tests/windows-smoke.ps1` 退出碼 0，27/27 供應商及批量流程測試通過，PowerShell AST、.NET UIA root 及缺失 Muse 的 collect 退回 pending 通過。原有系統 Windows PowerShell 5.1 執行政策為 Restricted，未改任何安全政策。
- **實站程式、隔離 localhost 測試資料**：在真正 Chromium 開 owner→agent，四個供應商畫面完全採用 Playwright 合成回應，交同一個 `quota.submit(json)` 寫 4 筆，僅 Muse pending；補上模擬 Muse 後 5/5，再執行零次收集、零次提交。實測四個本機 provider fixtures 的「讀取→preview→一次提交→原輪收據」片段 306 ms；不含瀏覽器冷啟、真實供應商延遲、登入、OCR 或最後人工補讀。
- **不應比較的數字**：225 秒、5 筆重複與 17 格輸入是舊流程使用者提供的基線；306 ms 不可當日常五供應商的完賽時間。尚未證明全流程 ≤45 秒或 Computer Use 配額節省 ≥80%。沒有用 mock 折算真實 token／用量。

## 點樣喺自己配置做公平實測

1. 在隔離版本建立五個同名測試 tracker；要從同一個已登入的本機瀏覽器 profile 開輪。不匯入正式帳本。
2. 先各自核對一次：畫面認證身份、單位「已用／剩餘」、5h/weekly、重設時間與日期。只記讀到與否，毋須把用量截圖加入 PR；有歧義保持 pending。
3. 關閉設定視窗後，在 PowerShell 以 `Measure-Command { .\update-quota.ps1 | Tee-Object -Variable result }` 計包括啟動及關閉的總耗時。另保存工具返回的 sources、elapsedMs、batchSubmissions、pending 與 completed。不做自動重跑；同輪再執行只驗證冪等。
4. 用相同起始狀態、相同 provider / 規則及同一量度範圍記錄至少三輪。另記人手／AI 補漏完成的時點，不能拿腳本結束代替整輪完成。Computer Use 消耗要從其實際用量顯示前後對照，沒有計量則記「未核實」。