// Firestore 規則測試：只喺本機 emulator 跑（demo- 專案，唔會連真雲端，冇用真帳戶）。
// 跑法：npm ci，然後 npm run test:rules（要 Java 21）。詳情見 ../../README.md。
const { test, before, after, beforeEach } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const {
  doc,
  collection,
  collectionGroup,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  runTransaction,
  setLogLevel,
} = require('firebase/firestore');

const root = path.join(__dirname, '..', '..');
const { host, port } = require(path.join(root, 'firebase.json')).emulators.firestore;
let env;

before(async () => {
  setLogLevel('error');
  env = await initializeTestEnvironment({
    projectId: 'demo-shared-rules',
    firestore: { rules: fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8'), host, port },
  });
});
after(async () => {
  await env?.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'users/alice/apps/ontime'), { json: '{}' });
  });
});

const alice = () => env.authenticatedContext('alice').firestore();
const bob = () => env.authenticatedContext('bob').firestore();
const anon = () => env.unauthenticatedContext().firestore();

test('本人：三個 App 嘅文件（包括 OnTime 相片）都讀寫得', async () => {
  for (const id of ['ontime', 'ontime-photo-m1', 'quotaTracker', 'commute-log-temp']) {
    await assertSucceeds(setDoc(doc(alice(), `users/alice/apps/${id}`), { json: '{}' }));
    await assertSucceeds(getDoc(doc(alice(), `users/alice/apps/${id}`)));
  }
  await assertSucceeds(getDocs(collection(alice(), 'users/alice/apps')));
  await assertSucceeds(deleteDoc(doc(alice(), 'users/alice/apps/ontime-photo-m1')));
});

test('本人：用 merge 寫（quota-tracker）同 transaction（commute-log-temp）都得', async () => {
  const db = alice();
  await assertSucceeds(
    setDoc(doc(db, 'users/alice/apps/quotaTracker'), { json: '{}' }, { merge: true }),
  );
  const ref = doc(db, 'users/alice/apps/commute-log-temp');
  await assertSucceeds(
    runTransaction(db, async (tx) => {
      await tx.get(ref);
      tx.set(ref, { json: '{"n":1}' });
    }),
  );
});

test('未登入：讀、寫、刪都唔得', async () => {
  await assertFails(getDoc(doc(anon(), 'users/alice/apps/ontime')));
  await assertFails(setDoc(doc(anon(), 'users/alice/apps/ontime'), { json: 'x' }));
  await assertFails(deleteDoc(doc(anon(), 'users/alice/apps/ontime')));
});

test('其他人（bob）：睇唔到、改唔到、刪唔到 alice 嘅資料，亦列唔到', async () => {
  await assertFails(getDoc(doc(bob(), 'users/alice/apps/ontime')));
  await assertFails(setDoc(doc(bob(), 'users/alice/apps/ontime'), { json: 'x' }));
  await assertFails(setDoc(doc(bob(), 'users/alice/apps/quotaTracker'), { json: 'x' }));
  await assertFails(deleteDoc(doc(bob(), 'users/alice/apps/ontime')));
  await assertFails(getDocs(collection(bob(), 'users/alice/apps')));
  await assertFails(getDocs(collectionGroup(bob(), 'apps')));
});

test('其他路徑一律拒絕（包括本人嘅 users/{uid} 文件本身、其他集合）', async () => {
  await assertFails(getDoc(doc(alice(), 'users/alice')));
  await assertFails(setDoc(doc(alice(), 'users/alice'), { x: 1 }));
  await assertFails(setDoc(doc(alice(), 'users/alice/other/x'), { x: 1 }));
  await assertFails(setDoc(doc(alice(), 'public/x'), { x: 1 }));
  await assertFails(getDocs(collectionGroup(alice(), 'apps')));
});
