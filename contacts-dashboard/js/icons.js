// 線條圖示（24×24，粗 1.8）。開 App 時一次過放入頁面，之後用 <use> 引用。
const P = {
  overview: '<circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="6.2" opacity=".55"/><circle cx="12" cy="12" r="9.6" opacity=".3"/><circle cx="18.6" cy="6.4" r="1.6" fill="currentColor" stroke="none"/>',
  people: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.5c.6-3.4 3.1-5.6 6.2-5.6s5.6 2.2 6.2 5.6"/><path d="M15.4 4.9a3.4 3.4 0 0 1 0 6.3M17.6 14.3c1.9.7 3.2 2.6 3.6 5.2"/>',
  bell: '<path d="M6.2 10.2a5.8 5.8 0 0 1 11.6 0c0 4.6 1.9 6.3 1.9 6.3H4.3s1.9-1.7 1.9-6.3"/><path d="M10 19.8a2.2 2.2 0 0 0 4 0"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/>',
  phone: '<path d="M5.1 3.9h3.2l1.6 4.2-2.1 1.3a10.6 10.6 0 0 0 6.8 6.8l1.3-2.1 4.2 1.6v3.2a1.9 1.9 0 0 1-2.1 1.9C10.3 20.2 3.8 13.7 3.2 6a1.9 1.9 0 0 1 1.9-2.1Z"/>',
  msg: '<path d="M4.5 5.5h15a1 1 0 0 1 1 1v9.2a1 1 0 0 1-1 1H10l-4.6 3.4v-3.4h-.9a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z"/>',
  chat: '<path d="M12 3.8a8.2 8.2 0 0 0-7.1 12.3L3.8 20.2l4.2-1.1A8.2 8.2 0 1 0 12 3.8Z"/><path d="M9.2 9.1c.2 2.6 2.6 5 5.4 5.6l1-1.3-1.6-.9-.8.7a4 4 0 0 1-2.2-2.2l.7-.8-.9-1.6Z" stroke-width="1.4"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.6"/><path d="m4.2 6.6 7.8 6 7.8-6"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
  cake: '<path d="M4.5 20.2h15M5.5 20.2v-6.6a1.4 1.4 0 0 1 1.4-1.4h10.2a1.4 1.4 0 0 1 1.4 1.4v6.6"/><path d="M5.5 15.6c1.3 1.2 2.9 1.2 4.2 0 1.3 1.2 3 1.2 4.3 0 1.3 1.2 2.9 1.2 4.2 0M12 12.2V9.4"/><path d="M12 4.2c.9 1 1.3 1.8 1.3 2.6a1.3 1.3 0 0 1-2.6 0c0-.8.4-1.6 1.3-2.6Z"/>',
  star: '<path d="m12 3.9 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z"/>',
  starFill: '<path d="m12 3.9 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z" fill="currentColor"/>',
  edit: '<path d="M4.5 19.5h3.6L19 8.6a2.5 2.5 0 0 0-3.6-3.6L4.5 15.9Z"/><path d="m13.9 6.6 3.5 3.5"/>',
  trash: '<path d="M4.5 6.8h15M9.6 6.8V4.6h4.8v2.2M6.4 6.8l.9 12.4a1.4 1.4 0 0 0 1.4 1.3h6.6a1.4 1.4 0 0 0 1.4-1.3l.9-12.4M10.2 10.6v6M13.8 10.6v6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="M14.6 5.4 8 12l6.6 6.6"/>',
  right: '<path d="M9.4 5.4 16 12l-6.6 6.6"/>',
  down: '<path d="M5.6 9.2 12 15.6l6.4-6.4"/>',
  check: '<path d="m5 12.6 4.4 4.4L19.2 7.2"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.1 2"/>',
  snooze: '<circle cx="12" cy="13" r="7.4"/><path d="M12 9.2V13l2.6 1.6M4.6 5.2l2.8-2M19.4 5.2l-2.8-2"/>',
  upload: '<path d="M12 15.5V4.5M7.6 8.6 12 4.2l4.4 4.4M4.5 15v3.4a1.6 1.6 0 0 0 1.6 1.6h11.8a1.6 1.6 0 0 0 1.6-1.6V15"/>',
  download: '<path d="M12 4.2v11M7.6 11.1l4.4 4.4 4.4-4.4M4.5 15v3.4a1.6 1.6 0 0 0 1.6 1.6h11.8a1.6 1.6 0 0 0 1.6-1.6V15"/>',
  copy: '<rect x="8.4" y="8.4" width="11.2" height="11.2" rx="1.8"/><path d="M15.6 8.4V6.2a1.8 1.8 0 0 0-1.8-1.8H6.2a1.8 1.8 0 0 0-1.8 1.8v7.6a1.8 1.8 0 0 0 1.8 1.8h2.2"/>',
  tag: '<path d="M4 4h7.2l8.8 8.8-7.2 7.2L4 11.2Z"/><circle cx="8.2" cy="8.2" r="1.3"/>',
  calendar: '<rect x="4" y="5.4" width="16" height="14.6" rx="1.8"/><path d="M4 10h16M8.4 3.4v4M15.6 3.4v4"/>',
  note: '<path d="M6.4 3.8h8l3.8 3.8v12.6H6.4Z"/><path d="M14.2 3.8v4h4M9.2 12.2h5.6M9.2 15.8h4"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/>',
  moon: '<path d="M19.4 14.6A7.9 7.9 0 0 1 9.4 4.6a7.9 7.9 0 1 0 10 10Z"/>',
  monitor: '<rect x="3.2" y="4.4" width="17.6" height="11.8" rx="1.6"/><path d="M8.4 20h7.2M12 16.2V20"/>',
  mobile: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M10.8 18h2.4"/>',
  auto: '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6v16.8" /><path d="M12 3.6a8.4 8.4 0 0 1 0 16.8Z" fill="currentColor" stroke="none"/>',
  undo: '<path d="M9 14.5 4.5 10 9 5.5"/><path d="M4.5 10h9.8a5.2 5.2 0 0 1 0 10.4H11"/>',
  more: '<circle cx="5.6" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.4" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  share: '<path d="M12 14.6V3.8M8 7.6l4-4 4 4M6.2 10.4H5.4v9.8h13.2v-9.8h-.8"/>',
  image: '<rect x="3.6" y="4.6" width="16.8" height="14.8" rx="1.8"/><circle cx="9" cy="9.8" r="1.7"/><path d="m4 17.2 5-4.6 3.6 3.2 2.6-2.2 4.8 4"/>',
  cup: '<path d="M4.6 8.6h11.6v5.6a5.2 5.2 0 0 1-5.2 5.2H9.8a5.2 5.2 0 0 1-5.2-5.2Z"/><path d="M16.2 10h1.4a2.4 2.4 0 0 1 0 4.8h-1.6M8.4 3.6c-.6.8.6 1.6 0 2.6M12.2 3.6c-.6.8.6 1.6 0 2.6"/>',
  dot: '<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
  alert: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.6v5.4"/><circle cx="12" cy="16.4" r="1.05" fill="currentColor" stroke="none"/>',
  sort: '<path d="M7.6 4.8v14.4M4.4 8l3.2-3.2L10.8 8M16.4 19.2V4.8M13.2 16l3.2 3.2 3.2-3.2"/>',
  merge: '<circle cx="6.6" cy="5.6" r="2"/><circle cx="6.6" cy="18.4" r="2"/><circle cx="17.4" cy="12" r="2"/><path d="M6.6 7.6v8.8M6.6 9.2c0 2.2 1.6 2.8 4.4 2.8h4.4"/>',
  keyboard: '<rect x="2.8" y="6.2" width="18.4" height="11.6" rx="1.8"/><path d="M6.4 9.8h.01M10 9.8h.01M13.6 9.8h.01M17.2 9.8h.01M7.6 14h8.8"/>',
  cloud: '<path d="M7.2 18.6a4.4 4.4 0 0 1-.5-8.8 5.6 5.6 0 0 1 10.8 1.4 3.7 3.7 0 0 1-.3 7.4Z"/>',
  link: '<path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l3-3a3.6 3.6 0 0 0-5.1-5.1l-1 1"/><path d="M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-3 3a3.6 3.6 0 0 0 5.1 5.1l1-1"/>',
  file: '<path d="M6.4 3.8h8l3.8 3.8v12.6H6.4Z"/><path d="M14.2 3.8v4h4"/>',
};

export const ICON_NAMES = Object.keys(P);

export function sprite() {
  const symbols = Object.entries(P)
    .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">${symbols}</svg>`;
}

export function icon(name, size = 20, cls = '') {
  return `<svg class="ic${cls ? ' ' + cls : ''}" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}
