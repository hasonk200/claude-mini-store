# Quota Window：跟網站共用訂閱設定

網站及 Windows 候選版需配套使用。先發布網站，再更新日常使用的 Windows 程式。舊網站未提供訂閱狀態時，新程式會停在讀取設定，唔會開啟供應商。

1. 關閉 Quota Window；在這個分支打開終端機。
2. 先檢查現有程式：`node quota-tracker/automation/windows/upgrade-installed.mjs --check "<Quota Window 安裝目錄的完整路徑>"`。
3. 確認後改用 `--apply`。安裝器只接受這個版本的程式碼，會備份原檔並核對更新結果。設定、預覽、授權及歷史保持原樣。再次執行不會重複更新。
4. 打開原有捷徑。已停用的項目會顯示灰色，略過讀取、記錄及重試。恢復訂閱後可繼續使用。

在「AI 協作」頁可查看每週重設日。程式只採用來源明示的每週資料；有星期但沒有時間，就保留原本時間。5 小時的重設時間獨立記錄。

驗證網站及同步：`python quota-tracker/qa/subscription_checks.py`（Chromium、Playwright）；驗證本機程式：在獨立副本執行 `node --test quota-flow.test.mjs`。
