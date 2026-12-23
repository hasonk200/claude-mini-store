import { RECORD_KEYS, normalize } from './store.js';
import { dayStart, dateKey } from './time.js';

// 檢查原檔先補舊版預設值；否則損壞的清單會被 normalize 變成空清單，還原時誤刪紀錄。
// 本機備份和同步文件共用，同一清單不允許兩筆重複的識別碼（包括刪除標記）。
const SAFE_ID = /^[^\s<>"'&`\\/]{1,200}$/;
const validDay = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(dayStart(k)) === k;
const time = t => Number.isFinite(t) && Number.isFinite(new Date(t).getTime());
const record = o => !!o && typeof o === 'object' && !Array.isArray(o);
const times = ['start', 'end', 'planStart', 'planEnd', 'expectedEnd', 'out', 'ride', 'arrive', 'leave', 'ride2', 'home'];
export const localImage = photo => typeof photo === 'string' && /^data:image\/(jpeg|png|webp|gif|avif);base64,/i.test(photo);

export function checkBackup(raw) {
  const bad = () => new Error('這個 ONTIME 備份有格式不正確的紀錄，已停止匯入');
  if (!record(raw) || !Array.isArray(raw.sessions) || !Array.isArray(raw.sleeps)) throw bad();
  if ('settings' in raw && !record(raw.settings)) throw bad();
  if (raw.settings?.updatedAt != null && !time(raw.settings.updatedAt)) throw bad();
  for (const k of RECORD_KEYS) {
    if (!(k in raw)) continue;
    if (!Array.isArray(raw[k])) throw bad();
    const keys = new Set();
    for (const x of raw[k]) {
      if (!record(x)) throw bad();
      const key = k === 'dayMarks' ? x.date : x.id;
      if (key == null || keys.has(key)) throw bad();
      keys.add(key);
      for (const f of ['id', 'jobId', 'sessionId', 'shiftId']) {
        if (x[f] != null && (typeof x[f] !== 'string' || !SAFE_ID.test(x[f]))) throw bad();
      }
      for (const f of ['date', 'workdayDate']) if (x[f] != null && !validDay(x[f])) throw bad();
      for (const f of ['deletedAt', 'updatedAt']) if (x[f] != null && !time(x[f])) throw bad();
      if (x.deletedAt) continue;
      if (k === 'templates') {
        for (const f of ['start', 'end']) if (typeof x[f] !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(x[f])) throw bad();
      } else {
        for (const f of times) if (x[f] != null && !time(x[f])) throw bad();
      }
      if (['sessions', 'shifts', 'rests'].includes(k) && !time(x.start)) throw bad();
      if (k === 'shifts' && !(x.end > x.start)) throw bad();
      if (k === 'sleeps' && !time(x.start) && !time(x.planStart) && !time(x.planEnd)) throw bad();
      if (k === 'meals' && x.photo && !localImage(x.photo)) throw bad();
      if (x.breaks != null && (!Array.isArray(x.breaks) ||
          x.breaks.some(b => !record(b) || !time(b.start) || (b.end != null && !time(b.end))))) throw bad();
      for (const f of ['rate', 'income', 'orders']) if (x[f] != null && !Number.isFinite(x[f])) throw bad();
    }
  }
  return normalize(raw);
}

// The spreadsheet report remains separate. Each backup row contains one JSON value.
// JSON escapes embedded line breaks, leaving exactly one physical line per record.
const HEADER = 'OnTime CSV 1,JSON';
const cell = value => '"' + JSON.stringify(value).replace(/"/g, '""') + '"';
export function backupCSV(data) {
  const meta = Object.fromEntries(Object.entries(data).filter(([key]) => !RECORD_KEYS.includes(key)));
  const lines = [HEADER, 'meta,' + cell(meta)];
  for (const key of RECORD_KEYS) for (const record of data[key]) lines.push(key + ',' + cell(record));
  lines.push('total,' + cell(lines.length-2));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
export function decodeCSV(text) {
  const [header, ...rows] = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  if (header !== HEADER) throw Error('請選 OnTime 完整 CSV 備份；工時報表不能還原。');
  const data = Object.fromEntries(RECORD_KEYS.map(k => [k, []]));
  const footer=rows.pop();
  if(footer !== 'total,'+cell(rows.length-1)) throw Error('ONTIME CSV 筆數不符或匯出不完整');
  let meta = false;
  for (const row of rows) {
    const match = /^([A-Za-z]+),"((?:[^"]|"")*)"$/.exec(row);
    if (!match) throw Error('ONTIME CSV 格式錯誤');
    const value = JSON.parse(match[2].replace(/""/g, '"'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('ONTIME CSV 資料不完整');
    if (match[1] === 'meta' && !meta && value.version === 1 && value.settings) {
      for (const [k,v] of Object.entries(value)) if (!RECORD_KEYS.includes(k) && k !== '__proto__') data[k] = v;
      meta = true;
    } else if (RECORD_KEYS.includes(match[1]) && (value.id || value.date)) data[match[1]].push(value);
    else throw Error('ONTIME CSV 資料類別錯誤');
  }
  if (!meta) throw Error('ONTIME CSV 缺少設定');
  return data;
}
