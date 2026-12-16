// 語言：繁體中文（原文，廣東話）、简体中文（普通話用字）、English（逐句翻譯）。
//
// 寫法：L('中文', 'English')。中文一律寫繁體廣東話；简体模式喺最後輸出畫面時，
// 先由 mandarin.js 換做普通話用字，再逐字轉简体（toOut）。
// 個別句子自動轉唔好，可以俾第三個參數：L('易', 'Easy', '简单')（直接寫简体普通話）。

import { toSimplified } from './lib/hans.js';
import { toMandarin } from './lib/mandarin.js';

export const LANGS = [
  { id: 'zh-Hant', label: '繁體中文', short: '繁' },
  { id: 'zh-Hans', label: '简体中文', short: '简' },
  { id: 'en', label: 'English', short: 'EN' },
];
const IDS = LANGS.map((x) => x.id);

let current = 'zh-Hant';

export const lang = () => current;
export const isEn = () => current === 'en';
export const isHans = () => current === 'zh-Hans';

/** 揀一句：英文模式用 en；简体模式有 cn 就用 cn；其餘用中文（简体喺輸出時先轉）。 */
export const L = (zh, en, cn) => (current === 'en' ? en : current === 'zh-Hans' && cn != null ? cn : zh);

/** 繁體廣東話 → 简体普通話。 */
export const toHans = (text) => toSimplified(toMandarin(text));

/** 最後顯示出嚟嘅文字：简体模式轉做普通話用字同简体字，其餘原樣。 */
export const toOut = (text) => (current === 'zh-Hans' ? toHans(text) : text);

/** 跟瀏覽器：中文（大陸、新加坡）用简体，其他中文用繁體，其餘用英文。 */
export function detectLang(langs = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : []) {
  for (const raw of langs) {
    const l = String(raw || '').toLowerCase();
    if (l.startsWith('zh')) return /hans|-cn|-sg|-my/.test(l) && !/hant|-hk|-tw|-mo/.test(l) ? 'zh-Hans' : 'zh-Hant';
    if (l.startsWith('en')) return 'en';
  }
  return 'zh-Hant';
}

/** setting：'auto' | 'zh-Hant' | 'zh-Hans' | 'en'。回傳真正用緊嘅語言。 */
export function setLang(setting) {
  current = IDS.includes(setting) ? setting : detectLang();
  if (typeof document !== 'undefined') document.documentElement.lang = current === 'zh-Hant' ? 'zh-Hant-HK' : current;
  return current;
}
