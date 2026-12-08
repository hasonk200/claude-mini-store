// 示範資料：33 位虛構聯絡人（電話用北美 555-01xx 虛構號碼，電郵用 example.com），
// 日期以「而家」為準倒推，所以一打開就有要跟進、就快生日、啱啱聯絡過嘅人。
import { addDays, startOfDay } from './logic.js';

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// [id, 名, 暱稱, 公司, 職位, 群組, 電話, 電郵, 星號, 保持聯絡日數, 最近一次幾多日前, 生日（{ in: 距今日數, y } 或者 [月, 日, 年]）, 備註]
const PEOPLE = [
  ['mom', '媽咪', '', '', '', ['g_family'], ['手提', '+1 416 555 0101'], '', true, 7, 2, { in: 4, y: 1962 }, '星期日通常返屋企食飯。鍾意飲普洱，唔好買太甜嘅嘢俾佢。'],
  ['dad', '爸爸', '', '', '', ['g_family'], ['手提', '+1 416 555 0102'], '', false, 14, 9, { in: 40, y: 1959 }, '退休之後日日去公園行。問佢舊同事嘅近況佢會好開心。'],
  ['sis', '陳詠欣', '家姐', '', '護士', ['g_family'], ['手提', '+1 647 555 0103'], 'winnie.chan@example.com', true, 14, 12, [3, 17, 1988], ''],
  ['bro', '陳俊傑', '細佬', '', '', ['g_family'], ['手提', '+1 647 555 0104'], '', false, 30, 19, [9, 2, 1997], '讀緊電腦，有嘢唔識可以問佢。'],
  ['aunt', '姨媽', '', '', '', ['g_family'], ['住宅', '+1 905 555 0105'], '', false, 30, 47, [6, 8, 1958], '住 Markham，識煲好好味嘅湯。'],
  ['kelvin', '李家豪', 'Kelvin 表哥', '', '軟件工程師', ['g_family'], ['手提', '+1 604 555 0106'], 'kelvin.lee@example.com', false, 90, 128, [11, 2, 1990], '喺溫哥華，夏天可能過嚟多倫多。'],
  ['ken', '黃家俊', '阿 Ken', '', '', ['g_friends'], ['手提', '+1 416 555 0111'], 'ken.wong@example.com', true, 14, 5, [7, 4, 1991], '欠佢一餐飯（上次幫手搬屋）。'],
  ['kiki', '林嘉琪', 'Kiki', '', '', ['g_friends'], ['手提', '+1 647 555 0112'], 'kiki.lam@example.com', true, 14, 11, { in: 12, y: 1993 }, ''],
  ['wai', '梁志偉', '偉仔', '', '', ['g_friends', 'g_school'], ['手提', '+1 416 555 0113'], '', false, 30, 22, { in: 0, y: 1990 }, '中學同學，一齊移民過嚟。'],
  ['jason', '周子朗', 'Jason', '', '', ['g_friends'], ['手提', '+1 647 555 0114'], '', false, 30, 34, [5, 21, 1992], '新工喺 downtown，放工可以約食飯。'],
  ['michelle', 'Michelle Tam', '敏儀', '', '', ['g_friends'], ['手提', '+1 416 555 0115'], 'michelle.tam@example.com', false, 90, 40, [8, 30], ''],
  ['priya', 'Priya Sharma', '', '', '', ['g_friends'], ['手提', '+1 647 555 0116'], '', false, 30, 15, [4, 2, 1994], '鍾意行山，夏天約咗一齊去行山徑。'],
  ['tom', 'Tom Becker', '', '', '', ['g_friends'], ['手提', '+1 416 555 0117'], '', false, 0, 70, null, ''],
  ['daniel', '吳俊文', 'Daniel', '', '', ['g_friends'], ['手提', '+1 647 555 0118'], '', false, 90, 95, [10, 14, 1991], ''],
  ['sisi', '何詠詩', '詩詩', '', '護士', ['g_school'], null, 'sisi.ho@example.com', false, 180, 200, [3, 3, 1991], '中學同班，而家喺香港。時差 13 個鐘，佢夜晚 = 我哋朝早。'],
  ['keung', '馮志強', '', '', '', ['g_school'], null, 'keung.fung@example.net', false, 365, 150, null, ''],
  ['karen', '鄭凱琳', 'Karen', '', '', ['g_school'], null, 'karen.cheng@example.com', false, 180, 60, { in: 26, y: 1991 }, ''],
  ['meiling', '張美玲', '', '', '', ['g_school'], null, 'meiling.cheung@example.org', false, 0, 400, null, ''],
  ['chunyu', '劉振宇', '', '', '', ['g_school'], null, 'chunyu.lau@example.com', false, 365, null, null, '聽講佢都搬咗嚟加拿大，未有聯絡。'],
  ['marco', 'Marco Rossi', '', '倉庫（夜班）', '夜班主管', ['g_work'], ['手提', '+1 905 555 0121'], 'marco.rossi@example.org', true, 30, 3, { in: 22, y: 1984 }, '請假要早兩個星期講。'],
  ['jas', 'Jas Singh', '', '倉庫（夜班）', '同組同事', ['g_work', 'g_friends'], ['手提', '+1 647 555 0122'], '', false, 14, 6, [1, 19], ''],
  ['fai', '張家輝', '阿輝', '倉庫（夜班）', '叉車司機', ['g_work'], ['手提', '+1 416 555 0123'], '', false, 30, 26, [5, 5, 1987], ''],
  ['linda', 'Linda Okafor', '', '倉庫', '人事部', ['g_work'], ['公司', '+1 905 555 0124'], 'linda.okafor@example.org', false, 0, 52, null, 'T4 同假期問題搵佢。'],
  ['kevin', 'Kevin Tran', '', '倉庫（夜班）', '夜班同事', ['g_work'], ['手提', '+1 647 555 0125'], '', false, 0, 8, null, ''],
  ['ho', '麥嘉豪', '豪仔', '外送', 'Uber Eats 外送', ['g_work'], ['手提', '+1 416 555 0126'], '', false, 30, 24, [8, 19, 1995], '知道邊間餐廳出餐快，星期五晚一齊等單。'],
  ['patel', 'Dr. Anita Patel', '家庭醫生', '社區診所', '家庭醫生', ['g_life'], ['公司', '+1 416 555 0131'], '', false, 365, 210, null, '年度身體檢查。'],
  ['landlord', '陳生', '業主', '', '', ['g_life'], ['手提', '+1 416 555 0132'], '', false, 0, 37, null, '每月 1 號交租。熱水爐有問題搵佢。'],
  ['tony', 'Tony 車房', '', "Tony's Auto", '', ['g_life'], ['公司', '+1 905 555 0133'], '', false, 180, 190, null, '3 月尾換返夏天呔。'],
  ['dentist', '林醫生', '牙醫', '', '牙醫', ['g_life'], ['公司', '+1 647 555 0134'], '', false, 180, 170, null, '每半年洗牙。'],
  ['angela', 'Angela Ho', '', '', '地產經紀', ['g_life'], ['手提', '+1 416 555 0135'], 'angela.ho@example.com', false, 0, 300, null, ''],
  ['raymond', 'Raymond Li', '', '', '會計師（報稅）', ['g_life'], ['手提', '+1 905 555 0136'], 'raymond.li@example.com', false, 365, 250, null, '每年 2 月尾 book 時間報稅。'],
  ['sam', 'Sam Lee', '', '', '', [], ['手提', '+1 647 555 0137'], '', false, 0, 18, null, '星期六朝早打籃球。'],
  ['winnie', '何綺雯', '阿雯', '', '', ['g_friends'], ['手提', '+1 416 555 0138'], '', false, 30, 1, [3, 9, 1993], ''],
];

const TYPES = {
  g_family: [['call', 0.5], ['msg', 0.38], ['meet', 0.12]],
  g_friends: [['msg', 0.55], ['meet', 0.3], ['call', 0.15]],
  g_school: [['msg', 0.7], ['email', 0.2], ['call', 0.1]],
  g_work: [['msg', 0.6], ['call', 0.25], ['meet', 0.15]],
  g_life: [['call', 0.65], ['email', 0.25], ['meet', 0.1]],
  none: [['msg', 0.6], ['meet', 0.4]],
};
const NOTES = {
  call: ['傾咗聖誕節安排', '問佢膝頭好返啲未', '講咗搬屋嘅事', '約咗下個星期飲茶', '佢話最近好忙', '傾咗成個鐘'],
  msg: ['send 咗相俾佢', '佢問我幾時得閒', '祝佢生日快樂', '問佢借咗本書', '傾咗工作嘅事'],
  meet: ['一齊飲茶', '去咗佢屋企食飯', '一齊睇戲', '行咗一陣街', '一齊打波'],
  email: ['寄咗相俾佢', '佢寄咗結婚相嚟'],
  other: ['見到佢喺 IG 嘅近況'],
};
const LAST_NOTES = {
  mom: '佢話下個星期日煲湯，叫我返去飲。',
  ken: '一齊飲茶，佢話下年想轉工。',
  marco: '確認咗聖誕節嗰個星期嘅更表。',
  winnie: '傾咗佢個新工，聽落幾開心。',
  sis: '佢話外甥女鋼琴考到八級。',
  kelvin: '佢話夏天可能過嚟。',
  sisi: '佢結婚，send 咗相俾我。',
  tony: '換咗冬天呔，佢話 3 月尾再換返。',
};

export function makeDemo(nowMs = Date.now()) {
  const now = new Date(nowMs);
  const today = startOfDay(now);
  const contacts = [];
  const logs = [];
  let n = 0;
  for (const [key, name, nick, org, title, groups, phone, email, fav, cadence, last, bday, notes] of PEOPLE) {
    const id = `c_demo_${key}`;
    let b = null;
    if (bday && 'in' in bday) {
      const d = addDays(today, bday.in);
      b = { m: d.getMonth() + 1, d: d.getDate(), y: bday.y };
    } else if (Array.isArray(bday)) b = { m: bday[0], d: bday[1], ...(bday[2] ? { y: bday[2] } : {}) };
    const created = +addDays(today, -420 + (n++ % 9) * 3);
    contacts.push({
      id, name, nick, org, title, groups: [...groups],
      phones: phone ? [{ label: phone[0], value: phone[1] }] : [],
      emails: email ? [{ label: '個人', value: email }] : [],
      address: key === 'mom' ? 'Scarborough, Toronto' : key === 'aunt' ? 'Markham, ON' : key === 'patel' ? 'North York, Toronto' : '',
      bday: b, fav, cadence, notes, snoozeUntil: key === 'daniel' ? +addDays(today, 5) : 0,
      photo: false, demo: true, createdAt: created, updatedAt: created,
    });
    if (last == null) continue;
    const r = rng(key.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
    const types = TYPES[groups[0] || 'none'];
    const pick = () => { let x = r(); for (const [t, w] of types) { if ((x -= w) <= 0) return t; } return types[0][0]; };
    const gap = cadence || 45;
    let ago = last;
    let k = 0;
    while ((k === 0 || ago <= 240) && k < 40) {
      const day = addDays(today, -ago);
      const type = k === 0 && key === 'ken' ? 'meet' : pick();
      const hour = type === 'call' ? 18 + Math.floor(r() * 4) : type === 'meet' ? 12 + Math.floor(r() * 8) : 9 + Math.floor(r() * 13);
      day.setHours(hour, Math.floor(r() * 60));
      let at = +day;
      if (at > nowMs) at = nowMs - 3600000 * (1 + Math.floor(r() * 3));
      const note = k === 0 && LAST_NOTES[key] ? LAST_NOTES[key] : r() < 0.35 ? NOTES[type][Math.floor(r() * NOTES[type].length)] : '';
      logs.push({ id: `l_demo_${key}_${k}`, cid: id, type, at, note, demo: true, createdAt: at, updatedAt: at });
      ago += Math.max(1, Math.round(gap * (0.55 + r() * 0.6)));
      k++;
    }
  }
  return { contacts, logs };
}
