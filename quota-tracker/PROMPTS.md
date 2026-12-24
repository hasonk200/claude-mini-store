# Skydiving 操作提示詞

## 首選：程式優先，AI 只補漏

用用戶已開嘅 round。先跑已設定嘅 update-quota.ps1；唔好另外掃所有 App。讀返本輪 runId、逐項收據、pending 及 syncState。已成功或已重播嘅 tracker 唔好再讀、唔好再交。只有 pending 嗰個來源，先去指定嘅用量區確認平台、方案、窗口、已用／剩餘、採集時間及重設值。唔截全屏，唔讀對話，唔讀密碼、Cookie 或 token。模糊、登入唔同帳戶、見唔到單位、讀數過期都唔猜。補交同 runId、同 trackerId 一次。超時先查收據。見到 5/5 或 STOP_ALL_ACTIONS 即停，不要為測試而循環消耗額度。

## 純 Computer Use 後備：只用 AI 協作頁

開 tracker 已有嘅 ?mode=agent；如果未有用戶開好嘅批次就停。只處理畫面列為待辦嘅項。Claude 只讀「您的方案」，排除 Duet 金額；Antigravity 只讀 Gemini Models；Muse 免費方案冇短期限額，唔好填 0%。GPT、Gemini 要分清 weekly 同 short，按來源直接填已用或剩餘，唔人手換算。每項預覽後提交一次；亦可核對一份批量 JSON 再交一次。收據上嘅 runId、項目、數值同時間要對得返；如果出現衝突、無法判定或同步未確認，就停下報告，唔好開新批次或重交五項。唔刪、唔 reset、唔改設定。TASK_COMPLETE 即停。
