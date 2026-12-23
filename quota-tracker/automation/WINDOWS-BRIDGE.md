# Windows 原型 → Quota Tracker

最穩陣的入口是**沿用已在你電腦驗證的收集器**。收集器只產生快照；這個橋接工具只把網站同一輪仍缺的項目交給既有 `quota.preview` / `quota.submit`。人工頁、資料格式、Firebase 設定和權限都不用改。

## 先預覽，再提交

首次設定見 [README](README.md)。在獨立瀏覽器的 owner 頁開新一輪，再用 PowerShell：

```powershell
# 兩個路徑改成自己的本機位置
$prototype = 'C:\path\to\quota-prototype'
$bridge = 'C:\path\to\claude-mini-store\quota-tracker\automation'
Push-Location $prototype
try { node .\collect-quota.mjs; if ($LASTEXITCODE) { throw '收集失敗，不可用舊快照' } }
finally { Pop-Location }
$snapshot = Join-Path $prototype 'last-collect.json'
& "$bridge\update-quota.ps1" -Snapshot $snapshot -DryRun
# 檢查本輪 runId、來源和 pending，確認後，快照未過兩分鐘才執行：
& "$bridge\update-quota.ps1" -Snapshot $snapshot
```

- 全新安裝只需一個指令時，可用下文的內建 reader。`collect-quota.mjs` **仍然係你獨立原型的入口**，本 repo 不含你原型內的私人路徑、帳戶選單名稱、帳戶資料或上次快照。
- 支援版本：原型的 `dryRun:true`、`observedAt`、`providers[]`、`records[]`。雙份記錄必須相符、同 ID 各出現一次。只接受成功且單位、數值、時間和來源都明確的讀數。過時、缺欄、尚未確認的 pool 或單一來源失敗，就只把嗰個 tracker 放入 pending。收據已完整則不再讀檔／寫入。
- Codex `limitId=codex` 是 **Codex 池**。就算顯示 Plus，亦不證明等於你想追的 ChatGPT 額度。請先在相同帳戶對照兩個時間窗、用量、重設時間；確實相同（或這張卡本來就要追 Codex）才在私人 `config.json` 設 `providers.gpt-plus.codexPoolConfirmed: true`。未核實的預設是 false，只補 GPT。不要把配置或快照上傳。
- Muse 日期沒有時分，不能當確切午夜，更不是五小時重設。寫入 `short:null`；沒有可表達「僅日期」的既有欄位，故不寫入推測時刻。Antigravity 維持 remaining，由網站換算一次。
- 已開輪才可寫；新一輪由本人開始。更新期間使用本機互斥鎖；原網站交易和 `runId+trackerId` 再阻止多分頁或重播。遇到中斷不要自動重送，先查看原輪收據；只有在確認沒有程序執行之後，才手動清理殘留的 `%LOCALAPPDATA%\QuotaTrackerV2\update.lock`。

## 內建一鍵／排程

照原指令 `.\update-quota.ps1 -DryRun` / `.\update-quota.ps1`。三個桌面 reader（Claude/Gemini/Muse）預設關閉；如要允許暫時切換已開視窗，在私人設定對應的 `desktop.enabled` 設 true。Claude 如需開個人選單，填自己介面顯示的按鈕名為 `desktop.menuLabel`。Gemini 優先在已登入的專用 profile 背景讀官方用量頁；桌面備援只重用已開的一個用量頁籤，核對網址，唔會開新 tab 或輸入網址。三個 UIA reader 串行；CLI 可並行。失敗不強制點擊、不讀聊天、唔重新跑成功的項目。

Windows 工作排程器：動作選 PowerShell 7，參數 `-NoProfile -File "…\automation\update-quota.ps1"`，起始位置 automation；需要原生 UIA 時只在本人登入、桌面解鎖時執行，選「如有執行個體，不要啟動新個體」。使用原型時，把上面的「收集→驗新→提交」放入同一個本機腳本；排程**不應重播固定舊檔**。沒有代你建立任何排程或開啟自動正式寫入。

## 驗證範圍

| 驗證 | 結果 |
|---|---|
| 用戶 Windows 原型原有冷啟快照 | 五個來源、約 10.34 秒；讀取快照格式核對成功，沒有對正式 tracker 寫入。這不是端到端提交時間。 |
| 內建 reader 獨立 Windows 實測 | Antigravity 官方 CLI、Muse 免費方案、Codex 官方池讀到。未獨立證明 ChatGPT 網頁是同一池；Claude、Gemini 的保守 UIA 未辨認當時畫面，已正確標成 pending。兩者可沿用成功的原型快照。 |
| 本機資料保護 | git 忽略配置、快照、鎖；不保存 UI 原文；單一 pending 不影響其他來源。`-DryRun` 不寫 tracker 記錄。 |
| 合成資料，真 Windows + Chrome | 用正式的 PowerShell 包裝入口跑三次：預覽寫 0 筆，第一次提交一個 batch、5 筆，重跑寫 0 筆。重開瀏覽器每個 tracker 各有一筆。這次合成提交連啟動／結束 2,049 ms。 |
| 測試套件 | 62/62 資料、同步與自動化測試通過；其中 36/36 自動化測試另於 Windows 實跑，並通過 PowerShell AST、UIA root 及 pending 備援。舊的四項 DOM＋Muse 補漏瀏覽器案例亦通過。 |
| 帳戶端效能與雲端驗收 | 未用正式帳戶提交，故沒有聲稱雲端寫入成功／實際省 80% token。2,049 ms 為合成本機寫入，不能與 10.34 秒相加當作實測。可在隔離部署先比較同範圍的全流程時間。 |

驗證指令：`node --test ../manual-sync.test.cjs ../tests/core.test.cjs tests/*.test.mjs`；`node tests/windows-bridge-browser.mjs` 在 loopback 用純合成五項快照走 CLI，驗預覽／提交／同輪再跑及重開後的記錄數。可用 `CHROMIUM` 指定自己已安裝的測試瀏覽器。
