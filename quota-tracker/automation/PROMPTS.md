# 每輪只更新一次

## 1. 純 Computer Use（包括 Skydiving）

只開持有人已開始的 `?mode=agent`。讀出本輪 ID / pending / 收據；不開新輪，沒有 active run 即停。逐個看未完成 App 的用量區域，記下原始已用/剩餘、採集時間連時區及短期重設鐘點或倒數，不自行換算。GPT Plus 核對兩個週期；Claude 只看「您的方案」，排除 Duet；Gemini 在 usage 頁區分 weekly/short；Antigravity 只看 Gemini Models；Muse 免費方案只填每週已用，不填 5 小時資料。讀唔清留 pending，0 不代表缺失。把可確認項目集中為一份 version 1 JSON，只貼一次，先預覽再提交。查該輪每項收據；同輪同項重播為 DUPLICATE_SKIPPED，不是新一筆；衝突不覆蓋。結果不明查收據，不連按、不重播整個流程，更不去人工頁刪除、重設或改設定。看到 5/5 與 STOP_ALL_ACTIONS 即停，不另開新輪。

## 2. 程式優先（首選）

已有本機原型時，用當輪剛產生的 last-collect.json，只做一次 `.\update-quota.ps1 -Snapshot <路徑>`。不要把私人快照交給 AI。未確認 Codex 和 ChatGPT 是同一池就保留 GPT pending；Muse 日期不當確切午夜。否則，持有人開好一輪後執行一次 `.\update-quota.ps1`。等輸出的 `completed, pending, requiresComputerUse, computerUseFor`。submitted 是已記錄，collected 並不等同於已記錄。若 complete/STOP_ALL_ACTIONS 直接停；若只是同步待確認就查收據，不重採或重送。只用 Computer Use 讀 computerUseFor 指明的 App **用量面板**，不用看其他 App、不重跑已完成供應商。把這些額外辨認的項目作一次補交；仍不清楚就報 pending 結束。禁止操作帳戶設定、用量重設、購買、全桌面截圖、cookie／token 或私人 API。回報成功/未完成項目、每步秒數與所用採集方式；用量無實際計量就寫未核實，不能宣稱省 80%。
