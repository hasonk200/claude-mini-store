// 文字工具：搜尋用的正規化、異體字、簡轉繁（只處理食材常用字）。純函式，瀏覽器和 Node 測試共用。
import { L } from '../i18n.js';
import { tradOf } from './hans.js';

// 同一個食材常見的幾種寫法，統一成一種先比較。
const VARIANTS = {
  蕃: '番', 葱: '蔥', 麪: '麵', 麫: '麵', 鷄: '雞', 綫: '線', 菓: '果',
  // 簡體 → 繁體（食材、煮法常用字）
  鸡: '雞', 鱼: '魚', 虾: '蝦', 猪: '豬', 汤: '湯', 饭: '飯', 酱: '醬', 姜: '薑', 盐: '鹽',
  烧: '燒', 焖: '燜', 炖: '燉', 饺: '餃', 鲜: '鮮', 蚝: '蠔', 鸭: '鴨', 鹅: '鵝', 鲍: '鮑',
  面: '麵', 肠: '腸', 鳗: '鰻', 萝: '蘿', 卜: '蔔', 芦: '蘆', 笋: '筍', 苹: '蘋', 柠: '檸',
  腊: '臘', 凉: '涼', 热: '熱', 卤: '滷', 咸: '鹹', 鲈: '鱸', 鲩: '鯇', 鳝: '鱔', 鸽: '鴿',
  蛎: '蠣', 枣: '棗', 莲: '蓮', 粮: '糧', 麦: '麥', 馄: '餛', 饨: '飩', 馒: '饅', 头: '頭',
  锅: '鍋', 红: '紅', 绿: '綠', 黄: '黃', 蓝: '藍', 鸳: '鴛', 鸯: '鴦', 挞: '撻', 鱿: '魷',
  贝: '貝', 鳕: '鱈', 签: '簽', 丝: '絲', 块: '塊', 条: '條', 个: '個', 张: '張',
  干: '乾', 发: '發', 只: '隻', 台: '台', 里: '裏', 后: '後', 松: '松', 叶: '葉', 谷: '穀',
};
// 其餘简体字用 OpenCC 字表反查（tradOf），所以用简体搜尋、配對一樣搵到繁體內容。
export const foldChar = (ch) => VARIANTS[ch] || tradOf(ch) || ch;

const SPACE_RE = /[\s　]+/g;

/** 把字串變成適合比較的樣子：全形轉半形、細楷、統一異體字、去空白。 */
export function normalize(input) {
  if (input == null) return '';
  let s = String(input).normalize('NFKC').toLowerCase();
  let out = '';
  for (const ch of s) out += foldChar(ch);
  return out.replace(SPACE_RE, '');
}

/** 搜尋字詞：以空白、逗號、頓號分開。 */
export function splitTerms(input) {
  return String(input || '')
    .split(/[\s　,，、;；/]+/)
    .map((t) => normalize(t))
    .filter(Boolean);
}

/** HTML 轉義，所有用戶內容插入畫面前都要經過這裡。 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 去頭尾空白並限制長度。 */
export function clip(value, max) {
  const s = String(value ?? '').trim();
  return s.length > max ? s.slice(0, max) : s;
}

/** 中文名單：「甲、乙和丙」。 */
export function joinList(items, max = Infinity) {
  const list = items.filter(Boolean);
  if (list.length === 0) return '';
  if (list.length > max) return L(`${list.slice(0, max).join('、')}等 ${list.length} 樣`, `${list.slice(0, max).join(', ')} and ${list.length - max} more`);
  if (list.length === 1) return list[0];
  return L(`${list.slice(0, -1).join('、')}和${list[list.length - 1]}`, `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
}
