import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVCards, toVCard, foldLine, decodeFile, parseBirthday } from '../js/vcard.js';
import { parseCSV, toCSV, contactsToCSV, csvToContacts, parseLooseDate } from '../js/csv.js';

const iphone = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'PRODID:-//Apple Inc.//iPhone OS 17.0//EN',
  'N:陳;嘉欣;;;',
  'FN:陳嘉欣',
  'NICKNAME:阿欣',
  'ORG:多倫多倉庫;夜班部',
  'TITLE:組長',
  'item1.TEL;type=pref:+1 (416) 555-0134',
  'item1.X-ABLabel:_$!<Mobile>!$_',
  'item2.TEL:647 555 0199',
  'item2.X-ABLabel:WhatsApp',
  'EMAIL;type=INTERNET;type=HOME;type=pref:karen@example.com',
  'item3.ADR;type=HOME;type=pref:;;88 Example Road\\nUnit 5;Scarborough;ON;M1B 0A1;Canada',
  'BDAY;X-APPLE-OMIT-YEAR=1604:1604-03-12',
  'NOTE:鍾意食泰國菜\\, 唔食芫茜\\n欠佢一餐飯',
  'CATEGORIES:朋友,舊同學',
  'PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDB',
  ' gNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB',
  'END:VCARD',
].join('\r\n');

const android = [
  'BEGIN:VCARD',
  'VERSION:2.1',
  'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=E9=BB=83;=E5=AE=B6=E4=BF=8A;;;',
  'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=E9=BB=83=E5=AE=B6=E4=BF=8A',
  'TEL;CELL:+14165550111',
  'TEL;HOME:9123 4567',
  'EMAIL;HOME:ken@example.com',
  'NOTE;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=E8=A9=B1=E8=A6=81=E5=B9=AB=E6=89=8B=E6=90=AC=E5=B1=8B=E3=80=82=E8=A9=B1=E8=A6=81=',
  '=E5=B8=B6=E5=95=A4=E9=85=92',
  'BDAY:19910704',
  'END:VCARD',
  '',
  'BEGIN:VCARD',
  'VERSION:2.1',
  'N:;;;;',
  'ORG:Tony 車房',
  'TEL;WORK;VOICE:905-555-0177',
  'END:VCARD',
].join('\r\n');

const v4 = [
  'BEGIN:VCARD',
  'VERSION:4.0',
  'FN:Marco Rossi',
  'N:Rossi;Marco;;;',
  'TEL;VALUE=uri;TYPE="voice,cell":tel:+1-416-555-0142',
  'EMAIL;TYPE=work:marco@example.org',
  'BDAY:--1130',
  'PHOTO:data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'END:VCARD',
].join('\n');

test('reads an iPhone vCard 3.0 with labels, address, no-year birthday, photo', () => {
  const [c] = parseVCards(iphone);
  assert.equal(c.name, '陳嘉欣');
  assert.equal(c.nick, '阿欣');
  assert.equal(c.org, '多倫多倉庫 夜班部');
  assert.equal(c.title, '組長');
  assert.deepEqual(c.phones, [{ label: '手提', value: '+1 (416) 555-0134' }, { label: 'WhatsApp', value: '647 555 0199' }]);
  assert.deepEqual(c.emails, [{ label: '個人', value: 'karen@example.com' }]);
  assert.equal(c.address, '88 Example Road, Unit 5, Scarborough, ON M1B 0A1, Canada');
  assert.deepEqual(c.bday, { m: 3, d: 12 });
  assert.equal(c.notes, '鍾意食泰國菜, 唔食芫茜\n欠佢一餐飯');
  assert.deepEqual(c.groupNames, ['朋友', '舊同學']);
  assert.match(c.photoData, /^data:image\/jpeg;base64,\/9j\/4AAQ/);
  assert.ok(!/\s/.test(c.photoData));
});

test('reads Android vCard 2.1 quoted-printable Chinese with soft line breaks', () => {
  const list = parseVCards(android);
  assert.equal(list.length, 2);
  const [k, t] = list;
  assert.equal(k.name, '黃家俊');
  assert.deepEqual(k.phones.map((p) => p.label), ['手提', '住宅']);
  assert.equal(k.notes, '話要幫手搬屋。話要帶啤酒');
  assert.deepEqual(k.bday, { m: 7, d: 4, y: 1991 });
  assert.equal(t.name, 'Tony 車房');
  assert.deepEqual(t.phones, [{ label: '公司', value: '905-555-0177' }]);
});

test('reads vCard 4.0 uri phones, --MMDD birthdays and data-uri photos', () => {
  const [m] = parseVCards(v4);
  assert.equal(m.name, 'Marco Rossi');
  assert.deepEqual(m.phones, [{ label: '手提', value: '+1-416-555-0142' }]);
  assert.deepEqual(m.emails, [{ label: '公司', value: 'marco@example.org' }]);
  assert.deepEqual(m.bday, { m: 11, d: 30 });
  assert.match(m.photoData, /^data:image\/png;base64,/);
});

test('round-trips our own vCard export', () => {
  const c = {
    name: '陳嘉欣', nick: '阿欣', org: 'A, B; C', title: '', phones: [{ label: '手提', value: '+1 416 555 0134' }, { label: 'WhatsApp', value: '647 555 0199' }],
    emails: [{ label: '公司', value: 'k@example.com' }], address: '88 Example Road, Scarborough', bday: { m: 2, d: 29 },
    notes: '第一行\n第二行，有逗號, 同分號; 同反斜線 \\', fav: true, cadence: 30,
  };
  const text = toVCard(c, { groupNames: ['朋友'] });
  assert.ok(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
  const [back] = parseVCards(text);
  assert.equal(back.name, c.name);
  assert.equal(back.org, c.org);
  assert.deepEqual(back.phones, c.phones);
  assert.deepEqual(back.emails, c.emails);
  assert.equal(back.address, c.address);
  assert.deepEqual(back.bday, { m: 2, d: 29 });
  assert.equal(back.notes, c.notes);
  assert.deepEqual(back.groupNames, ['朋友']);
  assert.equal(back.cadence, 30);
  assert.equal(back.fav, true);
});

test('folding never splits a Chinese character', () => {
  const line = 'NOTE:' + '鍾意食泰國菜'.repeat(20);
  const folded = foldLine(line);
  const parts = folded.split('\r\n ');
  assert.ok(parts.length > 1);
  assert.equal(parts.join(''), line);
  assert.ok(parts.every((p, i) => new TextEncoder().encode(p).length <= (i ? 74 : 75)));
});

test('decodeFile handles BOM, UTF-16 and Big5', () => {
  const utf8 = new TextEncoder().encode('﻿陳嘉欣');
  assert.equal(decodeFile(utf8), '陳嘉欣');
  const u16 = new Uint8Array([0xff, 0xfe, 0x73, 0x96]); // 陳 = U+9673
  assert.equal(decodeFile(u16), '陳');
  const big5 = new Uint8Array([0xb3, 0xaf]); // 陳 in Big5
  assert.equal(decodeFile(big5), '陳');
});

test('parseBirthday formats', () => {
  assert.deepEqual(parseBirthday('1994-03-12'), { m: 3, d: 12, y: 1994 });
  assert.deepEqual(parseBirthday('19940312T000000Z'), { m: 3, d: 12, y: 1994 });
  assert.deepEqual(parseBirthday('--0312'), { m: 3, d: 12 });
  assert.equal(parseBirthday('soon'), null);
  assert.deepEqual(parseLooseDate('3 月 12 日'), { m: 3, d: 12 });
  assert.deepEqual(parseLooseDate('25/12/1990'), { m: 12, d: 25, y: 1990 });
  assert.deepEqual(parseLooseDate('12/25/1990'), { m: 12, d: 25, y: 1990 });
});

test('CSV parser handles quotes, newlines, BOM and semicolons', () => {
  const rows = parseCSV('﻿名字,備註\r\n"陳, 嘉欣","第一行\n第二行 ""引號"""\r\n\r\nKen,\r\n');
  assert.deepEqual(rows, [['名字', '備註'], ['陳, 嘉欣', '第一行\n第二行 "引號"'], ['Ken', '']]);
  assert.deepEqual(parseCSV('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
  const out = toCSV([['+1 416', '=SUM(A1)', 'x,y']]);
  assert.equal(out, "﻿'+1 416,'=SUM(A1),\"x,y\"\r\n");
});

test('CSV round-trip of our own export keeps phones, groups, birthday and last contact', () => {
  const contacts = [{ id: 'a', name: '陳嘉欣', nick: '', org: '', title: '', phones: [{ label: '手提', value: '+1 416 555 0134' }], emails: [], address: '', bday: { m: 3, d: 12 }, groups: ['g1'], fav: true, cadence: 30, notes: 'a,b' }];
  const csv = contactsToCSV(contacts, { groupName: () => '朋友', lastAt: () => new Date(2026, 10, 20, 15).getTime() });
  const [back] = csvToContacts(parseCSV(csv));
  assert.equal(back.name, '陳嘉欣');
  assert.deepEqual(back.phones, [{ label: '手提', value: '+1 416 555 0134' }]);
  assert.deepEqual(back.groupNames, ['朋友']);
  assert.deepEqual(back.bday, { m: 3, d: 12 });
  assert.equal(back.fav, true);
  assert.equal(back.cadence, 30);
  assert.equal(new Date(back.lastAt).getDate(), 20);
  assert.equal(back.notes, 'a,b');
});

test('reads Google Contacts and Outlook CSV headers', () => {
  const google = parseCSV([
    'First Name,Middle Name,Last Name,Nickname,Birthday,Notes,Labels,E-mail 1 - Label,E-mail 1 - Value,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value,Organization Name',
    'Karen,,Chan,阿欣,--03-12,note,* myContacts ::: 朋友 ::: * starred,Home,karen@example.com,Mobile,+1 416-555-0134 ::: +1 647-555-0199,Work,905 555 0177,倉庫',
    '嘉欣,,陳,,1994-03-12,,,,,,,,,',
  ].join('\n'));
  const [g1, g2] = csvToContacts(google);
  assert.equal(g1.name, 'Karen Chan');
  assert.equal(g1.nick, '阿欣');
  assert.deepEqual(g1.bday, { m: 3, d: 12 });
  assert.deepEqual(g1.groupNames, ['朋友']);
  assert.equal(g1.fav, true);
  assert.deepEqual(g1.phones.map((p) => p.value), ['+1 416-555-0134', '+1 647-555-0199', '905 555 0177']);
  assert.deepEqual(g1.phones.map((p) => p.label), ['手提', '手提', '公司']);
  assert.equal(g1.org, '倉庫');
  assert.equal(g2.name, '陳嘉欣');
  const outlook = parseCSV('First Name,Last Name,E-mail Address,Mobile Phone,Business Phone,Company\nMarco,Rossi,marco@example.org,416 555 0142,,Warehouse');
  const [o] = csvToContacts(outlook);
  assert.equal(o.name, 'Marco Rossi');
  assert.deepEqual(o.phones, [{ label: '手提', value: '416 555 0142' }]);
  assert.deepEqual(o.emails, [{ label: '個人', value: 'marco@example.org' }]);
});
