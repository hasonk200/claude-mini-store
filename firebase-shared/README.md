# 共用 Firebase 專案嘅 Firestore 規則（未部署）

呢個資料夾放 Firebase 專案 `dicky-quota-tracker-2026` 嘅 Firestore 規則同測試。呢個專案由 3 個 App 共用：

| App | 雲端文件 |
| --- | --- |
| [quota-tracker](../quota-tracker/) | `users/{uid}/apps/quotaTracker` |
| commute-log-temp | `users/{uid}/apps/commute-log-temp` |
| [ontime](../ontime/) | `users/{uid}/apps/ontime`、`users/{uid}/apps/ontime-photo-{餐次 id}` |

心晴手帳（mental-health-journal）用另一個專案，佢嘅規則喺自己資料夾，同呢度無關。

## 規則講咩

- 登入咗嘅本人，先可以讀寫自己 `users/{uid}/apps/` 入面嘅文件。
- 未登入、其他人、其他路徑：一律拒絕。
- 只管「邊個讀寫得」，唔檢查資料內容同大細。

## ⚠️ 狀態：只係入咗 repo，未部署

- 雲端而家用緊嘅，係 Firebase Console 入面嗰份規則。我哋冇登入睇過，所以佢實際係點**未驗證**。
- 部署會即刻影響 3 個 App。部署之前請先做以下幾步：
  1. 喺 Firebase Console → Firestore Database → 規則，將現有規則同 `firestore.rules` 對比。
  2. 用 Rules Playground 試三樣：未登入讀 → 要拒絕；A 讀 B 嘅文件 → 要拒絕；本人讀寫自己嘅文件 → 要准。
  3. 確定冇問題先部署。
- 呢個資料夾特登冇放 `.firebaserc`，以免唔覺意部署咗去真專案。要部署就一定要寫明 `--project`：

  ```bash
  npx firebase deploy --only firestore:rules --project dicky-quota-tracker-2026
  ```

- quota-tracker 喺 Claude artifact 入面用嘅 `data/users/{id}/tracker`，係 Claude 自己嘅資料庫，唔係呢個 Firebase 專案，所以唔受呢份規則影響。

## 點測（本機 emulator，唔會連真雲端）

要 Node 22 或以上，同埋 Java 21。

```bash
npm ci
```

```bash
npm run test:rules
```

- 測試用 `demo-shared-rules` 呢個 demo 專案，唔使登入，亦唔會掂真資料。
- 測試會檢查 5 樣嘢：
  - 本人讀寫得 3 個 App 嘅文件；
  - 本人用 merge 同 transaction 寫都得；
  - 未登入一律唔得；
  - 其他人一律唔得；
  - 其他路徑一律拒絕。
- 2026-12-11 試過故意放寬規則（例如「登入咗就准」、「全部准」、「讀全開」、「路徑放闊」），4 次都有測試失敗，即係測試捉得到。
- 呢度嘅測試未加入 GitHub CI，要自己喺本機跑。
