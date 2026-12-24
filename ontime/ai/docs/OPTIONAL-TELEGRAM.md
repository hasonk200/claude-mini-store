# 可選：私人 Telegram 橋（預設完全唔開）

主流程係 [Muse](MUSE-FIRST.md)，冇需要為 OnTime 另外開 Telegram。呢個橋係可選的**本機輪詢程式**，不會把 webhook 加到公開 function，也不會註冊 bot／排程／開帳戶／發訊息，除非**你自己另外選擇**啟用同執行。沒有長期在線裝置就用 Muse 或捷徑。

已有自己 bot、知道實際私聊數字 ID，並同意 OnTime 的草稿和回條會顯示喺 Telegram private chat（**並非端對端加密 secret chat**）先繼續。Bot 只接受一個指定私人對話及同一發送者，只讀最近 10 分鐘發來的非轉發內容。設 `ONTIME_ENABLE_TELEGRAM=true`、`TELEGRAM_OWNER_CHAT_ID`、`TELEGRAM_BOT_TOKEN`、一份獨立可撤銷 OnTime 讀寫 `ONTIME_TELEGRAM_REST_TOKEN`。全部放受保護環境／機密管理，不好放 repo、命令歷史或聊天。程式只連固定 OnTime Firebase URL 同 `api.telegram.org`，不接受自訂回傳機；不會自行變更現有 webhook。

在自己的機器 `cd ontime/ai`、核對依賴和範圍後 `npm ci`，手動執行 `node --import tsx src/telegram.ts --serve`。按 Ctrl+C 停止；需要停權到 OnTime 撤銷專用 token，並在 Telegram 收回該 bot token。程式只將輪詢 offset 寫到本機私人檔，不把原相、token 或日記存檔。重啟／連線中斷可能收到重複聊天通知，但同一事件使用同一 requestId。程式沒有偷偷開排程夜晚找你。

- 文字一定先預覽加按鈕；先查清日期、數字再按「確認」。回條帶「復原」鍵，仍經 OnTime 衝突檢查。
- 語音／相片：bot 先顯示**今次**是否允許這份附件送去 Google 作草稿。只有按「同意今次辨識」才下載；若未另開[外部識別](OPTIONAL-MEDIA.md)，不會自動啟用或買額度。飯相未提供拍攝時刻不會自動用訊息日期充當用餐時刻；收入截圖只抽取候選平台小計。
- 要將 binary **實際附加**到某餐，可在 JPEG 的說明寫 `相片入帳 meal:<審核過的mealId>`。按「附加呢張相」才下載及上傳到 `/api/v1/upload-photo`，不外傳到模型。重按同一附件用同一 requestId。若餐次不清楚／原訊息太舊／需要確認但看不到完整預覽，一律返 OnTime，絕不覆蓋原餐相。
- Telegram 會壓縮相片，有可能不保留 EXIF 或只提供細相；要保存自己選定的清晰圖片，以 PR3 的 OnTime 分享／選相為先。供應商文件：[Telegram Bot API](https://core.telegram.org/bots/api#getupdates)。本 PR **只用模擬 Bot API 和假帳測試**；沒有真 bot、上傳、推送、模型請求或帳單。
