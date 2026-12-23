# 一鍵自動更新（Windows）

原型仍然留在自己電腦；程式先核對原型兩個檔案 SHA-256，在獨立暫存資料夾執行原型原碼，讀取當次才生成的快照後清除暫存。不複製私人路徑或讀數上 Git，不會直接操作 Firestore API。

一次設定：

1. 按 README 安裝鎖定依賴；複製 config.example.json 到 config.json，只保留本機。
2. 在 config.json 填 prototype.directory（你的原型絕對路徑）、collectorSha256 和 uiaSha256（用 PowerShell Get-FileHash -Algorithm SHA256 取得）。更新原型版本時需重新核對兩個 SHA。prototype 未配置或 SHA 不同時，開輪前停止。
3. 執行 update-quota.ps1 -Setup，在專用瀏覽器登入同一帳戶。正式模式必須核實 Firebase 登入，登出／未登入不得落入 localStorage 默默寫錯位置。
4. 可執行 Install-Quota-Shortcut.ps1，傳入 PrototypeDirectory、CollectorSha256、UiaSha256（需要先確認來源）；只更新本機 config prototype 欄位並建立桌面捷徑，不登入網站、不開始正式寫入。或者在 Windows 右鍵 Run-Quota-Once.cmd → 建立捷徑，之後雙擊捷徑（或者執行 update-quota.ps1 -OneClick）。只用既有 owner 頁開輪，再直接調用 quota.preview / quota.submit 一次。未完成輪先補漏；已完整同步的輪才開下一輪。同步未確認不可另開。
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
