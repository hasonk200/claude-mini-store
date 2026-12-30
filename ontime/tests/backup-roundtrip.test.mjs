import './_tz.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, replaceAll, get, getRaw, undo, canUndo } from '../js/store.js';
import { clearAll, parseBackup, previewMerge, importJSON, exportJSON } from '../js/actions.js';
import { backupCSV } from '../js/backup.js';
import { workdayOfSession, sessionWorkMs } from '../js/logic.js';
import { mergeData } from '../js/sync.js';

const start = Date.parse('2026-12-31T23:45:30-05:00');
const session = { id:'ny', start, end:start+7200000, breaks:[], workdayManual:true, workdayDate:'2026-12-31', updatedAt:50 };
const data = () => ({ ...emptyData(), sessions:[session],
  meals:[{id:'m', start, name:'湯,"飯"\n宵夜', photo:'data:image/png;base64,AA=='}],
  dayMarks:[{date:'2026-12-30',kind:'off'}] });
const seed = () => replaceAll(data(), {tombstone:false});

for (const format of ['JSON','CSV']) {
  test(format+' 清除後合併舊檔會保留復原，明確取代可跨時區還原', () => {
    seed();
    const text = format === 'JSON' ? exportJSON() : backupCSV(getRaw());
    clearAll();
    const cleared = getRaw();
    assert.deepEqual(previewMerge(parseBackup(text)), {changed:false, skipped:3, removed:0});
    importJSON(text,'merge');
    assert.equal(getRaw(), cleared);
    assert.equal(canUndo(), true);
    assert.ok(undo());
    assert.equal(get().meals[0].photo, data().meals[0].photo);
    clearAll();
    const tz = process.env.TZ;
    try {
      process.env.TZ = 'Asia/Hong_Kong';
      importJSON(text,'replace');
      const s = get().sessions[0];
      assert.equal(s.start, start);
      assert.equal(workdayOfSession(s,get()), '2026-12-31');
      assert.equal(sessionWorkMs(s,start+1e7), 7200000);
      assert.equal(get().meals[0].name, data().meals[0].name);
      assert.equal(mergeData(getRaw(),cleared).sessions[0].start, start);
    } finally { process.env.TZ = tz; }
  });
}
test('合併遇到相同時間的本機刪除、較新的備份刪除和新增', () => {
  const local = data();
  local.meals = [{id:'m',deletedAt:50,updatedAt:50}];
  const incoming = data();
  incoming.meals[0].updatedAt = 50;
  incoming.meals.push({id:'new',start});
  incoming.sessions = [{id:'ny',deletedAt:60,updatedAt:60}];
  assert.deepEqual(previewMerge(incoming,local), {changed:true,skipped:1,removed:1});
  replaceAll(local,{tombstone:false});
  importJSON(JSON.stringify(incoming),'merge');
  assert.deepEqual(get().meals.map(m=>m.id),['new']);
  assert.equal(get().sessions.length,0);
  assert.ok(undo());
  assert.equal(get().sessions[0].id,'ny');
  assert.equal(get().meals.length,0);
});
test('較新的還原資料可勝過舊刪除，重複合併同一份備份不影響復原',()=>{
  const local = data();
  local.sessions = [{id:'ny',deletedAt:20,updatedAt:20}];
  replaceAll(local,{tombstone:false});
  assert.deepEqual(previewMerge(data()),{changed:true,skipped:0,removed:0});
  importJSON(JSON.stringify(data()),'merge');
  assert.equal(get().sessions.length,1);
  importJSON(exportJSON(),'merge');
  assert.ok(undo());
  assert.equal(get().sessions.length,0);
});
