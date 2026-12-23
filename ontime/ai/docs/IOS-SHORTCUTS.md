# iPhone：Siri／捷徑記 OnTime

先做「OnTime 記低」**手動捷徑**：加入「聽寫文字」（或接收分享來的文字）→ 取得目前日期、格式為含時區的 ISO 8601 或 UNIX 毫秒 → 產生 UUID → 「取得 URL 內容」選 POST、JSON、Authorization Bearer。按 [Muse-first](MUSE-FIRST.md) body 填 `text` / `clientNow` / `requestId` / `autoCommit`。第一天 `autoCommit=false` 先試預覽；只有本人核對後再用 `/api/v1/proposals/{id}/confirm`。讀 `spokenSummary` 或「顯示結果」。不喜歡在鎖屏讀私事，可只顯示「已處理」，解鎖後看回條。

再做 **個人自動化**：鬧鐘 → 已停止（不是稍後提醒）→ POST `/api/v1/auto-event`，`trigger=alarm_dismiss`；指定 Wi-Fi 連上 → `wifi_join_home`。**iOS 版本若沒有「離開 Wi-Fi」觸發就不要用「連上其他 Wi-Fi」代替離家**，改用手動「出門」或明確自選的 NFC。睡眠專注開啟 → `sleep_focus_on` 須先啟用相應 OnTime 開關；真係願意以此記入睡先開。背景能否自動執行與各動作權限有關，[Apple 的個人自動化說明](https://support.apple.com/en-ca/guide/shortcuts/apd602971e63/ios)。快捷 token 應分讀寫／只限裝置兩份，不要把有 bearer 的捷徑分享出去。

無 Share Target 的 iPhone 可直接打開 OnTime 餐次選相。無網或鎖屏未容許互動：顯示未送，不自作主張用下一個時刻代替。提醒可用獨立只讀的每日 22:00 捷徑，不要在 iCloud 同步含私密 bearer 的文字檔。
