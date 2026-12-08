// 總覽：標題講重點，「聯絡圈」係主圖，旁邊係要聯絡同生日，下面係每星期次數、聯絡方式、群組同最近紀錄。
import { esc, avatar, groupDot, statusText, showTip, hideTip, sp } from '../ui.js';
import { icon } from '../icons.js';
import { fmtDate, fmtShort, relDay, dayDiff, spanText, cadenceLabel, weekly, channelCounts, reachedSet, addDays, startOfDay, telHref, waHref } from '../logic.js';

export const LOG_META = {
  call: { label: '電話', icon: 'phone', verb: (n) => `同 ${n} 通電話` },
  msg: { label: '訊息', icon: 'msg', verb: (n) => `同 ${n} 傾訊息` },
  meet: { label: '見面', icon: 'cup', verb: (n) => `同 ${n} 見面` },
  email: { label: '電郵', icon: 'mail', verb: (n) => `同 ${n} 用電郵聯絡` },
  other: { label: '其他', icon: 'dot', verb: (n) => `同 ${n} 聯絡` },
};

const BANDS = [7, 30, 90, 180, Infinity];
const BAND_NAMES = ['7 日內', '30 日內', '90 日內', '半年內', '更耐'];
const bandOf = (d) => BANDS.findIndex((b) => d <= b);

function headline(ctx) {
  const { follow, birthdays, contacts, now } = ctx;
  if (!contacts.length) return { title: '未有聯絡人', lead: '由手機匯入通訊錄，或者自己加第一位。' };
  const over = follow.overdue;
  if (over.length) {
    const top = over[0];
    return {
      title: over.length === 1 ? `${top.c.name} 已經過咗預定時間未聯絡` : `${over.length} 位超過預定時間未聯絡`,
      lead: over.length === 1 ? `上次聯絡係${sp(relDay(top.last.at, now))}，預定${cadenceLabel(top.c.cadence)}一次。` : `最耐係 ${top.c.name}：已經 ${spanText(top.s.since)}冇聯絡。`,
    };
  }
  const today = birthdays.filter((b) => b.days === 0);
  if (today.length) return { title: `今日係 ${today.map((b) => b.c.name).join('、')} 嘅生日`, lead: '記得同佢講聲生日快樂。' };
  if (follow.soon.length) return { title: `${follow.soon.length} 位就快要再聯絡`, lead: `最快係 ${follow.soon[0].c.name}：${follow.soon[0].s.left === 0 ? '今日' : `仲有 ${follow.soon[0].s.left} 日`}。` };
  const nb = birthdays.find((b) => b.days <= 14);
  if (nb) return { title: `${nb.c.name} 嘅生日仲有 ${nb.days} 日`, lead: `${fmtDate(nb.next, { weekday: true })}${nb.age ? `，滿 ${nb.age} 歲` : ''}。` };
  return { title: '全部人都保持緊聯絡', lead: '冇人過咗你預定嘅時間。' };
}

function figures(ctx) {
  const { contacts, logs, now } = ctx;
  const today = startOfDay(now);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const added = contacts.filter((c) => c.createdAt >= +monthStart && !c.demo).length;
  const r30 = reachedSet(logs, addDays(today, -29), addDays(today, 1)).size;
  const p30 = reachedSet(logs, addDays(today, -59), addDays(today, -29)).size;
  const thisMonth = logs.filter((l) => l.at >= +monthStart && l.at <= +now).length;
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const sameDayLastMonth = new Date(lastMonthStart.getFullYear(), lastMonthStart.getMonth(), Math.min(today.getDate(), new Date(today.getFullYear(), today.getMonth(), 0).getDate()), 23, 59);
  const lastMonthSoFar = logs.filter((l) => l.at >= +lastMonthStart && l.at <= +sameDayLastMonth).length;
  const fav = contacts.filter((c) => c.fav).length;
  const d = r30 - p30;
  const dm = thisMonth - lastMonthSoFar;
  const sign = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '±0');
  return [
    { label: '聯絡人', value: contacts.length, note: added ? `今個月新增 ${added} 位` : `${fav} 位有星號` },
    { label: '30 日內聯絡過', value: r30, unit: '位', note: `比之前 30 日 ${sign(d)}`, tone: d > 0 ? 'up' : d < 0 ? 'down' : '' },
    { label: '今個月紀錄', value: thisMonth, unit: '次', note: `上個月同期 ${lastMonthSoFar} 次`, tone: dm > 0 ? 'up' : dm < 0 ? 'down' : '' },
    { label: '30 日內生日', value: ctx.birthdays.filter((b) => b.days <= 30).length, unit: '位', note: ctx.birthdays[0] ? `最近：${ctx.birthdays[0].c.name}（${ctx.birthdays[0].days === 0 ? '今日' : `${ctx.birthdays[0].days} 日後`}）` : '未來 30 日冇' },
  ];
}

export function followRow(ctx, x, { actions = true } = {}) {
  const { c, s, last } = x;
  const st = statusText(s, last, ctx.now);
  const phone = c.phones[0]?.value;
  // 「幾耐前聯絡過」成句一齊換行，唔會剩一個字喺第二行
  const sub = s.kind === 'never' ? esc(`設咗${cadenceLabel(c.cadence)}提醒`) : `${esc(cadenceLabel(c.cadence))}一次${last ? `，<span class="nowrap">${esc(relDay(last.at, ctx.now))}聯絡過</span>` : ''}`;
  // 手機：狀態搬去名旁邊，右邊淨係留俾掣，小字就唔會俾人截斷
  return `<li class="prow${actions ? ' has-acts' : ''}">
    <a class="prow-main" href="#contact-${esc(c.id)}">${avatar(c, ctx.photos, 38)}<span class="prow-text"><span class="prow-name"><b>${esc(c.name)}</b>${actions ? `<span class="st st-inline ${st.cls}">${esc(st.text)}</span>` : ''}</span><span class="prow-sub">${sub}</span></span></a>
    <span class="st st-col ${st.cls}">${esc(st.text)}</span>
    ${actions ? `<span class="prow-acts">
      ${phone ? `<a class="icon-btn" href="${esc(telHref(phone))}" data-track="call" data-id="${esc(c.id)}" aria-label="打電話俾 ${esc(c.name)}" title="打電話">${icon('phone', 18)}</a>` : ''}
      ${phone && waHref(phone) ? `<a class="icon-btn" href="${esc(waHref(phone))}" target="_blank" rel="noopener" data-track="msg" data-id="${esc(c.id)}" aria-label="WhatsApp ${esc(c.name)}" title="WhatsApp">${icon('chat', 18)}</a>` : ''}
      <button type="button" class="icon-btn" data-act="log" data-id="${esc(c.id)}" aria-label="記低同 ${esc(c.name)} 聯絡咗" title="記低已聯絡">${icon('check', 18)}</button>
    </span>` : ''}
  </li>`;
}

export function birthdayRow(ctx, b) {
  return `<li class="prow">
    <a class="prow-main" href="#contact-${esc(b.c.id)}">${avatar(b.c, ctx.photos, 38)}<span class="prow-text"><b>${esc(b.c.name)}</b><span class="prow-sub">${esc(fmtDate(b.next, { weekday: true }))}${b.age ? `，滿 ${b.age} 歲` : ''}</span></span></a>
    <span class="st ${b.days === 0 ? 'st-bday' : 'st-ok'}">${b.days === 0 ? `${icon('cake', 15)}今日` : b.days === 1 ? '聽日' : `${b.days} 日後`}</span>
  </li>`;
}

function weeklyChart(ctx) {
  const rows = weekly(ctx.logs, ctx.now, 12);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const step = max <= 4 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : max <= 50 ? 10 : 20;
  const top = Math.ceil(max / step) * step;
  const ticks = [0, top / 2, top].filter((v, i, a) => a.indexOf(v) === i && Number.isInteger(v));
  const total = rows.reduce((a, r) => a + r.count, 0);
  const avg = total / rows.length;
  const maxI = rows.findIndex((r) => r.count === max);
  const lastI = rows.length - 1;
  const aria = rows.map((r) => `${fmtShort(r.start)} 嗰個星期 ${r.count} 次`).join('，');
  return `<div class="wk" role="img" aria-label="過去 12 個星期每星期聯絡次數：${esc(aria)}">
    <div class="wk-plot">
      ${ticks.map((t) => `<div class="wk-grid" style="bottom:${(t / top) * 100}%"><span>${t}</span></div>`).join('')}
      <div class="wk-cols">
        ${rows.map((r, i) => {
          const end = addDays(r.start, 6);
          const tipText = `${fmtDate(r.start)} 至 ${fmtDate(end)}${i === lastI ? '（今個星期，未完）' : ''}`;
          return `<div class="wk-col${i === lastI ? ' now' : ''}" tabindex="-1" data-tip="${esc(`<b>${r.count} 次</b><span>${tipText}</span>`)}">
            ${i === maxI || i === lastI ? `<span class="wk-val" style="bottom:${(r.count / top) * 100}%">${r.count}</span>` : ''}
            <i style="height:${(r.count / top) * 100}%"></i>
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="wk-x">${rows.map((r, i) => `<span class="${i % 2 ? 'odd' : ''}">${i === lastI ? '今週' : fmtShort(r.start)}</span>`).join('')}</div>
    <p class="fine">平均每星期 ${avg.toFixed(1)} 次，12 個星期共 ${total} 次。淺色係今個星期（未完）。</p>
  </div>`;
}

function channelList(ctx) {
  const rows = channelCounts(ctx.logs, ctx.now, 90);
  const total = rows.reduce((a, r) => a + r.count, 0);
  if (!total) return '<p class="empty-line">過去 90 日未有紀錄。</p>';
  const max = rows[0].count;
  return `<ul class="meters">${rows.map((r) => `<li>
    <span class="m-label">${icon(LOG_META[r.type].icon, 16)}${LOG_META[r.type].label}</span>
    <span class="m-bar"><i style="width:${(r.count / max) * 100}%"></i></span>
    <span class="m-val">${r.count}</span><span class="m-pct">${Math.round((r.count / total) * 100)}%</span>
  </li>`).join('')}</ul><p class="fine">過去 90 日，共 ${total} 次。</p>`;
}

function groupList(ctx) {
  const counts = ctx.groups.map((g) => {
    const members = ctx.contacts.filter((c) => c.groups.includes(g.id));
    return { g, n: members.length, over: members.filter((c) => ctx.stateOf.get(c.id)?.kind === 'overdue').length };
  });
  const none = ctx.contacts.filter((c) => !c.groups.some((id) => ctx.groupMap.has(id))).length;
  const max = Math.max(1, ...counts.map((x) => x.n), none);
  return `<ul class="meters">${counts.map(({ g, n, over }) => `<li>
    <a class="m-label" href="#people" data-act="filter" data-filter="g:${esc(g.id)}">${groupDot(g)}${esc(g.name)}</a>
    <span class="m-bar"><i style="width:${(n / max) * 100}%"></i></span>
    <span class="m-val">${n}</span><span class="m-pct ${over ? 'm-warn' : ''}">${over ? `${over} 位要聯絡` : ''}</span>
  </li>`).join('')}${none ? `<li><a class="m-label" href="#people" data-act="filter" data-filter="none"><i class="gdot gdot-none" aria-hidden="true"></i>未分組</a><span class="m-bar"><i style="width:${(none / max) * 100}%"></i></span><span class="m-val">${none}</span><span class="m-pct"></span></li>` : ''}</ul>`;
}

function recentList(ctx) {
  const rows = [...ctx.logs].sort((a, b) => b.at - a.at).slice(0, ctx.layout === 'phone' ? 5 : 8);
  if (!rows.length) return '<p class="empty-line">未有紀錄。打完電話或者見完面，撳「記一筆」。</p>';
  return `<ul class="recent">${rows.map((l) => {
    const c = ctx.byId.get(l.cid);
    if (!c) return '';
    const m = LOG_META[l.type] || LOG_META.other;
    return `<li><a href="#contact-${esc(c.id)}" class="rec">
      <span class="rec-ic t-${l.type}">${icon(m.icon, 16)}</span>
      <span class="rec-text"><b>${esc(m.verb(c.name))}</b>${l.note ? `<span class="rec-note">${esc(l.note)}</span>` : ''}</span>
      <span class="rec-when">${esc(relDay(l.at, ctx.now))}</span>
    </a></li>`;
  }).join('')}</ul>`;
}

// ---------- 聯絡圈 ----------
function orbitModel(ctx) {
  const items = [];
  let none = 0;
  for (const c of ctx.contacts) {
    const last = ctx.last.get(c.id);
    if (!last) { none++; continue; }
    const since = Math.max(0, dayDiff(last.at, ctx.now));
    const gid = c.groups.find((g) => ctx.groupMap.has(g)) || '_none';
    items.push({ c, since, band: bandOf(since), kind: ctx.stateOf.get(c.id)?.kind || 'none', gid, last });
  }
  const sectors = [...ctx.groups.map((g) => ({ id: g.id, name: g.name, color: g.color })), { id: '_none', name: '未分組', color: null }]
    .map((s) => ({ ...s, items: items.filter((i) => i.gid === s.id).sort((a, b) => a.since - b.since) }))
    .filter((s) => s.items.length);
  return { items, sectors, none };
}

function orbitTable(ctx, model) {
  const rows = [...model.items].sort((a, b) => a.since - b.since);
  return `<div class="scroll tbl-wrap"><table class="tbl stack"><thead><tr><th>名字</th><th>群組</th><th>上次聯絡</th><th>狀態</th></tr></thead><tbody>
    ${rows.map((i) => { const st = statusText(ctx.stateOf.get(i.c.id), i.last, ctx.now); const g = ctx.groupMap.get(i.gid); return `<tr><td><a href="#contact-${esc(i.c.id)}">${esc(i.c.name)}</a></td><td>${g ? esc(g.name) : '未分組'}</td><td class="nowrap">${esc(relDay(i.last.at, ctx.now))}</td><td><span class="st ${st.cls}">${i.kind === 'ok' || i.kind === 'none' ? '—' : esc(st.text)}</span></td></tr>`; }).join('')}
  </tbody></table></div>`;
}

export function render(ctx) {
  const h = headline(ctx);
  const figs = figures(ctx);
  const model = orbitModel(ctx);
  const todo = [...ctx.follow.overdue, ...ctx.follow.soon];
  const todoMax = ctx.layout === 'phone' ? 4 : 5;
  const bdays = ctx.birthdays.filter((b) => b.days <= 30).slice(0, ctx.layout === 'phone' ? 3 : 4);
  const empty = !ctx.contacts.length;
  return `<div class="page ov">
  <header class="page-head ov-head">
    <div class="ov-title">
      <p class="eyebrow-date">${esc(fmtDate(ctx.now, { weekday: true }))}</p>
      <h1 class="h1" tabindex="-1">${esc(h.title)}</h1>
      <p class="lead">${esc(h.lead)}</p>
    </div>
    <div class="head-tools">
      <button type="button" class="btn btn-ghost" data-act="log">${icon('check', 18)}記一筆</button>
      <button type="button" class="btn btn-primary" data-act="new">${icon('plus', 18)}新增聯絡人</button>
    </div>
  </header>
  ${empty ? emptyState() : `
  <dl class="figs">${figs.map((f) => `<div class="fig"><dt>${esc(f.label)}</dt><dd><b class="fig-v">${f.value}</b>${f.unit ? `<span class="fig-u">${f.unit}</span>` : ''}</dd><dd class="fig-n ${f.tone || ''}">${esc(f.note)}</dd></div>`).join('')}</dl>
  <div class="ov-grid">
    <section class="panel orbit-panel" aria-labelledby="orbit-h">
      <header class="panel-head">
        <div><h2 id="orbit-h">聯絡圈</h2><p class="panel-sub">越近中間，越近期有聯絡。每一格係一個群組。</p></div>
        <button type="button" class="chip-btn" data-act="orbit-table" aria-pressed="${ctx.ui.orbitTable ? 'true' : 'false'}">${icon(ctx.ui.orbitTable ? 'overview' : 'note', 16)}${ctx.ui.orbitTable ? '睇返個圈' : '以表格睇'}</button>
      </header>
      ${ctx.ui.orbitTable ? orbitTable(ctx, model) : `<div class="orbit-fig"><svg class="orbit" id="orbit" role="group" aria-label="聯絡圈：${model.items.length} 位有聯絡紀錄嘅人，按上次聯絡距今排列"></svg></div>`}
      <div class="orbit-legend">
        <div class="scale" aria-hidden="true">${BAND_NAMES.map((n, i) => `<span><i class="sw b${i}"></i>${n}</span>`).join('')}</div>
        <div class="keys"><span><i class="kd kd-over"></i>過咗預定時間</span><span><i class="kd kd-soon"></i>就快到</span><span><i class="kd"></i>其他</span>${model.none ? `<span class="muted">另有 ${model.none} 位未有紀錄，冇畫出嚟</span>` : ''}</div>
      </div>
    </section>
    <div class="ov-side">
      <section class="panel" aria-labelledby="todo-h">
        <header class="panel-head"><h2 id="todo-h">要聯絡</h2>${todo.length > todoMax || ctx.follow.never.length ? `<a class="more" href="#follow">睇晒${icon('right', 16)}</a>` : ''}</header>
        ${todo.length ? `<ul class="plist">${todo.slice(0, todoMax).map((x) => followRow(ctx, x)).join('')}</ul>` : '<p class="empty-line">冇人過咗預定時間。</p>'}
      </section>
      <section class="panel" aria-labelledby="bd-h">
        <header class="panel-head"><h2 id="bd-h">生日</h2>${ctx.birthdays.length > bdays.length ? `<a class="more" href="#follow">之後 60 日${icon('right', 16)}</a>` : ''}</header>
        ${bdays.length ? `<ul class="plist">${bdays.map((b) => birthdayRow(ctx, b)).join('')}</ul>` : '<p class="empty-line">未來 30 日冇人生日。</p>'}
      </section>
    </div>
  </div>
  <div class="ov-band">
    <section class="panel" aria-labelledby="wk-h"><header class="panel-head"><h2 id="wk-h">每星期聯絡次數</h2></header>${weeklyChart(ctx)}</section>
    <section class="panel" aria-labelledby="ch-h"><header class="panel-head"><h2 id="ch-h">點樣聯絡</h2></header>${channelList(ctx)}</section>
    <section class="panel" aria-labelledby="gp-h"><header class="panel-head"><h2 id="gp-h">群組</h2><a class="more" href="#manage" data-act="goto-groups">管理${icon('right', 16)}</a></header>${groupList(ctx)}</section>
  </div>
  <section class="panel recent-panel" aria-labelledby="rc-h"><header class="panel-head"><h2 id="rc-h">最近紀錄</h2></header>${recentList(ctx)}</section>`}
</div>`;
}

function emptyState() {
  return `<section class="empty-hero">
    <div class="empty-orbit" aria-hidden="true"><i></i><i></i><i></i><b>我</b></div>
    <div>
      <h2>由一位開始</h2>
      <p>加入聯絡人之後，佢哋會按幾耐冇聯絡排喺個圈度；設定「保持聯絡」就會提你。</p>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" data-act="new">${icon('plus', 18)}新增聯絡人</button>
        <button type="button" class="btn" data-act="import-vcf">${icon('upload', 18)}匯入手機通訊錄</button>
        <button type="button" class="btn btn-ghost" data-act="demo-load">睇吓示範</button>
      </div>
    </div>
  </section>`;
}

// 畫聯絡圈：用實際像素畫，闊度變就重畫。
export function mount(root, ctx, { animate }) {
  const cleanups = [];
  const svg = root.querySelector('#orbit');
  if (svg) {
    const model = orbitModel(ctx);
    let first = animate;
    const draw = () => { drawOrbit(svg, model, ctx, first); first = false; };
    const ro = new ResizeObserver(draw);
    ro.observe(svg);
    cleanups.push(() => ro.disconnect());
    const onMove = (e) => {
      const g = e.target.closest?.('.dot');
      if (!g) { hideTip(); return; }
      showTip(g.dataset.tip, e.clientX, e.clientY);
    };
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerleave', hideTip);
    svg.addEventListener('focusin', (e) => {
      const g = e.target.closest?.('.dot');
      if (!g) return;
      const r = g.getBoundingClientRect();
      showTip(g.dataset.tip, r.left + r.width / 2, r.top);
    });
    svg.addEventListener('focusout', hideTip);
    svg.addEventListener('click', (e) => {
      const g = e.target.closest?.('.dot');
      if (g) { hideTip(); location.hash = `contact-${g.dataset.id}`; }
    });
    svg.addEventListener('keydown', (e) => {
      const g = e.target.closest?.('.dot');
      if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); location.hash = `contact-${g.dataset.id}`; }
    });
  }
  const wk = root.querySelector('.wk-cols');
  if (wk) {
    const move = (e) => { const col = e.target.closest?.('.wk-col'); if (!col) { hideTip(); return; } showTip(col.dataset.tip, e.clientX, e.clientY); };
    wk.addEventListener('pointermove', move);
    wk.addEventListener('pointerleave', hideTip);
  }
  cleanups.push(hideTip);
  return () => cleanups.forEach((f) => f());
}

// 估計群組名有幾闊（唔使真係量）：中文一個字一個字位，英文數字大約六成
const LABEL_FS = 13;
const textW = (str) => [...str].reduce((acc, ch) => acc + (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u25CF]/.test(ch) ? LABEL_FS : ch === ' ' ? LABEL_FS * 0.28 : LABEL_FS * 0.62), 0);
function drawOrbit(svg, model, ctx, animate) {
  const W = svg.clientWidth, H = svg.clientHeight;
  if (!W || !H) return;
  const small = W < 520;
  const topPad = small ? 26 : 34;
  const lrPad = small ? 8 : 12;
  const cx = W / 2, cy = H / 2;
  // 每格嘅角度：人多嘅格闊啲；每格都加返啲底，得一兩個人嘅格都放得落個點
  const showTicks = !small || W > 360;
  const GAP = showTicks ? (small ? 0.34 : 0.3) : 0.08;
  const span = Math.PI * 2 - GAP;
  const weight = model.sectors.reduce((a, s) => a + s.items.length + 3, 0);
  let a = -Math.PI / 2 + GAP / 2;
  for (const s of model.sectors) { s.a1 = a; s.a2 = a + (span * (s.items.length + 3)) / weight; a = s.a2; }

  // 群組名：細畫面左右兩邊嘅名分兩行（名／人數），慳返啲闊度
  const labels = model.sectors.map((s) => {
    const mid = (s.a1 + s.a2) / 2, cos = Math.cos(mid), sin = Math.sin(mid);
    const dot = s.color == null ? 0 : LABEL_FS * 1.25;
    const two = small && Math.abs(cos) > 0.55;
    const w = two ? Math.max(dot + textW(s.name), textW(String(s.items.length))) : dot + textW(`${s.name} ${s.items.length}`);
    return { s, mid, cos, sin, w, two, anchor: Math.abs(cos) < 0.28 ? 'middle' : cos > 0 ? 'start' : 'end' };
  });
  // 個圈幾大：上下留位俾刻度同名；左右就睇群組名要幾闊，唔夠位就縮細個圈（但唔會細過一個底線）
  let R = Math.min(W / 2 - (small ? 22 : 40), H / 2 - topPad);
  for (const L of labels) if (L.anchor !== 'middle') R = Math.min(R, (W / 2 - 6 - L.w) / Math.abs(L.cos) - lrPad);
  R = Math.max(R, 70, Math.min(W, H) / 2 * 0.64);
  const r0 = R * (small ? 0.17 : 0.15);
  // 每圈闊度：介乎「面積一樣」（入面幾圈厚啲，最近聯絡嘅人通常最多）同「闊度一樣」之間。
  // 試幾個比例，揀一個令啲點可以畫得最大、又放得晒所有人嘅。
  const blend = (t) => (i) => {
    const f = (i + 1) / 5;
    return (1 - t) * Math.sqrt(r0 * r0 + (R * R - r0 * r0) * f) + t * (r0 + (R - r0) * f);
  };
  let edge = blend(0.5);
  const inner = (i) => (i === 0 ? r0 : edge(i - 1));

  // 每圈排幾行點，平時排喺圈嘅正中；放唔晒就推向外邊（越外弧越長，放得多啲）
  const rows = (b, r, outward = false) => {
    const D = 2 * r + 3, lo = inner(b), hi = edge(b), out = [];
    if (hi - lo < 2 * r + 2) return out;
    const n = Math.max(1, Math.floor((hi - lo) / D));
    const used = n * D;
    const mid = lo + (hi - lo - used) / 2;
    const start = outward ? Math.max(mid, hi - used) : mid;
    for (let k = 0; k < n; k++) out.push(start + D / 2 + k * D);
    return out;
  };
  // 一行放得幾多個點：弧長減兩邊同分隔線嘅距離
  const EDGE = 3.5;
  const perRow = (s, radius, r) => Math.max(0, Math.floor(((s.a2 - s.a1) * radius - 2 * EDGE) / (2 * r + 3)));
  const capacity = (s, b, r, outward = true) => rows(b, r, outward).reduce((acc, rr) => acc + perRow(s, rr, r), 0);
  const need = model.sectors.map((s) => [0, 1, 2, 3, 4].map((b) => s.items.filter((i) => i.band === b).length));
  const fits = (r) => model.sectors.every((s, si) => need[si].every((n, b) => n === 0 || capacity(s, b, r) >= n));
  const MAX_R = small ? 12 : 16, MIN_R = 4.5;
  let dotR = 0, best = 0.5;
  for (const t of [0.5, 0.3, 0.7, 0.1, 0.9]) {
    edge = blend(t);
    let r = MAX_R;
    while (r > MIN_R && !fits(r)) r -= 0.5;
    if (r > dotR) { dotR = r; best = t; }
  }
  edge = blend(best);

  const parts = [];
  // 背景：五圈由淺到深
  for (let b = 4; b >= 0; b--) parts.push(`<circle class="band b${b}" cx="${cx}" cy="${cy}" r="${edge(b)}"/>`);
  // 分隔：用底色做隙，唔畫深色線
  for (const s of model.sectors) for (const ang of [s.a1, s.a2]) {
    parts.push(`<line class="sep" x1="${cx + Math.cos(ang) * r0}" y1="${cy + Math.sin(ang) * r0}" x2="${cx + Math.cos(ang) * (R + 1)}" y2="${cy + Math.sin(ang) * (R + 1)}"/>`);
  }
  for (let b = 0; b < 4; b++) parts.push(`<circle class="ring" cx="${cx}" cy="${cy}" r="${edge(b)}"/>`);
  // 圈嘅刻度（頂部空隙）
  if (showTicks) {
    ['7 日', '30 日', '90 日', '半年'].forEach((t, b) => {
      parts.push(`<text class="tick" x="${cx}" y="${cy - edge(b) + 13}" text-anchor="middle">${t}</text>`);
    });
  }
  // 群組名（有一層底色勾邊，萬一貼近個圈都睇得清）
  for (const L of labels) {
    const { s, anchor } = L;
    const lr = R + lrPad;
    let x = cx + L.cos * lr;
    const y = cy + L.sin * lr;
    x = anchor === 'end' ? Math.max(x, L.w + 4) : anchor === 'start' ? Math.min(x, W - L.w - 4) : Math.min(Math.max(x, L.w / 2 + 4), W - L.w / 2 - 4);
    const dy = L.sin > 0.5 ? 14 : L.sin < -0.5 ? -4 : 5;
    const dotT = s.color == null ? '' : `<tspan class="gl" style="fill:var(--g${s.color})">● </tspan>`;
    const body = L.two
      ? `<tspan x="${x}" y="${y + dy - 8}">${dotT}${esc(s.name)}</tspan><tspan x="${x}" y="${y + dy + 7}" class="gl-n">${s.items.length}</tspan>`
      : `${dotT}${esc(`${s.name} ${s.items.length}`)}`;
    parts.push(`<g class="sector-label"><text x="${x}" y="${y + dy}" text-anchor="${anchor}">${body}</text></g>`);
  }
  // 中間：我
  parts.push(`<circle class="me" cx="${cx}" cy="${cy}" r="${r0 - 3}"/><text class="me-t" x="${cx}" y="${cy + 6}" text-anchor="middle">我</text>`);
  // 人
  const showText = dotR >= 10.5;
  let order = 0;
  const focusable = model.items.length <= 60;
  for (const s of model.sectors) {
    for (let b = 0; b < 5; b++) {
      const list = s.items.filter((i) => i.band === b);
      if (!list.length) continue;
      const rr = rows(b, dotR, capacity(s, b, dotR, false) < list.length);
      let idx = 0;
      for (const radius of rr) {
        if (idx >= list.length) break;
        const cap = perRow(s, radius, dotR);
        const remainingRows = rr.length - rr.indexOf(radius);
        const take = Math.min(cap, Math.ceil((list.length - idx) / remainingRows));
        // 平均分喺呢一行（兩邊留返分隔線嘅位）
        const usable = s.a2 - s.a1 - (2 * EDGE) / radius;
        for (let j = 0; j < take && idx < list.length; j++, idx++) {
          const it = list[idx];
          const ang = s.a1 + EDGE / radius + (usable * (j + 0.5)) / take;
          const x = cx + Math.cos(ang) * radius, y = cy + Math.sin(ang) * radius;
          const st = statusText(ctx.stateOf.get(it.c.id), it.last, ctx.now);
          const m = LOG_META[it.last.type] || LOG_META.other;
          const tip = `<b>${esc(it.c.name)}</b><span>上次：${esc(relDay(it.last.at, ctx.now))}（${m.label}）</span>${it.kind === 'overdue' || it.kind === 'soon' ? `<span class="${st.cls}">${esc(st.text)}</span>` : it.c.cadence ? `<span>${esc(cadenceLabel(it.c.cadence))}一次</span>` : ''}`;
          const photo = it.c.photo && ctx.photos.get(it.c.id);
          const nick = it.c.nick && [...it.c.nick].length <= 2 ? it.c.nick : '';
          const txt = showText ? esc(nick || avatarShort(it.c.name)) : '';
          parts.push(`<g class="dot k-${it.kind}${animate ? ' in' : ''}" data-id="${esc(it.c.id)}" data-tip="${esc(tip)}" ${focusable ? 'tabindex="0"' : ''} role="link" aria-label="${esc(`${it.c.name}，${relDay(it.last.at, ctx.now)}聯絡過${it.kind === 'overdue' ? `，${st.text}` : ''}`)}" style="--i:${order++};--ox:${(cx - x).toFixed(1)}px;--oy:${(cy - y).toFixed(1)}px">
            <circle class="hit" cx="${x}" cy="${y}" r="${Math.max(12, dotR + 2)}"/>
            <circle class="disc" cx="${x}" cy="${y}" r="${dotR}"/>
            ${photo ? `<image href="${esc(photo)}" x="${x - dotR + 1.5}" y="${y - dotR + 1.5}" width="${2 * dotR - 3}" height="${2 * dotR - 3}" clip-path="url(#avclip)" preserveAspectRatio="xMidYMid slice"/>` : showText ? `<text x="${x}" y="${y + dotR * 0.34}" text-anchor="middle" style="font-size:${Math.round(dotR * (txt.length > 1 ? 0.72 : 0.9))}px">${txt}</text>` : ''}
          </g>`);
        }
      }
      if (idx < list.length) {
        const mid = (s.a1 + s.a2) / 2, radius = (inner(b) + edge(b)) / 2;
        parts.push(`<text class="more-n" x="${cx + Math.cos(mid) * radius}" y="${cy + Math.sin(mid) * radius + 4}" text-anchor="middle">+${list.length - idx}</text>`);
      }
    }
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><clipPath id="avclip" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>${parts.join('')}`;
}

// 圈入面嘅字：中文名取最後一個字（細圈放唔落兩個），英文取首字母
function avatarShort(name) {
  const chars = [...String(name).trim()];
  if (/[㐀-鿿]/.test(chars[0] || '')) {
    const cjk = chars.filter((ch) => /[㐀-鿿]/.test(ch));
    return cjk.length <= 2 ? cjk.join('') : cjk.slice(-2).join('');
  }
  const w = String(name).trim().split(/\s+/);
  return ((w[0]?.[0] || '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
}
