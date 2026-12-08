// 聯絡人：左邊係通訊錄（有書邊索引），右邊係詳細；手機分開兩頁。
import { esc, avatar, groupDot, statusText, statusSentence } from '../ui.js';
import { icon } from '../icons.js';
import { LOG_META } from './overview.js';
import {
  searchScore, compareContacts, sectionOf, matchRange, relDay, fmtDate, fmtTime, birthdayInfo, fmtBirthday,
  CADENCES, telHref, smsHref, waHref, mapHref, onlyDigits, norm,
} from '../logic.js';

const SORTS = { name: '姓名', recent: '最近聯絡', stale: '最耐冇聯絡', added: '最新加入' };

export function filterLabel(ctx) {
  const f = ctx.ui.filter;
  if (f === 'fav') return '星號';
  if (f === 'due') return '要聯絡';
  if (f === 'none') return '未分組';
  if (f?.startsWith('g:')) return ctx.groupMap.get(f.slice(2))?.name || '全部';
  return '全部';
}

export function visible(ctx) {
  const { ui } = ctx;
  let list = ctx.contacts;
  const f = ui.filter;
  if (f === 'fav') list = list.filter((c) => c.fav);
  else if (f === 'due') list = list.filter((c) => ['overdue', 'soon', 'never'].includes(ctx.stateOf.get(c.id)?.kind));
  else if (f === 'none') list = list.filter((c) => !c.groups.some((g) => ctx.groupMap.has(g)));
  else if (f?.startsWith('g:')) list = list.filter((c) => c.groups.includes(f.slice(2)));
  const q = ui.q.trim();
  if (q) {
    return list
      .map((c) => [c, searchScore(c, q, c.groups.map((g) => ctx.groupMap.get(g)?.name).filter(Boolean))])
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1] || compareContacts(a[0], b[0]))
      .map(([c]) => c);
  }
  const lastAt = (c) => ctx.last.get(c.id)?.at || 0;
  if (ui.sort === 'recent') return [...list].sort((a, b) => lastAt(b) - lastAt(a) || compareContacts(a, b));
  if (ui.sort === 'stale') return [...list].sort((a, b) => (lastAt(a) || 0) - (lastAt(b) || 0) || compareContacts(a, b));
  if (ui.sort === 'added') return [...list].sort((a, b) => b.createdAt - a.createdAt || compareContacts(a, b));
  return list; // ctx.contacts 已經按姓名排好
}

function hl(text, q) {
  const r = q ? matchRange(text, q) : null;
  if (!r) return esc(text);
  return `${esc(text.slice(0, r[0]))}<mark>${esc(text.slice(r[0], r[1]))}</mark>${esc(text.slice(r[1]))}`;
}

function rowSub(ctx, c) {
  const q = ctx.ui.q.trim();
  if (q) {
    const d = onlyDigits(q);
    const ph = d.length >= 3 && c.phones.find((p) => onlyDigits(p.value).includes(d));
    if (ph) return `<span class="num">${esc(ph.value)}</span>`;
    const em = c.emails.find((e) => norm(e.value).includes(norm(q)));
    if (em) return esc(em.value);
  }
  const g = c.groups.map((id) => ctx.groupMap.get(id)).find(Boolean);
  const bits = [c.title, c.org].filter(Boolean).join('，');
  return `${g ? `<span class="row-g">${groupDot(g)}${esc(g.name)}</span>` : ''}${bits ? `<span class="row-org">${esc(bits)}</span>` : ''}`;
}

function row(ctx, c, selectedId) {
  const st = statusText(ctx.stateOf.get(c.id), ctx.last.get(c.id), ctx.now);
  const sel = c.id === selectedId;
  const badge = ctx.stateOf.get(c.id)?.kind === 'overdue' ? 'av-over' : '';
  return `<a class="row" href="#contact-${esc(c.id)}" data-id="${esc(c.id)}"${sel ? ' aria-current="true"' : ''}>
    ${avatar(c, ctx.photos, 40, badge)}
    <span class="row-main"><span class="row-name">${hl(c.name, ctx.ui.q.trim())}${c.fav ? icon('starFill', 14, 'fav-ic') : ''}${c.nick ? `<span class="row-nick">${esc(c.nick)}</span>` : ''}</span><span class="row-sub">${rowSub(ctx, c)}</span></span>
    <span class="row-side st ${st.cls}">${esc(st.text)}</span>
  </a>`;
}

export function listInner(ctx, selectedId) {
  const list = visible(ctx);
  const q = ctx.ui.q.trim();
  if (!ctx.contacts.length) return { html: `<div class="empty-list"><p>未有聯絡人。</p><button type="button" class="btn btn-primary" data-act="new">${icon('plus', 18)}新增聯絡人</button><button type="button" class="btn" data-act="import-vcf">${icon('upload', 18)}匯入手機通訊錄</button></div>`, index: [] };
  if (!list.length) {
    return { html: `<div class="empty-list"><p>${q ? `搵唔到「${esc(q)}」。` : `「${esc(filterLabel(ctx))}」入面未有人。`}</p><p class="fine">${q ? '試下打名入面其中一個字、電話尾幾個數字，或者清除篩選。' : '可以喺聯絡人嘅「編輯」度揀群組。'}</p>${q || ctx.ui.filter !== 'all' ? '<button type="button" class="btn" data-act="clear-search">清除搜尋同篩選</button>' : ''}</div>`, index: [] };
  }
  if (q) return { html: `<p class="list-note">搵到 ${list.length} 位</p>${list.map((c) => row(ctx, c, selectedId)).join('')}`, index: [] };
  if (ctx.ui.sort !== 'name') return { html: `<p class="list-note">按${SORTS[ctx.ui.sort]}排</p>${list.map((c) => row(ctx, c, selectedId)).join('')}`, index: [] };
  const out = [];
  const index = [];
  const favs = ctx.ui.filter === 'all' ? list.filter((c) => c.fav) : [];
  if (favs.length) {
    out.push(`<h3 class="sec" id="sec-fav">${icon('starFill', 14)}星號</h3>`);
    index.push({ key: 'fav', short: '★', label: '星號' });
    out.push(...favs.map((c) => row(ctx, c, selectedId)));
  }
  let cur = null;
  for (const c of list) {
    const s = sectionOf(c.name);
    if (s.key !== cur) {
      cur = s.key;
      out.push(`<h3 class="sec" id="sec-${esc(s.key)}">${esc(s.label)}</h3>`);
      index.push({ key: s.key, short: s.short, label: s.label });
    }
    out.push(row(ctx, c, selectedId));
  }
  return { html: out.join(''), index };
}

export function indexHTML(index) {
  if (index.length < 3) return '';
  return `<nav class="thumbs" aria-label="跳到">${index.map((s) => `<button type="button" data-jump="sec-${esc(s.key)}" aria-label="跳到 ${esc(s.label)}">${esc(s.short)}</button>`).join('')}</nav>`;
}

export function listPane(ctx, selectedId) {
  const { html, index } = listInner(ctx, selectedId);
  const filters = [['all', '全部'], ['fav', '星號'], ['due', '要聯絡'], ...ctx.groups.map((g) => [`g:${g.id}`, g.name, g])];
  const dueN = ctx.follow.overdue.length + ctx.follow.soon.length + ctx.follow.never.length;
  return `<section class="list-pane" aria-label="聯絡人名單">
    <header class="list-head">
      <h1 class="h1 h1-list" tabindex="-1">聯絡人</h1><span class="count">${ctx.contacts.length}</span>
      <label class="sort">${icon('sort', 16)}<span class="sr">排序</span><select id="sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${ctx.ui.sort === k ? ' selected' : ''}>按${v}</option>`).join('')}</select></label>
      <button type="button" class="btn btn-primary btn-sm list-add" data-act="new" aria-label="新增聯絡人">${icon('plus', 18)}<span>新增</span></button>
    </header>
    <div class="list-tools">
      <label class="search"><span class="sr">搜尋聯絡人</span>${icon('search', 18)}<input id="q" type="search" placeholder="搵名、電話、公司、備註" value="${esc(ctx.ui.q)}" autocomplete="off" enterkeyhint="search"><kbd class="desk-only" aria-hidden="true">/</kbd></label>
      <div class="filters" role="group" aria-label="篩選">${filters.map(([v, label, g]) => `<button type="button" class="chip" data-act="filter" data-filter="${esc(v)}" aria-pressed="${ctx.ui.filter === v}">${g ? groupDot(g) : ''}${esc(label)}${v === 'due' && dueN ? `<span class="chip-n">${dueN}</span>` : ''}</button>`).join('')}</div>
    </div>
    <div class="list-body">
      <div class="list-scroll" id="plist-scroll"><div class="plist-rows" id="plist">${html}</div></div>
      ${indexHTML(index)}
    </div>
  </section>`;
}

// ---------- 詳細 ----------
export function detail(ctx, c, { phone = false } = {}) {
  if (!c) {
    return `<section class="detail detail-empty"><div class="empty-card">${icon('people', 40)}<p>喺左邊揀一位聯絡人。</p><p class="fine">快捷鍵：<kbd>/</kbd> 搜尋，<kbd>N</kbd> 新增，<kbd>J</kbd> <kbd>K</kbd> 上下揀。</p></div></section>`;
  }
  const last = ctx.last.get(c.id);
  const st = ctx.stateOf.get(c.id);
  const groups = c.groups.map((id) => ctx.groupMap.get(id)).filter(Boolean);
  const ph = c.phones[0]?.value;
  const wa = c.phones.map((p) => p.value).find((v) => waHref(v));
  const logs = ctx.logs.filter((l) => l.cid === c.id).sort((a, b) => b.at - a.at);
  const bd = birthdayInfo(c.bday, ctx.now);
  const sub = [c.title, c.org].filter(Boolean).join('，');
  const act = (href, ic, label, track, ext) => href
    ? `<a class="qa" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}${track ? ` data-track="${track}" data-id="${esc(c.id)}"` : ''}>${icon(ic, 22)}<span>${label}</span></a>`
    : `<span class="qa qa-off" aria-disabled="true">${icon(ic, 22)}<span>${label}</span></span>`;
  const stCls = st?.kind === 'overdue' ? 'keep-over' : st?.kind === 'soon' ? 'keep-soon' : st?.kind === 'snoozed' ? 'keep-snooze' : '';
  return `<article class="detail" aria-labelledby="d-name">
    ${phone ? `<div class="d-bar"><a class="back" href="#people" data-act="back">${icon('left', 22)}<span>聯絡人</span></a><span class="spacer"></span>
      <button type="button" class="icon-btn" data-act="fav" data-id="${esc(c.id)}" aria-pressed="${c.fav}" aria-label="${c.fav ? '取消星號' : '加星號'}">${icon(c.fav ? 'starFill' : 'star', 22)}</button>
      <button type="button" class="icon-btn" data-act="edit" data-id="${esc(c.id)}" aria-label="編輯">${icon('edit', 22)}</button>
      <button type="button" class="icon-btn" data-act="contact-menu" data-id="${esc(c.id)}" aria-label="更多">${icon('more', 22)}</button></div>` : ''}
    <header class="d-head">
      <div class="d-av">${avatar(c, ctx.photos, phone ? 88 : 76)}</div>
      <div class="d-id">
        <h1 class="h1 d-name" id="d-name" tabindex="-1">${esc(c.name)}</h1>
        ${c.nick || sub ? `<p class="d-sub">${c.nick ? `<span>${esc(c.nick)}</span>` : ''}${sub ? `<span>${esc(sub)}</span>` : ''}</p>` : ''}
        ${groups.length ? `<p class="d-groups">${groups.map((g) => `<a class="tag" href="#people" data-act="filter" data-filter="g:${esc(g.id)}">${groupDot(g)}${esc(g.name)}</a>`).join('')}</p>` : ''}
      </div>
      ${phone ? '' : `<div class="d-tools">
        <button type="button" class="icon-btn" data-act="fav" data-id="${esc(c.id)}" aria-pressed="${c.fav}" aria-label="${c.fav ? '取消星號' : '加星號'}" title="星號（S）">${icon(c.fav ? 'starFill' : 'star', 20)}</button>
        <button type="button" class="btn btn-sm" data-act="edit" data-id="${esc(c.id)}" title="編輯（E）">${icon('edit', 18)}編輯</button>
        <button type="button" class="icon-btn" data-act="contact-menu" data-id="${esc(c.id)}" aria-label="更多">${icon('more', 20)}</button>
      </div>`}
    </header>
    <nav class="qas" aria-label="聯絡 ${esc(c.name)}">
      ${act(ph && telHref(ph), 'phone', '打電話', 'call')}
      ${act(ph && smsHref(ph), 'msg', '短訊', 'msg')}
      ${act(wa && waHref(wa), 'chat', 'WhatsApp', 'msg', true)}
      ${act(c.emails[0] && `mailto:${c.emails[0].value}`, 'mail', '電郵', 'email')}
    </nav>
    <section class="keep ${stCls}" aria-labelledby="keep-h">
      <div class="keep-top">
        <h2 id="keep-h">保持聯絡</h2>
        <p class="keep-line">${esc(statusSentence(c, st, last, ctx.now))}</p>
      </div>
      <div class="cadence" role="radiogroup" aria-label="幾耐提一次">${CADENCES.map((k) => `<button type="button" role="radio" class="seg" data-act="cadence" data-id="${esc(c.id)}" data-days="${k.days}" aria-checked="${(c.cadence || 0) === k.days}">${k.label}</button>`).join('')}</div>
      <div class="keep-acts">
        <button type="button" class="btn btn-primary" data-act="log" data-id="${esc(c.id)}" title="記一筆（L）">${icon('check', 18)}記一筆</button>
        ${st?.kind === 'overdue' || st?.kind === 'soon' || st?.kind === 'never' ? `<button type="button" class="btn" data-act="snooze" data-id="${esc(c.id)}">${icon('snooze', 18)}遲啲先</button>` : ''}
        ${st?.kind === 'snoozed' ? `<button type="button" class="btn" data-act="unsnooze" data-id="${esc(c.id)}">${icon('bell', 18)}恢復提醒</button>` : ''}
      </div>
    </section>
    <section class="info" aria-label="資料">
      ${c.phones.map((p) => `<div class="info-row">
        <span class="info-k">${esc(p.label || '電話')}</span>
        <a class="info-v num big" href="${esc(telHref(p.value))}" data-track="call" data-id="${esc(c.id)}">${esc(p.value)}</a>
        <span class="info-acts">
          <a class="icon-btn" href="${esc(smsHref(p.value))}" data-track="msg" data-id="${esc(c.id)}" aria-label="傳短訊去 ${esc(p.value)}" title="短訊">${icon('msg', 18)}</a>
          ${waHref(p.value) ? `<a class="icon-btn" href="${esc(waHref(p.value))}" target="_blank" rel="noopener" data-track="msg" data-id="${esc(c.id)}" aria-label="WhatsApp ${esc(p.value)}" title="WhatsApp">${icon('chat', 18)}</a>` : ''}
          <button type="button" class="icon-btn" data-act="copy" data-text="${esc(p.value)}" data-what="電話" aria-label="複製 ${esc(p.value)}" title="複製">${icon('copy', 18)}</button>
        </span></div>`).join('')}
      ${c.emails.map((e) => `<div class="info-row">
        <span class="info-k">${esc(e.label || '電郵')}</span>
        <a class="info-v" href="mailto:${esc(e.value)}" data-track="email" data-id="${esc(c.id)}">${esc(e.value)}</a>
        <span class="info-acts"><button type="button" class="icon-btn" data-act="copy" data-text="${esc(e.value)}" data-what="電郵" aria-label="複製 ${esc(e.value)}" title="複製">${icon('copy', 18)}</button></span></div>`).join('')}
      ${c.address ? `<div class="info-row">
        <span class="info-k">地址</span>
        <span class="info-v">${esc(c.address)}</span>
        <span class="info-acts"><a class="icon-btn" href="${esc(mapHref(c.address))}" target="_blank" rel="noopener" aria-label="喺地圖睇" title="地圖">${icon('pin', 18)}</a><button type="button" class="icon-btn" data-act="copy" data-text="${esc(c.address)}" data-what="地址" aria-label="複製地址" title="複製">${icon('copy', 18)}</button></span></div>` : ''}
      ${bd ? `<div class="info-row">
        <span class="info-k">生日</span>
        <span class="info-v">${esc(fmtBirthday(c.bday))}${c.bday.y ? `<span class="muted">（${c.bday.y} 年）</span>` : ''}</span>
        <span class="info-note ${bd.days === 0 ? 'st-bday' : ''}">${bd.days === 0 ? `${icon('cake', 15)}今日生日${bd.age ? `，${bd.age} 歲` : ''}` : `${bd.days === 1 ? '聽日' : `仲有 ${bd.days} 日`}${bd.age ? `，滿 ${bd.age} 歲` : ''}`}</span></div>` : ''}
      ${c.notes ? `<div class="info-row info-notes"><span class="info-k">備註</span><p class="info-v notes">${esc(c.notes)}</p></div>` : ''}
      ${!c.phones.length && !c.emails.length && !c.address && !bd && !c.notes ? `<p class="empty-line">未有電話、電郵或者生日。<button type="button" class="link" data-act="edit" data-id="${esc(c.id)}">補返資料</button></p>` : ''}
    </section>
    <section class="hist" aria-labelledby="hist-h">
      <header class="panel-head"><h2 id="hist-h">聯絡紀錄</h2><span class="muted">${logs.length ? `${logs.length} 次` : ''}</span></header>
      ${logs.length ? `<ol class="tl">${logs.slice(0, ctx.ui.showAllLogs === c.id ? 500 : 12).map((l) => {
        const m = LOG_META[l.type] || LOG_META.other;
        return `<li class="tl-item">
          <span class="tl-ic t-${l.type}">${icon(m.icon, 16)}</span>
          <div class="tl-body"><p class="tl-head"><b>${m.label}</b><span class="tl-when">${esc(fmtDate(l.at, { year: new Date(l.at).getFullYear() !== ctx.now.getFullYear() }))} ${esc(fmtTime(l.at))}</span><span class="muted">${esc(relDay(l.at, ctx.now))}</span></p>${l.note ? `<p class="tl-note">${esc(l.note)}</p>` : ''}</div>
          <button type="button" class="icon-btn tl-more" data-act="log-menu" data-log="${esc(l.id)}" aria-label="修改或者刪除呢筆紀錄">${icon('more', 18)}</button>
        </li>`;
      }).join('')}</ol>${logs.length > 12 && ctx.ui.showAllLogs !== c.id ? `<button type="button" class="link" data-act="all-logs" data-id="${esc(c.id)}">睇晒 ${logs.length} 筆</button>` : ''}` : `<p class="empty-line">未有紀錄。打完電話、傾完訊息或者見完面，撳「記一筆」。</p>`}
    </section>
    <footer class="d-foot">
      <span class="fine">${c.demo ? '示範資料。' : ''}${esc(fmtDate(c.createdAt, { year: true }))}加入</span>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost btn-sm" data-act="share" data-id="${esc(c.id)}">${icon('share', 18)}分享名片</button>
      <button type="button" class="btn btn-ghost btn-sm danger" data-act="delete" data-id="${esc(c.id)}">${icon('trash', 18)}刪除</button>
    </footer>
  </article>`;
}

export function render(ctx) {
  const id = ctx.route.id;
  const c = id ? ctx.byId.get(id) : null;
  if (ctx.layout === 'phone') {
    if (id) return `<div class="page page-detail">${c ? detail(ctx, c, { phone: true }) : missing()}</div>`;
    return `<div class="page page-list">${listPane(ctx, null)}</div>`;
  }
  const sel = c || (id ? null : ctx.byId.get(ctx.ui.selected)) || null;
  return `<div class="page people">${listPane(ctx, sel?.id)}<div class="detail-pane" id="detail-pane">${id && !c ? missing() : detail(ctx, sel)}</div></div>`;
}

function missing() {
  return `<section class="detail detail-empty"><div class="empty-card">${icon('alert', 36)}<p>搵唔到呢位聯絡人，可能已經刪除咗。</p><a class="btn" href="#people">返去聯絡人</a></div></section>`;
}

// 書邊索引：撳或者拖住（手機）就跳到嗰一段
export function mount(root) {
  // 手機：段落標題要黐喺搜尋列下面，所以量一量搜尋列幾高
  const tools = root.querySelector('.list-tools');
  if (tools) root.querySelector('.list-pane')?.style.setProperty('--tools-h', `${tools.offsetHeight}px`);
  const nav = root.querySelector('.thumbs');
  const scroller = root.querySelector('#plist-scroll');
  if (!nav || !scroller) return () => {};
  // 手機：索引最多去到底部選單上面，唔好伸咗入去（未捲動時名單喺較低位置開始）
  const fit = () => {
    if (getComputedStyle(nav).position !== 'sticky') { nav.style.maxHeight = ''; return; }
    const tab = document.querySelector('.tabbar');
    const floor = tab && tab.getClientRects().length ? tab.getBoundingClientRect().top - 10 : innerHeight - 12;
    const top = nav.parentElement.getBoundingClientRect().top + scrollY; // 未捲動時名單頂喺邊
    nav.style.maxHeight = `${Math.max(150, Math.round(floor - top - 8))}px`;
  };
  fit();
  addEventListener('resize', fit);
  let bubble = null;
  const jump = (btn) => {
    if (!btn?.dataset.jump) return;
    const sec = root.querySelector(`#${CSS.escape(btn.dataset.jump)}`);
    if (!sec) return;
    const pageScroll = getComputedStyle(scroller).overflowY === 'visible' || scroller.scrollHeight <= scroller.clientHeight + 2;
    if (pageScroll) {
      const head = root.querySelector('.list-tools');
      const cs = head && getComputedStyle(head);
      const offset = (cs && cs.position === 'sticky' ? head.offsetHeight + (parseFloat(cs.top) || 0) : 0) + 4;
      scrollTo({ top: sec.getBoundingClientRect().top + scrollY - offset, behavior: 'instant' });
    } else scroller.scrollTop = sec.offsetTop - 2;
    for (const b of nav.querySelectorAll('[aria-current]')) b.removeAttribute('aria-current');
    btn.setAttribute('aria-current', 'true');
    if (bubble) bubble.textContent = btn.textContent;
  };
  nav.addEventListener('click', (e) => jump(e.target.closest('button')));
  let dragging = false;
  nav.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    dragging = true;
    nav.setPointerCapture(e.pointerId);
    bubble = document.createElement('div');
    bubble.className = 'thumb-bubble';
    document.body.appendChild(bubble);
    jump(document.elementFromPoint(e.clientX, e.clientY)?.closest('.thumbs button'));
    e.preventDefault();
  });
  nav.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const r = nav.getBoundingClientRect();
    const y = Math.min(r.bottom - 2, Math.max(r.top + 2, e.clientY));
    const b = document.elementFromPoint(r.left + r.width / 2, y)?.closest('.thumbs button');
    if (b && b.getAttribute('aria-current') !== 'true') { jump(b); navigator.vibrate?.(5); }
  });
  const end = () => { dragging = false; bubble?.remove(); bubble = null; };
  nav.addEventListener('pointerup', end);
  nav.addEventListener('pointercancel', end);
  return () => { end(); removeEventListener('resize', fit); };
}
