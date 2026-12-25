# Skydiving 操作提示詞

## 首選：程式優先，AI 只補漏

用用戶已開嘅 round。先跑已設定嘅 update-quota.ps1；唔好另外掃所有 App。讀返本輪 runId、逐項收據、pending 及 syncState。已成功或已重播嘅 tracker 唔好再讀、唔好再交。只有 pending 嗰個來源，先去指定嘅用量區確認平台、方案、窗口、已用／剩餘、採集時間及重設值。唔截全屏，唔讀對話，唔讀密碼、Cookie 或 token。模糊、登入唔同帳戶、見唔到單位、讀數過期都唔猜。補交同 runId、同 trackerId 一次。超時先查收據。只當目標輪次真係 `complete` / `STOP_ALL_ACTIONS` 先停；普通輪 5/5，持有人選擇包括 Duet 嘅輪次 6/6，不要為測試而循環消耗額度。

## 純 Computer Use 後備：只用 AI 協作頁

開 tracker 已有嘅 ?mode=agent；如果未有用戶開好嘅批次就停。只處理畫面列為待辦嘅項。Claude 百分比只讀「您的方案」。只當 `DUET_RUN_REQUIRED` 且 `DUET_PENDING`（或持有人明確批准附加 Duet）先獨立記錄 Claude Duet USD，唔可以將佢當 Claude 百分比或五小時欄。只核實 USD 用量同現有上限，未核實日期留空；Antigravity 只讀 Gemini Models；Muse 免費方案冇短期限額，唔好填 0%。GPT、Gemini 要分清 weekly 同 short，按來源直接填已用或剩餘，唔人手換算。每項預覽後提交一次；亦可核對一份批量 JSON 再交一次。收據上嘅 runId、項目、數值同時間要對得返；如果出現衝突、無法判定或同步未確認，就停下報告，唔好開新批次或重交五項。唔刪、唔自行重設供應商帳戶、唔改設定。只有持有人明確確認供應商已重置、提供真實發生時間先可記錄 vendorFullReset；只 GPT Plus 改下一個七日週期。TASK_COMPLETE 即停。
