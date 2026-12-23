# 寫入、備份與復原：唔扮成一筆跨專案交易

OnTime 同 Orbit 係兩個 Firestore。Firestore 原子交易只涵蓋同一個 database。以下做法係「先存草案 → 喺 OnTime 原子寫入 → 喺 Orbit 完成收據」，唔需要接受任何人傳入任意文件路徑。

1. `uid`、穩定 grant ID 由身份層提供，唔收請求內自行指定嘅帳戶。只准 `users/{uid}/apps/ontime` 同 `ontime-photo-{安全 mealId}`。所有其他 App 一律拒絕。Admin SDK 唔受 Firebase client rules 限制，呢個應用程式檢查唔等於資料庫級權限；部署前要獨立確認 IAM、兩邊線上規則同 operator。
2. 寫請求須有穩定 `requestId`，轉入日誌只用其雜湊；舊 key 配唔同參數或授權人會拒絕。先喺 Orbit 交易保存指令指紋、已經定好 ID／時間嘅更改、原本主文件同涉及刪改嘅相片。內容分做 ≤180 KB gzip 分塊並核對 SHA-256。大過 5 MB 解壓上限、涉及多過四張相或未同步相片，就唔容許呢次操作，唔做一半。
3. 刪除、超過兩筆、超過七日嘅實際紀錄均先預覽。工具回傳具體筆數、首十二筆前後值及原因。預覽 10 分鐘有效，綁定 grant、原指令及同一版本資料；確認時唔再重新猜時間、計 ID 或轉另一筆。當時需授權嗰個操作；auto-only token 唔可確認普通寫入。最近單筆復原唔使繞過同一個對話再確認一次。
4. 喺 **OnTime 同一個交易**讀主文件／只限相關相片，覆核 Firestore 伺服器文件版本與原文，然後同時寫主 JSON、相片增刪、以及一個短期不透明收據標記。主 JSON 保持 1,000,000 bytes 上限，標記喺 JSON **外**，最多 16 個。PWA 用 merge 只更新佢擁有嘅欄位，所以保存、匯出格式無變。服務唔會用變更前嘅數據覆蓋手機新紀錄。碰上另一端剛寫入時寧願回報衝突，重新睇時間線先決定要唔要送新指令。
5. 成功後讀返標記，喺 **Orbit 自己嘅交易**一次過保存已提交收據、該日第一筆已提交 AI 更改之前嘅主檔快照、各欄前後差異同可復原相片，再刪臨時草案。報「已儲存」以前必須過咗呢一步。兩者之間斷線：用**同一 requestId**重送；下一次合法寫入亦會修復已落地嘅待完成收據。唔會重做模型推論、唔會重新執行已經落地嘅變更。舊版 PWA 萬一整份覆蓋走標記，又無已完成 Orbit 收據，會拒絕重播並回 `state-changed-or-unconfirmed`，要先人手核對。
6. 查相只限未刪、已標有相嘅指定餐。手動或其他端再改過紀錄，會拒絕 Undo；餐相另做內容和版本核對。刪相與刪餐、復原相與復原餐都係同一個 OnTime 交易。普通文字修改一定唔會順手清走圖片。`get_meal_photo` 僅代表已授權 client 讀該相，不代表可自行傳俾其他模型。

## 14 日與清理

- 每個**有 AI 寫入**嘅多倫多曆日一個真正寫入前快照。當日冇 AI 改動就唔複製空快照。快照及已提交更改的還原資料只保留 14 日；過期立即唔再提供 Undo。收據與冪等鍵保留用於防止重新落單，基本異動結果唔係完整日記複本。
- 有寫入時，服務喺**自己嘅 UID**內逐批清過期備份、臨時分塊同過期預覽。要令**長期無人開 App**嘅帳戶亦會刪磁碟資料，正式部署前須由專案擁有人喺 **Orbit Firestore** 設並確認 TTL policies 為 ACTIVE：collection groups `backups`、`ontimeAiPayloads`、`proposals`，**只用本服務專用欄位 `ontimeAiExpiresAt`**，唔好用通用欄位或改其他 app 資料。
- Firestore TTL 係非即時物理刪除；唔承諾資料實體逐秒清空。開啟 TTL 可能有刪除費用。未批正式部署前並無設 policy、開 scheduler，也冇改 IAM。上線前的過期行為及費用須驗證。
- 若故障長過還原時限、紀錄損壞、相片未上傳或私密備份讀唔返：停低，唔好用新 requestId 試到成功。唔要使用者傳真實記錄、ID token 或圖片去偵錯。雲端最後同步時間唔等於離線手機嘅最新狀態。

來源：[Firestore transaction](https://firebase.google.com/docs/firestore/manage-data/transactions)、[Commit database path](https://docs.cloud.google.com/firestore/docs/reference/rest/v1/projects.databases.documents/commit)、[Firestore TTL](https://firebase.google.com/docs/firestore/ttl)、[Security Rules 與 server SDK](https://firebase.google.com/docs/firestore/security/get-started)。
