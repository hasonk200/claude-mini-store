import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dayDiff, addDays, startOfDay, relDay, weekStart, fromDayKey, dayKey,
  cleanBirthday, nextBirthday, birthdayInfo, upcomingBirthdays,
  followState, followLists, soonWindow, lastContacts,
  searchScore, sectionOf, compareContacts, strokeCount, avatarText,
  waNumber, telHref, weekly, channelCounts, findDuplicates, mergeContact, planImport,
} from '../js/logic.js';
import { normalizeData, purge, ensureGroups, emptyData, cleanContact } from '../js/model.js';

const T = (s) => new Date(s).getTime();
const C = (o) => ({ id: o.id || 'c1', name: 'x', nick: '', org: '', title: '', phones: [], emails: [], address: '', bday: null, groups: [], fav: false, cadence: 0, snoozeUntil: 0, notes: '', ...o });

test('dayDiff counts local days across DST changes', () => {
  // 2026-11-01 夏令時間結束（多倫多）：嗰日有 25 個鐘
  assert.equal(dayDiff(new Date(2026, 9, 31, 23), new Date(2026, 10, 1, 1)), 1);
  assert.equal(dayDiff(new Date(2026, 10, 1, 0, 30), new Date(2026, 10, 2, 0, 10)), 1);
  assert.equal(dayDiff(new Date(2026, 2, 7, 12), new Date(2026, 2, 9, 12)), 2); // 夏令時間開始
  assert.equal(dayDiff(new Date(2026, 11, 8, 23, 59), new Date(2026, 11, 8, 0, 1)), 0);
});

test('relDay speaks plain Cantonese', () => {
  const now = new Date(2026, 11, 8, 15);
  assert.equal(relDay(new Date(2026, 11, 8, 1), now), '今日');
  assert.equal(relDay(new Date(2026, 11, 7, 23), now), '尋日');
  assert.equal(relDay(new Date(2026, 11, 6), now), '前日');
  assert.equal(relDay(new Date(2026, 10, 28), now), '10 日前');
  assert.equal(relDay(new Date(2026, 11, 9), now), '聽日');
  assert.equal(relDay(new Date(2026, 8, 1), now), '3 個月前');
  assert.equal(relDay(new Date(2023, 0, 1), now), '3 年前');
});

test('weekStart is Monday and fromDayKey rejects bad dates', () => {
  assert.equal(dayKey(weekStart(new Date(2026, 11, 8))), '2026-12-07');
  assert.equal(dayKey(weekStart(new Date(2026, 11, 6))), '2026-11-30');
  assert.equal(fromDayKey('2026-02-30'), null);
  assert.equal(dayKey(fromDayKey('2026-03-08')), '2026-03-08');
});

test('birthdays: Feb 29, year handling, age and countdown', () => {
  const now = new Date(2026, 11, 8, 10);
  assert.deepEqual(cleanBirthday({ m: 2, d: 30 }), null);
  assert.deepEqual(cleanBirthday({ m: 2, d: 29, y: 2001 }), { m: 2, d: 29 }); // 2001 唔係閏年，年份唔要
  assert.deepEqual(cleanBirthday({ m: 3, d: 12, y: 1604 }), { m: 3, d: 12 });
  assert.deepEqual(cleanBirthday({ m: 3, d: 12, y: 1994 }), { m: 3, d: 12, y: 1994 });
  assert.equal(dayKey(nextBirthday({ m: 2, d: 29 }, now)), '2027-02-28');
  assert.equal(dayKey(nextBirthday({ m: 2, d: 29 }, new Date(2027, 5, 1))), '2028-02-29');
  const today = birthdayInfo({ m: 12, d: 8, y: 1990 }, now);
  assert.equal(today.days, 0);
  assert.equal(today.age, 36);
  const later = birthdayInfo({ m: 12, d: 7, y: 1990 }, now);
  assert.equal(later.days, 364);
  assert.equal(later.age, 37);
  const list = upcomingBirthdays([C({ id: 'a', name: 'A', bday: { m: 12, d: 20 } }), C({ id: 'b', name: 'B', bday: { m: 12, d: 9 } }), C({ id: 'c', name: 'C', bday: { m: 6, d: 1 } })], now, 30);
  assert.deepEqual(list.map((x) => x.c.id), ['b', 'a']);
});

test('followState: overdue, soon, ok, never, snoozed', () => {
  const now = new Date(2026, 11, 8, 18);
  const log = (daysAgo) => ({ id: 'l', cid: 'c1', at: +addDays(now, -daysAgo), type: 'call' });
  assert.equal(followState(C({ cadence: 0 }), log(400), now).kind, 'none');
  assert.equal(followState(C({ cadence: 30 }), null, now).kind, 'never');
  const over = followState(C({ cadence: 30 }), log(45), now);
  assert.equal(over.kind, 'overdue');
  assert.equal(over.over, 15);
  assert.equal(over.since, 45);
  const soon = followState(C({ cadence: 30 }), log(26), now);
  assert.equal(soon.kind, 'soon');
  assert.equal(soon.left, 4);
  assert.equal(followState(C({ cadence: 30 }), log(10), now).kind, 'ok');
  assert.equal(followState(C({ cadence: 30 }), log(30), now).kind, 'soon'); // 今日到期 = 就快，未算過咗
  assert.equal(followState(C({ cadence: 30 }), log(31), now).kind, 'overdue');
  const sn = followState(C({ cadence: 30, snoozeUntil: +addDays(now, 3) }), log(45), now);
  assert.equal(sn.kind, 'snoozed');
  assert.equal(followState(C({ cadence: 30, snoozeUntil: +addDays(now, -1) }), log(45), now).kind, 'overdue');
  assert.equal(soonWindow(7), 1);
  assert.equal(soonWindow(30), 6);
  assert.equal(soonWindow(365), 7);
});

test('followLists sorts the longest overdue first and ignores deleted logs', () => {
  const now = new Date(2026, 11, 8, 18);
  const a = C({ id: 'a', name: 'Amy', cadence: 30 });
  const b = C({ id: 'b', name: 'Ben', cadence: 7 });
  const logs = [
    { id: '1', cid: 'a', at: +addDays(now, -40), type: 'msg' },
    { id: '2', cid: 'b', at: +addDays(now, -30), type: 'msg' },
    { id: '3', cid: 'b', at: +addDays(now, -1), type: 'msg', deletedAt: 1 },
  ];
  const f = followLists([a, b], logs, now);
  assert.deepEqual(f.overdue.map((x) => x.c.id), ['b', 'a']);
  assert.equal(lastContacts(logs).get('b').id, '2');
});

test('search matches names, nicknames, phone digits, emails, groups and notes', () => {
  const c = C({ name: '陳嘉欣 Karen Chan', nick: '阿欣', org: '多倫多倉庫', phones: [{ label: '手提', value: '+1 (416) 555-0134' }], emails: [{ label: '個人', value: 'karen@example.com' }], notes: '鍾意食泰國菜' });
  assert.ok(searchScore(c, '陳') >= 100);
  assert.ok(searchScore(c, 'chan') > 0);
  assert.ok(searchScore(c, 'KAREN') > 0);
  assert.ok(searchScore(c, '阿欣') > 0);
  assert.ok(searchScore(c, '4165550134') > 0);
  assert.ok(searchScore(c, '555-0134') > 0);
  assert.ok(searchScore(c, 'example.com') > 0);
  assert.ok(searchScore(c, '泰國') > 0);
  assert.ok(searchScore(c, '倉庫') > 0);
  assert.ok(searchScore(c, '朋友', ['朋友']) > 0);
  assert.equal(searchScore(c, '9999'), 0);
  assert.equal(searchScore(c, '陳 9999'), 0);
  assert.ok(searchScore(c, '陳 karen') > searchScore(c, 'karen'));
  assert.ok(searchScore(C({ name: '陳大文' }), '陳') > searchScore(C({ name: '大陳' }), '陳'));
});

test('stroke-order sections for Chinese names, A–Z for English', () => {
  assert.equal(strokeCount('陳'), 11);
  assert.equal(strokeCount('黃'), 12);
  assert.equal(strokeCount('王'), 4);
  assert.deepEqual(sectionOf('陳嘉欣').label, '11 劃');
  assert.deepEqual(sectionOf('karen').label, 'K');
  assert.deepEqual(sectionOf('Élodie').label, 'E');
  assert.deepEqual(sectionOf('(業主)').label, '#');
  const names = ['黃家俊', 'Marco Rossi', '王小明', '陳嘉欣', 'amy', '李志明', '#1'];
  const sorted = names.map((name, i) => C({ id: 'c' + i, name })).sort(compareContacts).map((c) => c.name);
  assert.deepEqual(sorted, ['amy', 'Marco Rossi', '王小明', '李志明', '陳嘉欣', '黃家俊', '#1']);
});

test('avatar text', () => {
  assert.equal(avatarText('陳嘉欣'), '嘉欣');
  assert.equal(avatarText('媽咪'), '媽咪');
  assert.equal(avatarText('Marco Rossi'), 'MR');
  assert.equal(avatarText('karen'), 'K');
  assert.equal(avatarText('  '), '?');
  assert.equal(avatarText('Dr. Patel 家庭醫生'), 'DP');
});

test('WhatsApp numbers get a country code', () => {
  assert.equal(waNumber('+1 416-555-0134'), '14165550134');
  assert.equal(waNumber('416 555 0134'), '14165550134');
  assert.equal(waNumber('9123 4567'), '85291234567');
  assert.equal(waNumber('0085291234567'), '85291234567');
  assert.equal(telHref('+1 (416) 555-0134'), 'tel:+14165550134');
});

test('weekly and channel stats ignore deleted and future logs', () => {
  const now = new Date(2026, 11, 8, 12); // 星期二
  const logs = [
    { id: '1', cid: 'a', at: +new Date(2026, 11, 7, 9), type: 'call' },
    { id: '2', cid: 'a', at: +new Date(2026, 11, 8, 9), type: 'msg' },
    { id: '3', cid: 'b', at: +new Date(2026, 11, 6, 9), type: 'msg' },
    { id: '4', cid: 'b', at: +new Date(2026, 11, 6, 9), type: 'msg', deletedAt: 5 },
    { id: '5', cid: 'b', at: +new Date(2026, 11, 20, 9), type: 'meet' },
  ];
  const w = weekly(logs, now, 4);
  assert.equal(w.length, 4);
  assert.equal(dayKey(w[3].start), '2026-12-07');
  assert.equal(w[3].count, 2);
  assert.equal(w[2].count, 1);
  assert.deepEqual(channelCounts(logs, now, 90), [{ type: 'msg', count: 2 }, { type: 'call', count: 1 }]);
});

test('duplicates by phone tail, email or name', () => {
  const list = [
    C({ id: 'a', name: '陳嘉欣', phones: [{ value: '+1 416 555 0134' }] }),
    C({ id: 'b', name: 'Karen', phones: [{ value: '(416) 555-0134' }] }),
    C({ id: 'c', name: 'Ken', emails: [{ value: 'KEN@example.com' }] }),
    C({ id: 'd', name: '黃家俊', emails: [{ value: 'ken@example.com' }] }),
    C({ id: 'e', name: '獨立' }),
  ];
  const groups = findDuplicates(list).map((g) => g.map((c) => c.id).sort().join(''));
  assert.deepEqual(groups.sort(), ['ab', 'cd']);
});

test('mergeContact fills blanks without overwriting and planImport splits add/update/same', () => {
  const base = C({ id: 'a', name: '陳嘉欣', org: '舊公司', phones: [{ label: '手提', value: '416-555-0134' }], groups: ['g1'], notes: '鍾意食泰國菜' });
  const inc = C({ name: '陳嘉欣', org: '新公司', title: '經理', phones: [{ label: '手提', value: '+1 416 555 0134' }, { label: '公司', value: '647 555 0188' }], groups: ['g2'], notes: '鍾意食泰國菜' });
  const { changed, contact } = mergeContact(base, inc);
  assert.equal(changed, true);
  assert.equal(contact.org, '舊公司');
  assert.equal(contact.title, '經理');
  assert.equal(contact.phones.length, 2);
  assert.deepEqual(contact.groups, ['g1', 'g2']);
  assert.equal(contact.notes, '鍾意食泰國菜');
  const plan = planImport([base], [inc, C({ name: '新朋友' }), C({ name: '陳嘉欣', phones: [{ value: '4165550134' }] })]);
  assert.equal(plan.add.length, 1);
  assert.equal(plan.update.length, 1);
  assert.equal(plan.same.length, 0);
  assert.equal(plan.update[0].next.phones.length, 2);
});

test('normalizeData drops broken records and keeps the newest copy', () => {
  const d = normalizeData({
    contacts: [{ id: 'a', name: '舊', updatedAt: 1 }, { id: 'a', name: '新', updatedAt: 2 }, { id: 'b' }, null, { id: 'c', name: 'C', bday: { m: 13, d: 1 }, phones: ['123 4567'] }],
    logs: [{ id: 'l1', cid: 'a', at: 5, type: 'zzz' }, { id: 'l2', cid: 'a' }],
    settings: { theme: 'neon', layout: 'phone' },
  });
  assert.deepEqual(d.contacts.map((c) => c.name), ['新', 'C']);
  assert.equal(d.contacts[1].bday, null);
  assert.equal(d.contacts[1].phones[0].value, '123 4567');
  assert.equal(d.logs.length, 1);
  assert.equal(d.logs[0].type, 'other');
  assert.equal(d.settings.theme, 'auto');
  assert.equal(d.settings.layout, 'phone');
  assert.equal(d.groups.length, 5);
});

test('purge removes old tombstones and their logs only', () => {
  const now = T('2026-12-08T12:00:00');
  const old = now - 200 * 86400000;
  const d = purge({ contacts: [{ id: 'a', deletedAt: old }, { id: 'b', deletedAt: now - 1000 }, { id: 'c' }], logs: [{ id: '1', cid: 'a' }, { id: '2', cid: 'c' }], groups: [] }, now);
  assert.deepEqual(d.contacts.map((c) => c.id), ['b', 'c']);
  assert.deepEqual(d.logs.map((l) => l.id), ['2']);
});

test('ensureGroups reuses names and stops at eight groups', () => {
  const d = emptyData(1);
  const ids = ensureGroups(d, ['家人', '球友', '球友', '教會'], 1);
  assert.equal(ids[0], 'g_family');
  assert.equal(ids.length, 3);
  assert.equal(d.groups.length, 7);
  ensureGroups(d, ['A', 'B', 'C'], 1);
  assert.equal(d.groups.length, 8);
  assert.equal(new Set(d.groups.map((g) => g.color)).size, 8);
});

test('cleanContact trims and caps fields', () => {
  const c = cleanContact({ id: 'x', name: '  陳  ', phones: [{ label: '', value: ' 123 ' }, { value: '' }], cadence: 30.4, fav: 1 });
  assert.equal(c.name, '陳');
  assert.deepEqual(c.phones, [{ label: '手提', value: '123' }]);
  assert.equal(c.cadence, 30);
  assert.equal(c.fav, true);
  assert.equal(startOfDay(new Date(2026, 0, 1, 15)).getHours(), 0);
});
