// Parse only EXIF DateTimeOriginal (+ OffsetTimeOriginal, when supplied).
// Never read GPS. Unbounded offsets, unsupported TIFFs and corrupt dates fail closed.
const validMs = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
function wallTime(text, offset) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text || '');
  if (!m) return null;
  const [y,mo,d,h,mi,s] = m.slice(1).map(Number);
  if (y < 1970 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  // Without a recorded offset EXIF is a device-local wall time, not UTC.
  const z = new Date(Date.UTC(y, mo-1, d, h, mi, s));
  if (z.getUTCMonth() !== mo-1 || z.getUTCDate() !== d) return null;
  if (offset) {
    const o = /^([+-])(\d\d):(\d\d)$/.exec(offset);
    if (!o || +o[2] > 14 || +o[3] > 59 || (+o[2] === 14 && +o[3] !== 0)) return null;
    return z.getTime() - (o[1] === '+' ? 1 : -1) * (+o[2]*60 + +o[3]) * 60000;
  }
  const local = new Date(y,mo-1,d,h,mi,s);
  return local.getHours() === h && local.getDate() === d ? local.getTime() : null;
}

export function exifOriginal(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const v = new DataView(b.buffer,b.byteOffset,b.byteLength);
  if (b.length < 4 || b[0] !== 255 || b[1] !== 216) return null;
  for (let p=2; p+4 <= b.length;) {
    if (b[p++] !== 255) break;
    while (b[p] === 255) p++;
    if (p + 3 > b.length) break;
    const tag=b[p++];
    if (tag === 0xda || tag === 0xd9) break;
    if (tag === 1 || (tag >= 0xd0 && tag <= 0xd7)) continue;
    const n=v.getUint16(p), end=p+n; if(n<2 || end>b.length) break;
    const start=p+2; p=end;
    if (tag !== 0xe1 || n < 16 || String.fromCharCode(...b.slice(start,start+6)) !== 'Exif\0\0') continue;
    const t=start+6, little=b[t]===0x49 && b[t+1]===0x49;
    if(!little && !(b[t]===0x4d && b[t+1]===0x4d)) continue;
    const u16=i=>v.getUint16(i,little), u32=i=>v.getUint32(i,little);
    if(t+8>end || u16(t+2)!==42) continue;
    const entry = (offset,id) => {
      const at=t+offset;
      if(offset<8 || at+2>end) return null;
      const count=u16(at);
      if(count>1024 || at+2+count*12>end) return null;
      for(let i=0;i<count;i++){ const j=at+2+12*i; if(u16(j)===id)return j; }
      return null;
    };
    const root=entry(u32(t+4),0x8769);
    if(root==null || u16(root+2)!==4 || u32(root+4)!==1) continue;
    const exif=u32(root+8);
    const str = (id,max) => {
      const j=entry(exif,id); if(j==null || u16(j+2)!==2)return '';
      const len=u32(j+4), off=len<=4 ? j+8 : t+u32(j+8);
      if(len<1 || len>max || off<t+8 || off+len>end)return '';
      return String.fromCharCode(...b.slice(off,off+len)).replace(/\0+$/,'');
    };
    const time=wallTime(str(0x9003,20),str(0x9011,7));
    if(validMs(time)) return time;
  }
  return null;
}
export const FRESH_TOLERANCE_MS = 5*60_000;
export async function captureTime(file, fallbackTime, now=Date.now()) {
  let ex=null; try { ex=exifOriginal(await file.slice(0,512*1024).arrayBuffer()); } catch { /* no metadata */ }
  const usable=t=>validMs(t) && t<=now+FRESH_TOLERANCE_MS;
  if(usable(ex)) return {time:ex, source:'exif'};
  if(usable(fallbackTime)) return {time:fallbackTime,source:'file'};
  return {time:now,source:'now'};
}
