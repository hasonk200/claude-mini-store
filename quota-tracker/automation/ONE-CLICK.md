# 一鍵自動更新（Windows）

原型仍然留在自己電腦；程式先核對原型兩個檔案 SHA-256，在獨立暫存資料夾執行原型原碼，讀取當次才生成的快照後清除暫存。不複製私人路徑或讀數上 Git，不會直接操作 Firestore API。

一次設定：

1. 按 README 安裝鎖定依賴；複製 config.example.json 到 config.json，只保留本機。
2. 在 config.json 填 prototype.directory（你的原型絕對路徑）、collectorSha256 和 uiaSha256（用 PowerShell Get-FileHash -Algorithm SHA256 取得）。更新原型版本時需重新核對兩個 SHA。若 Claude 的新版本需從個人選單進入「設定 → 使用量」，可在本機 prototype.claudeMenuLabel 填自己實際顯示的精確個人選單文字（不放上 Git）；程式只導覽至使用量頁，無改設定。prototype 未配置或 SHA 不同時，開輪前停止。
3. 執行 update-quota.ps1 -Setup，在專用瀏覽器登入同一帳戶。正式模式必須核實 Firebase 登入，登出／未登入不得落入 localStorage 默默寫錯位置。
4. 可執行 Install-Quota-Shortcut.ps1，傳入 PrototypeDirectory、CollectorSha256、UiaSha256（需要先確認來源），可選 ClaudeMenuLabel；只更新本機 config prototype 欄位並建立桌面捷徑，不登入網站、不開始正式寫入。或者在 Windows 右鍵 Run-Quota-Once.cmd → 建立捷徑，之後雙擊捷徑（或者執行 update-quota.ps1 -OneClick）。只用既有 owner 頁開輪，再直接調用 quota.preview / quota.submit 一次。未完成輪先補漏；已完整同步的輪才開下一輪。同步未確認不可另開。
5. GPT 預設仍 pending：當且僅當 ChatGPT App 與 Codex 兩個窗口、百分比、重設時間及帳戶均獨立核對，或明確決定卡片追 Codex 時，才私下開啟 codexPoolConfirmed。隔離測試的 GPT slot 可以代表 Codex，不等於正式帳戶的 ChatGPT 已核實。
6. 跨批次拒絕同一 observation：每次 preview 把快照、runId、待提交資料與 preview 摘要綁定；本機 ledger 持久化，不含原本資料。若另開更新後才執行上一次的 -Snapshot，或舊快照仍在兩分鐘期限內但已被另一輪用過，拒絕。不確定提交回覆時先核對本輪收據，不重播所有來源。原型模式每次採集新快照。
7. 若想人手預覽，保留原有 -Snapshot ... -DryRun，並立即以原快照、原輪提交；預覽後替換檔案、變更 pending 或更改配置會拒絕提交。若 preview 已過期，需本人核對後重新預覽：node cli.mjs update --snapshot <新快照> --dry-run --replace-preview；只棄置未提交的舊預覽，保留原先跨批次綁定，不能靠刪 ledger 強行通過。正常 one-click 不經分離人工預覽。

測試：
`node --test ../manual-sync.test.cjs ../tests/core.test.cjs tests/*.test.mjs`
`node tests/windows-bridge-browser.mjs`（5 項合成）
`node tests/one-click-live.mjs`（只有明確提供 QUOTA_PROTOTYPE_DIR、QUOTA_PROTOTYPE_SHA、QUOTA_UIA_SHA 才啟動，僅使用 loopback 的測試頁、全新暫存 profile 和 localStorage，不可連正式帳戶；測試 GPT slot 代表 Codex，不能當作 ChatGPT 同池驗證）。

正常操作無 MCP、無模型推理，原型如遇 App 版面變更，該來源 pending。原型本身仍會採集五個來源；續輪只會把尚欠項目提交。若 Windows 瀏覽器關閉超時，保留互斥鎖並報錯，避免再啟動另一個瀏覽器；確認該程序已結束才處理鎖。不購買額度，沒有 AI fallback 自動啟動。原型程式以本機檔案執行，不擅自升級或修改原碼。

## 2026-12-23 Windows 實測：未達全數驗收

原型收集器 SHA B14E3BB8… 保持不變。測試期間 helper 被更新，原 SHA 3A9FF1E0… 已正確拒絕；逐行核對差異後改用 99FAB0AA…，沒有修改原型。實機直接讀取用 36.399 秒，4/5（Claude pending）。

使用實際 roundFlow（與一鍵 CLI 共用）、真 Windows Chrome、全新 loopback 本機資料，在同一未完成輪連續三次：

| 嘗試 | 採集 | 開輪／採集／preview／提交／核對收據 | 已記錄 | 本次提交 |
|---|---:|---:|---:|---:|
| 1 | 48.402s | 48.996s | 3/5 | 1 batch |
| 2 | 44.221s | 44.704s | 3/5 | 0 |
| 3 | 41.356s | 41.765s | 3/5 | 0 |

Codex、Antigravity、Muse 三筆保留，Claude、Gemini 未讀到，續輪沒有重寫任何已完成項目。隔離 UI 重新讀取記錄數為 1、0、0、1、1；0 筆正式寫入。完成的不同輪數 **0/3**。全流程包括初始 browser 開啟及最終關閉未完成：測試最後關閉逾時、退出碼 1，總歷時 152.93s，故不可把上表當成完整冷啟動速度。Chrome 逾時防護已加入 CLI，仍待實機重新驗證。

ChatGPT App 有視窗，但指定可見額度面板未能唯一定位，未能核對同 Codex 池一致。正式 GPT 留 pending。不啟動模型、不處理私人憑證、不要求 AI 預測剩餘額度。

70/70 單元測試通過（包括原有核心、人工同步、provider、快照綁定、原版原型 pin、owner 選輪、未確認收據拒絕等）；真機尚欠上述三次 5/5 完整驗證。此 PR 為草稿，勿視為已達標部署。

### 集中追查：ChatGPT App vs Codex

真機檢查發現 Windows Start Apps 的 ChatGPT App 註冊套件為 OpenAI.Codex。以 UI Automation 的 ExpandCollapsePattern 打開「使用量」選單，顯示「你的 Plus 方案」，用同一分鐘官方 Codex app-server 的兩個 usage windows 比對。兩個百分比均完全相同（顯示剩餘／已用方向換算後），**2/2**。選單未以 accessibility 提供重設時刻，故兩個 reset 時間尚未核對；仍不可稱全部欄位完全一致，也不自動修改私人 config 的 GPT 池選項。沒有讀取聊天內容、憑證、網絡封包或要求模型回覆。

### 已定位兩個真實版面問題

- Claude 新版從個人 menu 要先點「設定」，再到「使用量」；促銷期間的 ListItem 標籤改成『5 小時限制…』，舊短期 parser 不認得。新 preflight 用確切的 UIA ExpandCollapse/Invoke，不點擊任意連結；只在『您的方案』List 取兩個明確的已使用計數。未知 reset 不作猜測。
- Gemini 原型在另一個隔離 Chrome profile 存在時可能選錯窗。新備援只使用有 MainWindowHandle 的真窗口、唯一精確用量 tab、相符的官方 usage 網址和具名文件，僅限兩個 ListItem，完成後還原原 tab。
- Windows DateTime 的七位小數先標準化至既有 schema 的三位毫秒。網站、Firestore、人工介面未修改。

中間修復版已在同一輪三次安全補齊五筆（25.517s、23.177s、16.237s；記錄數 1、1、1、1、1），但仍非三個獨立完整輪。隔離 Chrome 最後關閉逾時，測試歷時 82.06s。

### 最終覆核（新備援＋毫秒正規化）

真機三個獨立 runId、同一隔離瀏覽器、實際 roundFlow：

| 輪 | 原型採集時間 | 開輪至核對收據（含備援） | 結果 |
|---|---:|---:|---|
| 1 | 31.673s | 33.594s | 5/5 |
| 2 | 17.846s | 19.317s | 5/5 |
| 3 | 14.589s | 16.022s | 5/5 |

每次只提交一次 batch，invalid 0、receipt confirmed；重新讀取 localStorage 每個 tracker 3 筆，總 15 筆，沒有重複、沒有正式寫入。三輪平均開輪到收據約 22.98s。測試用 GPT slot 明確代表 Codex；App 的兩個百分比已核對相符，reset 未核對。隔離 Chrome 停機仍超時，整個測試實際耗時 87.02s、退出碼 1。另做只開／關空隔離 Chrome 的追查：官方 Browser.close 可觸發 context close event，但當時仍有同一 QA profile 的 Chrome 程序，不能當作瀏覽器已完整結束，因此不將這個方法冒充安全修復。僅清理明確屬於測試 profile 的程序。

73/73 單元測試通過。已在 Windows 桌面實際建立 **Quota Tracker - Isolated QA.lnk**，核實目標 Run-Quota-Isolated-Test.cmd 存在、WorkingDirectory 正確、GPT 預設確認旗標 false；未啟動正式更新。此捷徑只會開 loopback 測試環境。正式捷徑仍需完成上述收尾驗收及一次本人登入，使用 Install-Quota-Shortcut.ps1 不加 IsolatedQA 建立；不可直接用測試配置當正式結果。PR 仍保留 draft，沒有部署。
