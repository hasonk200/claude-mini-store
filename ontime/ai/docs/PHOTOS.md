# Muse 與 OnTime 飯相

## 手機：先存相，再決定要不要交給 AI

1. 已安裝的 Android OnTime PWA：相簿 → 分享 → OnTime。需要先開過網站、完成安裝及離線快取。系統不顯示分享目標、iPhone、電腦都可直接到「用餐 → 揀張飯相 · 自動對餐」。
2. 優先在本機用 JPEG EXIF 拍攝時間。普通選檔有原檔修改時間時可作後備；系統分享的 multipart 並無原檔時間，無 EXIF 會標示「收相時間（未確認）」而先問。可改時間、揀餐或取消。
3. 前後 **90 分鐘（含邊界）**有唯一一餐已確認/未有相，就附到該餐；無接近餐可開新餐。有多餐、可能是計劃餐或現有相片等不確定情形，讓你揀或獨立開餐，不覆蓋已存相片。
4. 存本機後可按「改這一餐／時間」、「改為獨立一餐」或「復原這次加相」。若該餐在另一頁有後續改動則拒絕覆寫。是否已同步看原本的同步面板；離線成功不等於已上雲。
5. 想用 Muse？點「複製給 Muse 的指令」只會複製**文字與餐次 ID**，不會代傳相片。只有你授權的具讀取權工具可按 ID 讀取該張相；請先確認 Muse 接受的連線類型。不要把 bearer token 放在對話、網址或相片備註。

支援裝置可接收單張 JPEG/PNG/WebP，AVIF/HEIF/HEIC 以瀏覽器能解碼為限。相片超過 16 MiB 就不接收。分享原檔僅暫存在裝置（隨機 ID、最多 4 張、不存原始檔名），成功／取消即清；未完成或清理失敗的暫存超過 10 分鐘會在下次開 OnTime 或收相時清理，不保證瀏覽器關閉時有背景計時。正常用餐相片經 Canvas 壓縮另存，已移除原圖 EXIF。瀏覽器或系統不支援 Web Locks 時，用普通選檔。現有雲端備份與同步設定不變。

## REST：只上傳到已指定的空餐次

- `POST /api/v1/upload-photo?mealId=ID&preview=true`。傳圖片原始 bytes，Content-Type 只接受 image/jpeg、image/png、image/webp。Bearer 需 `ontime:write` 並每次帶穩定 `Idempotency-Key`。帳戶從授權取得，禁止在 body 自選 UID。正常 JSON API 大小限制不變。
- 最大 4 MiB、20 MP、任一邊 ≤8192；禁多幀，不接受其他位元類型／偽裝 MIME。伺服器旋轉至正向、重新編成不含 EXIF 的 ≤1280 px、≤256 KiB JPEG。確認時不再傳圖片；失聯重試使用原來的 request ID。
- 收到預覽後向用戶解釋，只有用戶確認才 `POST /api/v1/upload-photo/confirm`，JSON `{"proposalId":"…","requestId":"…"}`。已取消、已過期、帳戶／授權不對或餐次已變更均不可以轉寫其他餐。沒有既有空餐，先選定或建立餐次。既有相片不會被覆蓋。
- 圖片透過 PR2 的指定餐次讀取工具 `get_meal_photo` 取得；清單不帶 base64。禁止自動從聊天抓圖、儲存原圖／座標或記錄請求圖片。

### 可選認菜：預設停用

此功能和 Muse 獨立。純本機分享、普通選檔毋須 AI、金鑰或付費。只有當你自行設定 `ONTIME_MEAL_VISION=gemini`、`ONTIME_MEAL_VISION_MODEL` 和伺服器秘密 `ONTIME_MEAL_VISION_KEY`，按「AI 認菜」並逐次確認，才會呼叫 Google Gemini（可能收費）。`POST /manage/describe-meal-photo` 是 owner-only；傳 `{"mealId":"…","consent":true}`。只發該餐已同步相片的去資訊 JPEG；不傳 GPS、其他用餐、記錄備註、姓名或 UID。最多等 12 秒；看不清回傳空值，不估店名或地點。模型回覆只係建議，核對本機相片、二次確認後才會填入菜名。帳戶未啟用、離線、相片尚未同步，保留原紀錄。未驗證正式提供者、未建立收費帳戶、未替使用者設置金鑰。
