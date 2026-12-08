// 跟進：過咗時間、就快到、未有紀錄、生日（60 日內）、暫停咗。
import { esc, avatar } from '../ui.js';
import { icon } from '../icons.js';
import { followRow, birthdayRow } from './overview.js';
import { fmtDate } from '../logic.js';

export function render(ctx) {
  const f = ctx.follow;
  const todo = f.overdue.length + f.soon.length;
  const title = f.overdue.length ? `${f.overdue.length} 位過咗預定時間` : todo ? `${todo} 位就快要聯絡` : '全部人都保持緊聯絡';
  const lead = f.overdue.length
    ? '由最耐嗰位開始。打完電話或者傾完，撳剔號記低，佢就會由呢度消失。'
    : todo ? '未過時間，但係就到。' : '設咗「保持聯絡」嘅人，過咗時間就會出現喺度。';
  const bdays = ctx.birthdays.filter((b) => b.days <= 60);
  const section = (id, title, list, note, rowFn = (x) => followRow(ctx, x)) => list.length
    ? `<section class="panel" aria-labelledby="${id}"><header class="panel-head"><h2 id="${id}">${title}</h2><span class="count">${list.length}</span></header>${note ? `<p class="panel-sub">${note}</p>` : ''}<ul class="plist">${list.map(rowFn).join('')}</ul></section>`
    : '';
  const snoozeRow = (x) => `<li class="prow">
    <a class="prow-main" href="#contact-${esc(x.c.id)}">${avatar(x.c, ctx.photos, 38)}<span class="prow-text"><b>${esc(x.c.name)}</b><span class="prow-sub">暫停到 ${esc(fmtDate(x.s.until, { weekday: true }))}</span></span></a>
    <span class="prow-acts"><button type="button" class="btn btn-sm" data-act="unsnooze" data-id="${esc(x.c.id)}">恢復提醒</button></span>
  </li>`;
  const none = !todo && !f.never.length && !bdays.length && !f.snoozed.length;
  return `<div class="page follow">
    <header class="page-head"><div><h1 class="h1" tabindex="-1">${esc(title)}</h1><p class="lead">${esc(lead)}</p></div>
      <div class="head-tools"><button type="button" class="btn btn-ghost" data-act="log">${icon('check', 18)}記一筆</button></div></header>
    ${none ? `<section class="empty-hero slim"><div><h2>未有提醒</h2><p>喺聯絡人嘅詳細頁揀「保持聯絡」幾耐一次，例如媽咪每星期、舊同學每半年。</p><a class="btn btn-primary" href="#people">揀聯絡人</a></div></section>` : `
    <div class="follow-grid">
      <div class="follow-main">
        ${section('f-over', '過咗預定時間', f.overdue, '')}
        ${section('f-soon', '就快到', f.soon, '')}
        ${section('f-never', '設咗提醒，未有紀錄', f.never, '記低上次幾時聯絡過，就會開始計時間。')}
        ${!todo && !f.never.length ? '<section class="panel"><header class="panel-head"><h2>要聯絡</h2></header><p class="empty-line">冇人過咗預定時間。</p></section>' : ''}
      </div>
      <div class="follow-side">
        ${bdays.length ? `<section class="panel" aria-labelledby="f-bd"><header class="panel-head"><h2 id="f-bd">生日</h2><span class="muted">未來 60 日</span></header><ul class="plist">${bdays.map((b) => birthdayRow(ctx, b)).join('')}</ul></section>` : '<section class="panel"><header class="panel-head"><h2>生日</h2></header><p class="empty-line">未來 60 日冇人生日。</p></section>'}
        ${section('f-snooze', '暫停咗', f.snoozed, '', snoozeRow)}
      </div>
    </div>`}
  </div>`;
}
