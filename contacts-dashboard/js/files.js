// 檔案：揀檔案、儲存檔案。
// 一般瀏覽器用 <a download>；喺 Claude 預覽頁就用佢嘅 downloads 能力；兩樣都唔得，介面會俾你改用「複製」。

export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.hidden = true;
    document.body.appendChild(input);
    let done = false;
    const finish = (f) => { if (done) return; done = true; input.remove(); resolve(f); };
    input.addEventListener('change', () => finish(input.files?.[0] || null), { once: true });
    input.addEventListener('cancel', () => finish(null), { once: true });
    input.click();
  });
}

const inClaude = () => typeof globalThis.claude?.use === 'function';

// 喺 Claude 預覽頁：一開頁就問定 downloads 得唔得，撳掣嗰陣唔使等
let downloadsReady = null;
const getDownloads = () => (downloadsReady ??= Promise.resolve(globalThis.claude.use('downloads')).catch(() => null));
if (inClaude()) getDownloads();

// 回傳：
//   'saved'     已經交咗俾瀏覽器下載
//   'declined'  使用者揀咗唔要
//   'type'      呢度唔准下載呢種檔案（例如 Claude 預覽唔收 .vcf）
//   'busy'      已經有個下載確認開緊
//   'failed'    其他原因下載唔到
export async function saveFile(filename, text, mime = 'text/plain') {
  if (inClaude()) {
    const downloads = await getDownloads();
    if (!downloads) return 'failed';
    try {
      await downloads.save({ filename, data: text });
      return 'saved';
    } catch (e) {
      switch (e?.code) {
        case 'declined': return 'declined';
        case 'rejected_extension': case 'extension_not_enabled': return 'type';
        case 'rate_limited': return 'busy';
        default: return 'failed';
      }
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

export function fmtSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// 相片：裁做正方形，縮細到 256 像素，存做 JPEG（一張大約 15–30 KB）。
export async function shrinkImage(src, size = 256) {
  let img;
  if (typeof src === 'string') img = await loadImage(src);
  else {
    try { img = await createImageBitmap(src); } catch { img = await loadImage(URL.createObjectURL(src), true); }
  }
  const w = img.width, h = img.height;
  if (!w || !h) throw new Error('empty');
  const side = Math.min(w, h);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  // 直身相片偏上啲裁，通常塊面喺上半部
  g.drawImage(img, (w - side) / 2, (h - side) * 0.3, side, side, 0, 0, size, size);
  img.close?.();
  return cv.toDataURL('image/jpeg', 0.86);
}

function loadImage(url, revoke = false) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { if (revoke) URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { if (revoke) URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}
