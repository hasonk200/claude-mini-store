// 日期工具：一律用本地日期字串 YYYY-MM-DD，避免時區令日子錯位。純函式。
import { L } from '../i18n.js';

const pad = (n) => String(n).padStart(2, '0');

/** Date → 'YYYY-MM-DD'（本地時間）。 */
export function toISODate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DD' → 本地中午的 Date（中午避開夏令時間轉換的邊界）。 */
export function fromISODate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function isISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toISODate(fromISODate(s)) === s;
}

export function addDays(iso, n) {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** 一週的第一日。weekStartsOn：1 = 星期一，0 = 星期日。 */
export function startOfWeek(iso, weekStartsOn = 1) {
  const d = fromISODate(iso);
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  return addDays(iso, -diff);
}

export function weekDates(startIso) {
  return Array.from({ length: 7 }, (_, i) => addDays(startIso, i));
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const WEEKDAYS_SHORT = ['日', '一', '二', '三', '四', '五', '六'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const weekdayLabel = (iso) => L(WEEKDAYS, WEEKDAYS_EN)[fromISODate(iso).getDay()];
export const weekdayShort = (iso) => L(WEEKDAYS_SHORT, WEEKDAYS_EN.map((d) => d.slice(0, 3)))[fromISODate(iso).getDay()];
export const weekdayIndex = (iso) => fromISODate(iso).getDay();

export function monthDayLabel(iso) {
  const d = fromISODate(iso);
  return L(`${d.getMonth() + 1}月${d.getDate()}日`, `${MONTHS_EN[d.getMonth()]} ${d.getDate()}`);
}

/** 「12月8日 星期二」「Tuesday, Dec 8」 */
export const dayLabel = (iso) => L(`${monthDayLabel(iso)} ${weekdayLabel(iso)}`, `${weekdayLabel(iso)}, ${monthDayLabel(iso)}`);

/** 「12月7日至13日」「12月28日至1月3日」 */
export function weekRangeLabel(startIso) {
  const a = fromISODate(startIso);
  const b = fromISODate(addDays(startIso, 6));
  if (L(false, true)) {
    const endEn = a.getMonth() === b.getMonth() ? `${b.getDate()}` : `${MONTHS_EN[b.getMonth()]} ${b.getDate()}`;
    const yearEn = a.getFullYear() !== b.getFullYear() ? `, ${b.getFullYear()}` : '';
    return `${MONTHS_EN[a.getMonth()]} ${a.getDate()} – ${endEn}${yearEn}`;
  }
  const tail = a.getMonth() === b.getMonth() ? `${b.getDate()}日` : `${b.getMonth() + 1}月${b.getDate()}日`;
  const year = a.getFullYear() !== b.getFullYear() ? `${a.getFullYear()}年` : '';
  return `${year}${a.getMonth() + 1}月${a.getDate()}日至${tail}`;
}

/** 兩日之間相差幾日（b − a）。 */
export function daysBetween(aIso, bIso) {
  return Math.round((fromISODate(bIso) - fromISODate(aIso)) / 86400000);
}

/** 「今日」「尋日」「前日」「5 日前」「3 個星期前」「2 個月前」「去年」 */
export function relativeDay(iso, todayIso) {
  const n = daysBetween(iso, todayIso);
  if (L(false, true)) {
    if (n === 0) return 'today';
    if (n === 1) return 'yesterday';
    if (n < 0) return n === -1 ? 'tomorrow' : `in ${-n} days`;
    if (n < 14) return `${n} days ago`;
    if (n < 60) return `${Math.floor(n / 7)} weeks ago`;
    if (n < 365) return `${Math.floor(n / 30)} months ago`;
    const y = Math.floor(n / 365);
    return y === 1 ? 'a year ago' : `${y} years ago`;
  }
  if (n === 0) return '今日';
  if (n === 1) return '尋日';
  if (n === 2) return '前日';
  if (n < 0) return n === -1 ? '聽日' : `${-n} 日後`;
  if (n < 14) return `${n} 日前`;
  if (n < 60) return `${Math.floor(n / 7)} 個星期前`;
  if (n < 365) return `${Math.floor(n / 30)} 個月前`;
  return `${Math.floor(n / 365)} 年前`;
}

export const MEALS = [
  { id: 'breakfast', get label() { return L('早餐', 'Breakfast'); }, get question() { return L('今朝食乜？', 'What’s for breakfast?'); } },
  { id: 'lunch', get label() { return L('午餐', 'Lunch'); }, get question() { return L('晏晝食乜？', 'What’s for lunch?'); } },
  { id: 'dinner', get label() { return L('晚餐', 'Dinner'); }, get question() { return L('今晚食乜？', 'What’s for dinner?'); } },
  { id: 'supper', get label() { return L('宵夜', 'Late snack'); }, get question() { return L('宵夜食乜？', 'Late-night snack?'); } },
];
export const MEAL_IDS = MEALS.map((m) => m.id);
export const mealLabel = (id) => (MEALS.find((m) => m.id === id) || MEALS[2]).label;

/** 而家應該諗邊一餐：05–10:59 早餐、11–14:59 午餐、15–20:59 晚餐、其餘宵夜。 */
export function mealForTime(date) {
  const h = date.getHours();
  if (h >= 5 && h < 11) return 'breakfast';
  if (h >= 11 && h < 15) return 'lunch';
  if (h >= 15 && h < 21) return 'dinner';
  return 'supper';
}
