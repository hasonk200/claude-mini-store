# OnTime AI：手動啟用清單（預設關閉）

這份 PR 沒有部署，沒有修改 IAM、讀取正式紀錄、開通計費或建立 Bot。安裝前只開 OnTime，本來的功能照用；「AI 連線」要按一下才會聯絡服務。**開 PR、合併前端、部署後端、授權連線係四件事。**

## 上線前的停步線

1. 在 Firebase Console 確認選中 **dicky-quota-tracker-2026**，比對目前已發佈的 Firestore Rules；repo 內的 firebase-shared/firestore.rules 是樣板，不等於正式規則。OnTime 用戶文件只應准登入的本人讀寫。再到 **dicky-orbit-notes-2026**，在 Firestore 資料庫選單選 **ontime-assistant**（不是 (default)），核實規則全部拒絕客戶端讀寫；ontimeAiOAuth 及 ontimeAiUsers 只存在這個資料庫。Orbit 筆記所在的 (default) 不屬 AI 後端範圍。如果其中一項未核實，**不要部署或授權 AI**。本配置不會覆寫 Orbit 的現有規則。
2. 檢查正式前端的程式來源。GitHub Pages 以 origin 而非路徑隔離，同一帳戶的其他 Pages 也屬同一 origin。不要在同源託管不受信任的程式；需要更嚴格隔離就先部署自己的獨立 HTTPS 網域、更新 consentPage、Firebase Authorized Domains、CSP 與實機驗證。CORS 並非用戶授權。
3. 決定是否接受以下 **IAM 殘餘風險**，並對 runtime identity 的最小權限及帳單作獨立審核。Firestore Admin SDK 繞過客戶端 Rules；縮窄資源庫函式的路徑，不等於 Google IAM 真的只准寫兩個文件。接受不了資料庫層權限，就不要啟用此版本；日後可另作獨立資料庫或以已驗證的用戶身分中介。
4. 先跑全部本地與 emulator 測試，才考慮正式操作。此 codebase 名為 **ontime-ai**，只匯出 **ontimeApi**。勿用泛用 deploy、--force 或順便部署 rules、hosting 或其他 Functions。單獨 codebase 可避免 Firebase 嘗試刪除同一專案其他函式。詳見 [Firebase 多 codebase 官方說明](https://firebase.google.com/docs/functions/organize-functions)。

## 專用身份及資料範圍（人手覆核，不會自動授權）

- 函式明確指定 OnTime 專用 runtime SA：**ontime-ai-runtime@dicky-orbit-notes-2026.iam.gserviceaccount.com**。不可用 Editor / Owner / 預設高權限帳戶。部署者只對該 identity 取得需要的 actAs；runtime 不需要部署、改 IAM 或發行 Firebase 自訂 token。
- **Orbit 專案**：依資料庫限定的自訂 IAM role，只准 Firestore 交易及讀寫資料所需的 datastore.databases.get、datastore.entities.get/create/update/delete/list（列表用於 grants、審計等）。按實際 SDK 環境核實是否需要資料庫 metadata/serviceusage 權限；不要碰其他專案或授予管理索引、規則、備份還原等權限。
- **OnTime 專案**：同一身份只要交易及指定文件讀寫（datastore.databases.get、datastore.entities.get/create/update/delete；不需全庫掃描）。另外 verifyIdToken(...,true) 所需 Firebase Authentication 查閱用戶權限 **firebaseauth.users.get**，用於濾掉已停用或撤回的登入。不需要 Auth 管理員或服務帳戶密鑰。包括 metadata 在內的實際 IAM 要以最小預備環境測試，不要失敗就加 Editor。持續使用 ADC / attached service account，嚴禁把 JSON 金鑰放入 app/repo。
- 應用層只有驗證後的 UID 可用，拒絕客戶端自報 UID/文件路徑。OnTime repository 只會操作 users/{uid}/apps/ontime 或 ontime-photo-{mealId}；OAuth、grant、操作日誌及備份屬 Orbit。Firestore 不支援跨兩專案單一交易。
- [Google：Firestore IAM 所需權限及限制](https://firebase.google.com/docs/firestore/security/iam) · [Firebase 驗證 ID token](https://firebase.google.com/docs/auth/admin/verify-id-tokens) · [檢查已撤回登入](https://firebase.google.com/docs/auth/admin/manage-sessions)。
- Orbit 的短效 OAuth 文件有 expireAt；運作時**立即**拒絕過期資料。若開啟 [Firestore TTL](https://firebase.google.com/docs/firestore/ttl)，只針對獨立 collection group **ontimeAi_requests / ontimeAi_codes / ontimeAi_tokens**，勿套用到一般名稱或 Orbit 其他功能。TTL 實體刪除有延遲及費用；這不是即時撤銷機制。

## 獨立資料庫（部署前先建立）

- AI 的授權、操作日誌、回條及備份全部存於 dicky-orbit-notes-2026 內名為 **ontime-assistant** 的 Firestore 資料庫（Native、Standard、northamerica-northeast2），與 Orbit 筆記的 (default) 分開。資料庫不存在時請求會失敗，不會退回 (default)。
- 規則選全部拒絕客戶端（正式版模式），後端以 Admin SDK 存取。
- runtime identity 在 Orbit 專案的自訂 role 必須加 IAM 條件：`resource.name == "projects/dicky-orbit-notes-2026/databases/ontime-assistant"`。Google Cloud Console 介面不會按此條件攔截，授權後要用後端身份實測讀取 (default) 會被拒。
- 具名資料庫沒有 Firestore 免費額度，讀寫與儲存按用量收費。

## 兩步手動部署

1. 已驗收上述檢查且另行批准部署之後，在 ontime/ai/ 以 .env.example 建立**不入 Git** 的 .env.dicky-orbit-notes-2026。第一次保持 ONTIME_AI_ENABLED=false；不用猜 Cloud Run URL、不輸入 key。專案需適合的 Node 22、region northamerica-northeast2、既有 Blaze 帳單、Artifact Registry/Build/Run 能力；儲存、網絡、部署映像及 Firestore 可能收費。maxInstances=2 不是費用硬上限，須另設預算通知。
2. Windows repo 根目錄人手執行 `Deploy-OnTime-AI.bat reviewed-deploy`；沒有 reviewed-deploy 参数只會顯示指引、不部署。腳本先按 lock 安裝、檢查、測試、build，再只指定單一 codebase/函式的部署。不會加 IAM 權限或啟用第三方服務。一般測試不會代替 emulator 測試。
3. 從 Google Cloud Console 的實際服務頁複製 **ontimeApi 專用 HTTPS 根網址**（不能有路徑、query、用戶名或密碼），填入 ONTIME_AI_ISSUER。瀏覽器自身管理入口是**固定** Cloud Functions project/region/function URL，不接受 query 指定其他主機。勿把帶 /ontimeApi 的 Cloud Functions 路徑或 Orbit 自身 URL 當 OAuth 根 issuer；RFC 8414/9728 的 discovery 需要可由同一服務掌控 .well-known 根路徑。若有 domain mapping 亦須實際檢查。
4. ONTIME_AI_OWNER_UID 填本人 **OnTime** Firebase UID（不要用 email / Orbit UID）。ONTIME_AI_REDIRECT_URIS 只接受實際 Muse／其他已選 MCP 客戶端聲明的**完整 HTTPS callback**；不要猜地址、放星號或任意網域。不填 callback 仍可用限域 REST token，不會有第三方 MCP 客戶端。此版本 OAuth 只支援 public client + PKCE S256，若 Muse 不支援，可用 REST Authorization bearer 流程（或手機捷徑）；不會自動改用較弱驗證。
5. 以上完備才設 ONTIME_AI_ENABLED=true 再以同一單一目標手動 deploy。開 OnTime → 設定 → AI 連線，登入與查看。MCP 應使用此處經 HTTPS 核對後取得的 /mcp 網址；token **只放 Muse 的服務憑證／密鑰欄**，不要放提示詞、URL、聊天、分析或程式碼。可先只讀，確認對應當前人及時間再授予讀寫。
6. 端到端實機檢驗用自選無敏感測試記錄：先查→新增→在 OnTime 對到→撤銷→檢查舊 token 被拒。未部署時無法聲稱測過 Muse、真 Google 帳戶、iPhone/Android、1–2 秒或實際收費。撤銷單一連線即時生效；緊急停用整個功能須將 ONTIME_AI_ENABLED=false 並重新部署，或由管理員停服務。不要用放寬 Rules 或 IAM 來排錯。

## 協議與授權邊界

- MCP resource /mcp 與 REST resource /api/v1 **分開受眾**。OnTime Google ID token 只用於管理，Apps/捷徑只用自己的短期權杖。API key：30 日；OAuth access：至多 1 小時，90 日連線期內可 rotate refresh token。撤銷時逐請求檢查 grant；正在執行中的單筆請求不等同新請求。
- /.well-known/oauth-protected-resource/mcp、/.well-known/oauth-authorization-server 提供發現；/authorize（S256）→ 獨立 connect.html → /token。認可／拒絕原樣保留 state 並附 RFC 9207 iss。公開註冊僅限預先核准的精確 callback；回應依 callback 決定，不採信自稱的客戶端名稱。使用新瀏覽器、Muse 不支援 DCR 等情況，先測該客戶端實際支援何種授權模式。
- AI settings 內產生的手動憑證按用途分 read、read+write、auto-only；auto-only 不能查作息、相片、收入或一般修改。管理需真 OnTime Firebase ID token（檢查撤銷）及固定前端 Origin；所有授權秘密以雜湊查找儲存，絕不寫入日誌或 URL。來源：[MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)、[RFC 9207](https://www.rfc-editor.org/rfc/rfc9207)。

