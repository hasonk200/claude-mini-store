# Quota Tracker · AI 協作 v2

日常：**程式讀數 → 一次預覽／提交 → 只補漏**。唔需要 MCP、額外網站後端或者新 API key。原本人手記錄、總覽、圖表、備份及設定留喺原頁；AI 頁面唔提供刪除、改供應商帳戶設定、新開一輪或備份還原；只可記錄明確確認嘅廠家歸零事件。

## 在外地看額度

每週重置設定跟 AI 協作頁一樣，按多倫多時間計算。倒數旁的日期和時間跟手機所在地顯示。例如冬天多倫多星期三晚上 11 點重置，在香港會顯示星期四中午 12 點。換時區不用改設定。

手動填寫「重置發生時間」時，直接輸入當地時間。儲存時會自動換算成多倫多的星期和鐘點。歷史紀錄保留原來的時間戳。舊版若曾在外地手動設定每週重置時間，請核對一次星期和鐘點，舊資料沒有記下當時所在的時區。

## 第一次使用

1. 部署經確認嘅版本後，由你打開獨立的 [持有人開輪頁](./?mode=owner) →「開啟／繼續本輪」。亦可從現有主頁「開新一輪」連到持有人開輪頁。有未完一輪就續用。完成後，只有獨立開輪頁「開始下一輪」會發出新 ID。**直接開 `?mode=agent` 唔會自行開新一輪**。
2. [Windows 設定、五個來源能力及實機限制](automation/README.md)。設定專用瀏覽器工作階段後，每次用 `.\update-quota.ps1`。首次登入由本人操作。程式不讀瀏覽器 cookie、外掛憑證或私有 API。
3. 唔用本機工具，可直接用 AI 協作頁。每行有獨立輸入、預覽、結果／收據；亦可貼一份 JSON 或揀檔案。Enter 只移動焦點。**預覽唔寫入**。遇錯只補未交項，唔好開第二輪。
4. 有其他 AI？人工設定先加返實際追蹤項目，下一輪會將佢納入清單。API 列出該輪穩定 ID，毋須改手動追蹤器 ID。自動讀取則要獨立安全 adapter；未知 provider 只列為待補，唔會猜測。

**Claude Duet**：喺新一輪前勾選「包括 Claude Duet（USD）」即可 6/6；否則原本五項，同一輪只接受一次選擇性 Duet。Duet USD 同 Claude 百分比獨立。[Duet 合約及相容性](automation/DUET-AGENT.md) · [已確認廠家歸零](automation/VENDOR-RESET.md)。舊版 Windows 專用瀏覽器五項腳本未加入 USD adapter；如用六項輪次，使用支援 Duet 嘅本機視窗版或獨立可視 Duet 輸入卡，不可將其偽作百分比。

[JSON Schema](quota.schema.json) · [示範 JSON](batch.example.json)（日期、數字、runId 僅示例，**不要提交當真實觀察**）

### API

只喺同源頁面內呼叫 `window.quota`，以下介面全部傳回 Promise，冇公開 HTTP 寫入 API。自動化應使用 page.evaluate；唔好將未審核程式貼入瀏覽器 console。

```js
const status = await quota.getStatus();           // runId, pending, completed, total, complete
const trackers = await quota.listTrackers();      // trackerId, sourceId, name, hasShort
const before = await quota.getReceipt(status.runId);
const batch = {version: 1, runId: status.runId, records: observations};
const check = await quota.preview(batch);         // validate 亦唔寫入
const result = await quota.submit(batch);         // 只喺已核對採集值後執行一次
const todo = await quota.getPending(status.runId);
```

可用同一界面送一條或多條。每項結果：`submitted`、`replay`（`DUPLICATE_SKIPPED`，展示原收據）、`conflict`（保留先寫入內容）、`invalid`。預覽有效為 `ready`。整個 envelope 無效會拒絕；單列錯誤不影響其餘有效列。唔因結果未知就再收集全部供應商，先讀收據。收據有 recordId、時間、已用值、resetAt 及獨立儲存狀態。**本機完成 ≠ 雲端確認**；`pending` 請保持同帳戶，連線後等同步。`local` 只喺本機；無法核對會顯示錯誤。

### 換算及去重

- 0% 係有效讀數；有短時窗嘅項目缺讀數（missing／null）只標待補。Muse 冇短窗，應省略或填 null，唔係填 0。
- `remaining` 由網站轉做 used，一次。相對分鐘加喺 `observedAt` 而非提交時間。時間戳一定要連 Z 或 offset。鐘點可用 IANA `timeZone`；唔填則沿用當次觀察固定 offset。時鐘早過採集時間就計次日；遇 DST 重複／不存在時間拒猜，改交明確 `resetAt`。
- `clientKey = runId + ":" + trackerId`，原 v1 log ID 為 `qa2:` 加 clientKey。同一批同內容返原收據；同鍵不同內容唔冚。不同輪相同數字係有效新觀察。原來手打記錄嘅 ID 同內容全部保留。
- 本機用 IndexedDB readwrite transaction 鎖住收據；Web Locks 按同一把鎖合併 localStorage v1 歷史。雲端 Firebase transaction 讀取**最新**原文件 JSON，只合併該批 log，同時更新同帳戶側邊嘅小型批次收據。舊格式無資料遷移，不用覆寫整個資料庫，亦冇改安全規則。原單文件大小限制仍在。
- 手動模式用按記錄 ID 的變更佇列在交易內合併，收到快照會重新套用未確認改動。若舊版頁籤仍開住，舊版本本身不認識新交易協議，**升級後先重新整理所有舊頁籤**。舊嵌入式 host 如果冇 transaction，只存本機並清楚標記而唔冒險覆寫雲端。備份 JSON 包含已寫入 v1 的記錄，不等於可還原整個 AI 批次收據庫。
- 正式 Firebase 只限已發佈嘅正式 origin + 精確路徑。其他來源及預覽一律本機；`?quotaEnv=test` 只接受測試程式注入嘅模擬 Firebase，以 `quotaTracker_test` 為文件名，**唔會載入正式 Firebase SDK**。同正式 GitHub Pages origin 的測試路徑亦有獨立儲存命名空間。避免使用任何正式帳戶做測試。

### 本機試用（唔會部署）

```sh
cd quota-tracker
python -m http.server 8000 --bind 127.0.0.1
# 開 http://127.0.0.1:8000/ ，設定測試追蹤項目；之後開 /?mode=owner 開輪
node --test tests/core.test.cjs manual-sync.test.cjs automation/tests/*.test.mjs
```

[測試及效能](qa/README.md) · [Windows 操作手冊及來源](automation/README.md) · [兩款 AI 操作提示詞](PROMPTS.md)
