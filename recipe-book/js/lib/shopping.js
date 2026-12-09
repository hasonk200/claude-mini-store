// 買餸清單：分類、合併份量、常備材料、轉成文字。純函式。
import { L, isEn } from '../i18n.js';
import { normalize } from './text.js';
import { unitInfo, formatAmount } from './ingredients.js';

export const AISLES = [
  { id: 'veg', get label() { return L('蔬菜水果', 'Fruit & veg'); } },
  { id: 'meat', get label() { return L('肉類', 'Meat'); } },
  { id: 'seafood', get label() { return L('魚和海鮮', 'Fish & seafood'); } },
  { id: 'chilled', get label() { return L('蛋、奶、豆腐', 'Eggs, dairy & tofu'); } },
  { id: 'staple', get label() { return L('米麵乾貨', 'Rice, noodles & dry goods'); } },
  { id: 'sauce', get label() { return L('醬料調味', 'Sauces & seasoning'); } },
  { id: 'frozen', get label() { return L('急凍', 'Frozen'); } },
  { id: 'other', get label() { return L('其他', 'Other'); } },
];
export const AISLE_IDS = AISLES.map((a) => a.id);
export const aisleLabel = (id) => (AISLES.find((a) => a.id === id) || AISLES[AISLES.length - 1]).label;

// 關鍵字越長越優先，所以「雞蛋」入蛋奶、「雞粉」入調味、「牛油果」入蔬果。
const RULES = {
  veg: [
    '菜', '蔥', '薑', '蒜', '洋蔥', '番茄', '茄子', '薯', '土豆', '蘿蔔', '甘筍', '椒', '菇', '瓜', '芽', '芹', '粟米', '檸檬',
    '青檸', '橙', '蘋果', '香蕉', '芒果', '士多啤梨', '牛油果', '芫荽', '香菜', '羅勒', '九層塔', '薄荷', '生菜', '菠菜',
    '西蘭花', '椰菜', '白菜', '娃娃菜', '南瓜', '豆角', '荷蘭豆', '四季豆', '蓮藕', '芋', '筍', '柚', '莓', '提子', '梨',
    '桃', '橄欖', '芥蘭', '上海青', '小棠菜', '韭', '豆苗', '沙律菜', '羽衣甘藍', '紅棗', '葡萄', '奇異果', '西柚',
  ],
  meat: ['牛', '豬', '雞', '鴨', '鵝', '羊', '肉', '排骨', '翼', '腩', '扒', '煙肉', '火腿', '腸', '叉燒', '肥牛', '雞髀', '腿'],
  seafood: ['魚', '蝦', '蟹', '帶子', '蜆', '魷', '墨魚', '青口', '蠔', '鱸', '海鮮', '貝', '鮑', '三文魚', '吞拿魚'],
  chilled: [
    '蛋', '雞蛋', '鴨蛋', '皮蛋', '鹹蛋', '牛奶', '鮮奶', '淡奶', '花奶', '煉奶', '忌廉', '奶油', '芝士', '起司', '牛油',
    '乳酪', '豆腐', '腐竹', '腐皮', '豆漿', '泡菜', '帕瑪森',
  ],
  staple: [
    '米', '麵', '意粉', '意大利麵', '烏冬', '河粉', '米粉', '通粉', '粉絲', '麵包', '多士', '吐司', '西米', '豆', '紅豆',
    '綠豆', '黃豆', '冬菇', '乾冬菇', '木耳', '雲耳', '紫菜', '陳皮', '罐', '罐頭', '罐裝', '茶葉', '紅茶', '咖啡', '燕麥',
    '椰漿', '椰奶', '午餐肉', '餐肉', '出前一丁', '公仔麵', '即食麵', '麵粉', '高湯', '芝麻', '花生', '腰果', '杏仁', '粟米片',
    '乾辣椒', '蝦米', '瑤柱', '蜜棗',
  ],
  sauce: [
    '醬', '豆瓣醬', '番茄醬', '番茄膏', '茄汁', '抽', '生抽', '老抽', '醋', '蠔油', '魚露', '料酒', '米酒', '紹興酒', '白酒',
    '酒', '味精', '鹽', '糖', '蜜糖', '冰糖', '片糖', '胡椒', '花椒', '八角', '桂皮', '香葉', '五香粉', '咖喱', '咖哩',
    '辣椒粉', '孜然', '生粉', '粟粉', '油', '麻油', '橄欖油', '食用油', '粟米油', '豉', '雞粉', '雞湯粉', '雞精', '湯粉',
    '香料', '紅椒粉', '煙燻紅椒粉', '牛至', '蒜粉', '黑椒', '芥末', '沙律醬', '蛋黃醬', '可可粉', '泡打粉', '梳打粉', '雲呢拿',
  ],
  frozen: ['急凍', '冷凍', '雪藏', '冰粒', '雪糕', '魚蛋', '魚丸', '餃'],
};
// 英文關鍵字（同樣係長嘅先配對：eggplant 入蔬果、oyster sauce 入調味、coconut milk 入乾貨）。
const RULES_EN = {
  veg: [
    'onion', 'shallot', 'garlic', 'ginger', 'tomato', 'potato', 'carrot', 'bell pepper', 'green pepper', 'red pepper',
    'capsicum', 'chili', 'chilli', 'mushroom', 'shiitake', 'enoki', 'cabbage', 'lettuce', 'broccoli', 'spinach', 'choy',
    'cucumber', 'eggplant', 'aubergine', 'zucchini', 'courgette', 'celery', 'corn', 'lemon', 'lime', 'orange', 'apple',
    'banana', 'mango', 'strawberr', 'berry', 'avocado', 'coriander', 'cilantro', 'basil', 'mint', 'parsley', 'scallion',
    'spring onion', 'green onion', 'leek', 'pumpkin', 'squash', 'bean sprout', 'sprout', 'radish', 'daikon', 'lotus root',
    'bamboo shoot', 'pea', 'snow pea', 'snap pea', 'green bean', 'kale', 'herb', 'pomelo', 'grapefruit', 'grape', 'kiwi',
    'pear', 'peach', 'olive', 'vegetable', 'veggie', 'salad', 'fruit', 'rosemary', 'thyme', 'dill', 'gai lan', 'kailan',
  ],
  meat: [
    'beef', 'pork', 'chicken', 'duck', 'goose', 'lamb', 'mutton', 'meat', 'rib', 'wing', 'belly', 'steak', 'bacon', 'ham',
    'sausage', 'char siu', 'mince', 'thigh', 'drumstick', 'chop', 'loin', 'brisket', 'chuck', 'sirloin', 'shank', 'oxtail',
    'turkey', 'liver', 'breast',
  ],
  seafood: [
    'fish', 'prawn', 'shrimp', 'crab', 'scallop', 'clam', 'squid', 'cuttlefish', 'mussel', 'oyster', 'sea bass', 'bass',
    'salmon', 'tuna', 'cod', 'seafood', 'lobster', 'abalone', 'anchov', 'octopus', 'salted fish',
  ],
  chilled: [
    'egg', 'milk', 'evaporated milk', 'condensed milk', 'cream', 'cheese', 'butter', 'yogurt', 'yoghurt', 'tofu', 'bean curd',
    'tofu skin', 'soy milk', 'kimchi', 'parmesan', 'mozzarella', 'salted egg', 'century egg',
  ],
  staple: [
    'rice', 'noodle', 'spaghetti', 'pasta', 'udon', 'vermicelli', 'macaroni', 'bread', 'toast', 'flour', 'oat', 'bean',
    'red bean', 'mung bean', 'soybean', 'dried shiitake', 'dried mushroom', 'wood ear', 'seaweed', 'nori', 'kelp',
    'tangerine peel', 'tea', 'coffee', 'coconut milk', 'coconut cream', 'luncheon meat', 'spam', 'instant noodle', 'ramen',
    'stock', 'broth', 'chicken stock', 'chicken broth', 'beef stock', 'sesame', 'peanut', 'peanut butter', 'cashew', 'almond',
    'cornflake', 'dried chili', 'dried chilli', 'dried shrimp', 'dried scallop', 'sago', 'tapioca', 'breadcrumb', 'panko',
    'tortilla', 'wrapper', 'glass noodle', 'rice cake', 'chickpea', 'lentil', 'quinoa', 'egg noodle', 'canned', 'red date',
    'jujube', 'goji',
  ],
  sauce: [
    'sauce', 'soy sauce', 'oyster sauce', 'fish sauce', 'hoisin', 'ketchup', 'tomato paste', 'tomato sauce', 'vinegar',
    'wine', 'shaoxing', 'mirin', 'sake', 'msg', 'salt', 'sugar', 'honey', 'pepper', 'white pepper', 'black pepper',
    'peppercorn', 'star anise', 'cinnamon', 'bay leaf', 'five-spice', 'five spice', 'curry', 'curry paste', 'chili powder',
    'chili flakes', 'chili oil', 'chilli flakes', 'doubanjiang', 'bean paste', 'cumin', 'cornstarch', 'corn starch',
    'cornflour', 'potato starch', 'starch', 'oil', 'sesame oil', 'chicken powder', 'bouillon', 'spice', 'paprika', 'oregano',
    'garlic powder', 'onion powder', 'mustard', 'mayonnaise', 'mayo', 'cocoa', 'baking powder', 'baking soda', 'vanilla',
    'gochujang', 'miso', 'sriracha', 'syrup', 'black bean', 'fermented', 'seasoning', 'stock cube', 'rock sugar',
    'rice wine', 'cooking wine', 'rice vinegar', 'chicken powder',
  ],
  frozen: ['frozen', 'ice cube', 'ice cream', 'crushed ice', 'fish ball', 'dumpling'],
};
for (const [aisle, words] of Object.entries(RULES_EN)) RULES[aisle].push(...words);
const RULE_LIST = Object.entries(RULES)
  .flatMap(([aisle, words]) => words.map((w) => ({ aisle, w: normalize(w) })))
  .sort((a, b) => b.w.length - a.w.length);

/** 材料名 → 貨架分類 id。 */
export function aisleFor(name) {
  const n = normalize(name);
  if (!n) return 'other';
  for (const r of RULE_LIST) if (n.includes(r.w)) return r.aisle;
  return 'other';
}

// ---------- 常備材料 ----------

/** 水永遠不加入清單。 */
const WATER = new Set(
  [
    '水', '清水', '熱水', '凍水', '冰水', '滾水', '暖水', '溫水', '開水', '冷水', '水或高湯',
    'water', 'cold water', 'hot water', 'warm water', 'boiling water', 'ice water', 'iced water', 'tap water',
  ].map(normalize),
);
export const DEFAULT_PANTRY = ['鹽', '糖', '油', '生抽', '老抽', '生粉', '胡椒粉', '麻油'];
const PANTRY_ALIASES = {
  油: ['食用油', '生油', '植物油', '花生油', '粟米油', '菜油', 'oil', 'cooking oil', 'vegetable oil', 'neutral oil', 'peanut oil', 'canola oil', 'corn oil'],
  糖: ['白糖', '砂糖', '細砂糖', '幼糖', 'sugar', 'white sugar', 'caster sugar', 'granulated sugar'],
  鹽: ['食鹽', '幼鹽', '海鹽', 'salt', 'sea salt', 'table salt', 'kosher salt'],
  胡椒粉: ['白胡椒粉', '胡椒', '白胡椒', 'white pepper', 'ground white pepper', 'pepper', 'ground pepper'],
  生粉: ['粟粉', '太白粉', '玉米澱粉', '芡粉', 'cornstarch', 'corn starch', 'cornflour', 'potato starch'],
  生抽: ['醬油', '豉油', 'soy sauce', 'light soy sauce'],
  老抽: ['dark soy sauce'],
  麻油: ['sesame oil'],
};
const PANTRY_ALIAS_MAP = new Map(Object.entries(PANTRY_ALIASES).map(([k, v]) => [normalize(k), new Set(v.map(normalize))]));
// 預設常備材料喺英文介面嘅講法（用戶自己加嘅字照原樣顯示）。
const PANTRY_EN = { 鹽: 'Salt', 糖: 'Sugar', 油: 'Oil', 生抽: 'Light soy sauce', 老抽: 'Dark soy sauce', 生粉: 'Cornstarch', 胡椒粉: 'White pepper', 麻油: 'Sesame oil' };
export const pantryLabel = (word) => (isEn() && PANTRY_EN[word]) || word;

export function isWater(name) {
  return WATER.has(normalize(name));
}

/** 這樣材料是否屬於常備材料（只比對完整名稱和常見別名，「蠔油」不會當成「油」）。 */
export function isPantry(name, pantry = DEFAULT_PANTRY) {
  const n = normalize(name);
  if (WATER.has(n)) return true;
  for (const word of pantry) {
    const w = normalize(word);
    if (!w) continue;
    if (n === w) return true;
    if (PANTRY_ALIAS_MAP.get(w)?.has(n)) return true;
  }
  return false;
}

// ---------- 名稱合併 ----------

const NAME_ALIASES = {
  蒜: '蒜頭', 蒜蓉: '蒜頭', 蒜米: '蒜頭', 蒜瓣: '蒜頭', 蒜末: '蒜頭', 大蒜: '蒜頭',
  薑片: '薑', 薑絲: '薑', 薑蓉: '薑', 薑末: '薑', 老薑: '薑', 生薑: '薑',
  蔥花: '蔥', 青蔥: '蔥', 蔥段: '蔥', 香蔥: '蔥',
  蛋: '雞蛋', 西紅柿: '番茄', 土豆: '薯仔', 馬鈴薯: '薯仔', 胡蘿蔔: '甘筍', 紅蘿蔔: '甘筍', 香菜: '芫荽',
};
Object.assign(NAME_ALIASES, {
  'garlic cloves': 'garlic', 'garlic clove': 'garlic', 'minced garlic': 'garlic', 'chopped garlic': 'garlic',
  'ginger slices': 'ginger', 'sliced ginger': 'ginger', 'minced ginger': 'ginger',
  'spring onions': 'spring onion', scallion: 'spring onion', scallions: 'spring onion', 'green onion': 'spring onion',
  'green onions': 'spring onion', eggs: 'egg', 'large eggs': 'egg', 'large egg': 'egg',
});
const ALIAS_MAP = new Map(Object.entries(NAME_ALIASES).map(([k, v]) => [normalize(k), v]));
const PREP = /(碎|片|絲|粒|段|末|蓉|丁)$/u;
// 英文眾數 → 單數（只係合併用嘅鍵）：tomatoes → tomato、ribs → rib。
const singular = (n) => {
  if (!/^[a-z0-9'-]+$/.test(n)) return n;
  if (/ies$/.test(n)) return n.replace(/ies$/, 'y');
  if (/(o|ch|sh|x)es$/.test(n)) return n.replace(/es$/, '');
  if (/[^s]s$/.test(n)) return n.slice(0, -1);
  return n;
};

/** 合併用的鍵：「豬肉碎」「豬肉片」都變成「豬肉」；「eggs」「egg」都變成「egg」。 */
export function canonicalName(name) {
  let n = normalize(name);
  if (ALIAS_MAP.has(n)) return normalize(ALIAS_MAP.get(n));
  const stripped = n.replace(PREP, '');
  if (stripped.length >= 2) n = stripped;
  n = singular(n);
  return ALIAS_MAP.has(n) ? normalize(ALIAS_MAP.get(n)) : n;
}

// ---------- 份量合併 ----------

/** 把一個份量加入 parts；同單位相加，不同重量／容量單位換算後相加。 */
export function addPart(parts, part) {
  const list = parts.map((p) => ({ ...p }));
  if (!part || part.qty == null) {
    if (part && part.vague && !list.some((p) => p.qty == null && p.vague === part.vague)) list.push({ qty: null, qtyMax: null, unit: '', vague: part.vague });
    return list;
  }
  const info = unitInfo(part.unit);
  const same = list.find((p) => p.qty != null && p.unit === part.unit);
  if (same) {
    const hasRange = same.qtyMax != null || part.qtyMax != null;
    const max = (same.qtyMax ?? same.qty) + (part.qtyMax ?? part.qty);
    same.qty += part.qty;
    same.qtyMax = hasRange ? max : null;
    return list;
  }
  if (info && (info.dim === 'mass' || info.dim === 'vol')) {
    const sameDim = list.find((p) => p.qty != null && unitInfo(p.unit)?.dim === info.dim);
    if (sameDim) {
      const toBase = (u) => (info.dim === 'mass' ? unitInfo(u).g : unitInfo(u).ml);
      const baseUnit = info.dim === 'mass' ? '克' : '毫升';
      const a = sameDim.qty * toBase(sameDim.unit);
      const b = part.qty * toBase(part.unit);
      const aMax = (sameDim.qtyMax ?? sameDim.qty) * toBase(sameDim.unit);
      const bMax = (part.qtyMax ?? part.qty) * toBase(part.unit);
      sameDim.qty = a + b;
      sameDim.qtyMax = sameDim.qtyMax != null || part.qtyMax != null ? aMax + bMax : null;
      sameDim.unit = baseUnit;
      if (baseUnit === '克' && sameDim.qty >= 1000) {
        sameDim.qty /= 1000;
        if (sameDim.qtyMax != null) sameDim.qtyMax /= 1000;
        sameDim.unit = '公斤';
      }
      return list;
    }
  }
  list.push({ qty: part.qty, qtyMax: part.qtyMax ?? null, unit: part.unit || '', vague: '' });
  return list;
}

/** 顯示份量：「8 隻」「450 克 + 1 盒」；只有「少許」就顯示少許。name：材料名（決定用中文定英文單位）。 */
export function formatParts(parts, name) {
  const numeric = parts.filter((p) => p.qty != null);
  const show = numeric.length ? numeric : parts.slice(0, 1);
  return show.map((p) => formatAmount({ type: 'item', ...p, approx: false }, name)).filter(Boolean).join(' + ');
}

let counter = 0;
const newId = () => `s_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * 把材料加入清單。incoming：[{ name, qty, qtyMax, unit, vague, note }]，source：{ id, title }（手動加入時省略）。
 * 未剔的同名材料會合併份量；已剔（已買）的不會合併，會另開一項。
 * 回傳 { list, added: 新增或更新的名稱, skipped: 因常備材料略過的名稱 }。
 */
export function addToList(list, incoming, { source = null, pantry = DEFAULT_PANTRY, includePantry = false, aisleOverrides = {} } = {}) {
  const out = list.map((x) => ({ ...x, parts: x.parts.map((p) => ({ ...p })), sources: [...(x.sources || [])] }));
  const added = [];
  const skipped = [];
  for (const ing of incoming) {
    if (!ing || !ing.name) continue;
    if (isWater(ing.name)) continue;
    if (!includePantry && source && isPantry(ing.name, pantry)) {
      if (!skipped.includes(ing.name)) skipped.push(ing.name);
      continue;
    }
    const key = canonicalName(ing.name);
    // 舊清單嘅鍵可能係舊規則計出嚟，所以連名一齊比。
    let item = out.find((x) => !x.checked && (x.key === key || canonicalName(x.name) === key));
    if (!item) {
      item = {
        id: newId(),
        key,
        name: ing.name.trim(),
        parts: [],
        note: '',
        aisle: aisleOverrides[key] || aisleFor(ing.name),
        checked: false,
        sources: [],
        createdAt: Date.now(),
      };
      out.push(item);
    } else if (normalize(item.name) !== normalize(ing.name)) {
      const alias = ALIAS_MAP.get(normalize(ing.name)) || ALIAS_MAP.get(normalize(item.name));
      if (alias) item.name = alias;
    }
    item.parts = addPart(item.parts, ing);
    if (source && !item.sources.some((s) => s.id === source.id)) item.sources.push({ id: source.id, title: source.title });
    if (!added.includes(item.name)) added.push(item.name);
  }
  return { list: out, added, skipped };
}

/** 按貨架分組，未買在前；每組內按加入次序。 */
export function groupByAisle(list) {
  const groups = AISLES.map((a) => ({ ...a, items: [] }));
  for (const item of list) {
    if (item.checked) continue;
    (groups.find((g) => g.id === item.aisle) || groups[groups.length - 1]).items.push(item);
  }
  return groups.filter((g) => g.items.length);
}

/** 轉成可以貼去 WhatsApp 的文字。 */
export function listToText(list, { title = L('買餸清單', 'Shopping list') } = {}) {
  const lines = [title];
  for (const g of groupByAisle(list)) {
    lines.push('', L(`【${g.label}】`, `[${g.label}]`));
    for (const item of g.items) {
      const amount = formatParts(item.parts, item.name);
      lines.push(`□ ${item.name}${amount ? ` ${amount}` : ''}${item.note ? L(`（${item.note}）`, ` (${item.note})`) : ''}`);
    }
  }
  const done = list.filter((x) => x.checked);
  if (done.length) lines.push('', L(`已買：${done.map((x) => x.name).join('、')}`, `Bought: ${done.map((x) => x.name).join(', ')}`));
  return lines.join('\n');
}
