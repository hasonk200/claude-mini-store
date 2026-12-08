// 分享連結：把一個食譜壓縮放入網址 #/share/...，對方打開就可以加入自己的食譜。純函式（用瀏覽器內建壓縮）。
import { sanitizeRecipe } from './recipe.js';

const SHARE_FIELDS = ['title', 'summary', 'category', 'tags', 'servings', 'prepMinutes', 'cookMinutes', 'difficulty', 'ingredients', 'steps', 'tips', 'source', 'mark', 'glaze', 'photo', 'photoCredit'];
// App 內建的相片（photos/…）對方都有；自己影的相（idb:…）只在這部機，不放入連結。
const isBundledPhoto = (p) => typeof p === 'string' && p.startsWith('photos/');

const toBase64Url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (s) => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

/** 只分享食譜本身；收藏、煮過紀錄、私人筆記和自己影的相不會放入連結。 */
export function shareableFields(recipe) {
  const out = {};
  for (const k of SHARE_FIELDS) if (recipe[k] != null && recipe[k] !== '') out[k] = recipe[k];
  if (!isBundledPhoto(out.photo)) {
    delete out.photo;
    delete out.photoCredit;
  }
  return out;
}

/** 食譜 → 連結片段。'z' 開頭是壓縮過，'j' 開頭是未壓縮（舊瀏覽器）。 */
export async function encodeRecipe(recipe) {
  const json = JSON.stringify(shareableFields(recipe));
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') {
    try {
      return `z${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
    } catch {
      /* 用未壓縮 */
    }
  }
  return `j${toBase64Url(bytes)}`;
}

/** 連結片段 → 清理好的食譜（新 id）。壞連結回傳 null。 */
export async function decodeRecipe(payload) {
  try {
    const s = String(payload || '').trim();
    if (s.length < 2 || s.length > 60000) return null;
    let bytes = fromBase64Url(s.slice(1));
    if (s[0] === 'z') {
      if (typeof DecompressionStream !== 'function') return null;
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    } else if (s[0] !== 'j') return null;
    if (bytes.length > 200000) return null;
    const data = JSON.parse(new TextDecoder().decode(bytes));
    const photo = isBundledPhoto(data.photo) ? data.photo : null;
    return sanitizeRecipe({ ...data, photo, photoCredit: photo ? data.photoCredit : null, favorite: false, cooked: [], notes: '' }, { keepId: false });
  } catch {
    return null;
  }
}
