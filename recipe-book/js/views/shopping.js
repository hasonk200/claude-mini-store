// 買餸清單：按貨架分類、同一樣嘢自動合併份量、剔咗就落去「已買」；可以複製或者分享去 WhatsApp。
import { html, cls } from '../dom.js';
import { icon } from '../icons.js';
import { ui, rerender, href } from '../ctx.js';
import { state, today, addShoppingText, updateShopping, removeShopping, restoreShopping, addPlanToShopping, unshoppedPlan } from '../store.js';
import { groupByAisle, formatParts, listToText } from '../lib/shopping.js';
import { guideForName } from '../lib/guides.js';
import { weekDates, startOfWeek } from '../lib/dates.js';
import { pageHead, emptyState } from './parts.js';
import { toast, copyText, shareOrCopy, buzz } from '../ui.js';

function item(it) {
  const amount = formatParts(it.parts);
  const g = guideForName(it.name, state.guides);
  const sources = (it.sources || []).map((s) => s.title);
  return html`<li class=${cls('shop-item', it.checked && 'is-checked')} data-key=${`s-${it.id}`}>
    <button type="button" class="shop-check" data-act="shop-toggle" data-id=${it.id} aria-pressed=${it.checked ? 'true' : 'false'}>
      <span class="tick-box" aria-hidden="true">${icon('check')}</span>
      <span class="shop-text">
        <span class="shop-line">
          <span class="shop-name">${it.name}</span>
          ${amount ? html`<span class="shop-amt">${amount}</span>` : ''}
        </span>
        ${g?.english ? html`<span class="shop-en" lang="en">${g.english}</span>` : ''}
        ${it.note ? html`<span class="shop-note">${it.note}</span>` : ''}
        ${sources.length ? html`<span class="shop-src">${icon('book')}${sources.join('、')}</span>` : ''}
      </span>
    </button>
    <button type="button" class="icon-btn shop-more" data-act="shop-edit" data-id=${it.id} aria-label=${`改「${it.name}」`}>${icon('more')}</button>
  </li>`;
}

const upcomingDates = () => {
  const t = today();
  return weekDates(startOfWeek(t, state.settings.weekStartsOn)).filter((d) => d >= t);
};

export default {
  title: () => '買餸清單',
  render() {
    const list = state.shopping;
    const toBuy = list.filter((x) => !x.checked);
    const bought = list.filter((x) => x.checked);
    const groups = groupByAisle(list);
    const planned = unshoppedPlan(upcomingDates()).length;
    const sub = !list.length ? '想買乜，打落嚟就得' : toBuy.length ? `仲有 ${toBuy.length} 樣未買` : '全部買齊喇！';
    return html`<div class="shopping narrow">
      ${pageHead('買餸清單', {
        sub,
        actions: toBuy.length
          ? html`<button type="button" class="btn btn-ghost" data-act="shop-share">${icon('share')}<span>分享</span></button>`
          : '',
      })}

      <form class="shop-add" data-submit="shop-add" autocomplete="off">
        <label class="sr-only" for="shop-add-input">加一樣嘢</label>
        <input class="input" id="shop-add-input" name="text" data-input="shop-text" value=${ui.shopText} placeholder="例如：雞蛋 1 盒、番茄 3 個" enterkeyhint="done" maxlength="200">
        <button type="submit" class="btn btn-primary">${icon('plus')}<span>加入</span></button>
      </form>

      ${planned
        ? html`<button type="button" class="link-card plan-to-shop" data-act="shop-from-plan">
            ${icon('calendar')}
            <span><strong>由餐單加入材料</strong><span class="muted">今個星期有 ${planned} 餐嘅材料未加，一撳就加晒</span></span>
          </button>`
        : ''}

      ${groups.length
        ? html`<div class="aisles">${groups.map((g) => html`<section class="aisle" data-key=${`a-${g.id}`} aria-labelledby=${`ah-${g.id}`}>
            <h2 class="aisle-title" id=${`ah-${g.id}`}>${g.label}<span class="aisle-count">${g.items.length}</span></h2>
            <ul class="shop-list">${g.items.map(item)}</ul>
          </section>`)}</div>`
        : ''}

      ${bought.length
        ? html`<section class="aisle bought" aria-labelledby="ah-bought">
            <div class="aisle-head">
              <h2 class="aisle-title" id="ah-bought">已買<span class="aisle-count">${bought.length}</span></h2>
              <button type="button" class="btn btn-ghost btn-sm" data-act="shop-clear-done">${icon('trash')}<span>清走已買</span></button>
            </div>
            <ul class="shop-list">${bought.map(item)}</ul>
          </section>`
        : ''}

      ${!list.length
        ? emptyState({
            title: '清單係空嘅',
            body: '喺食譜撳「加入買餸」，或者喺餐單一次過加成個星期嘅材料；同一樣嘢會自動加埋份量。',
            action: html`<a class="btn btn-ghost" href="#/recipes">揀食譜</a>`,
          })
        : ''}

      ${list.length
        ? html`<div class="shop-foot">
            <button type="button" class="btn btn-ghost" data-act="shop-copy">${icon('copy')}<span>複製成段文字</span></button>
          </div>`
        : ''}
      <p class="pantry-note muted">${icon('info')}<span>鹽、糖、生抽呢啲常備材料唔會自動加入。<a href=${href('/settings', { focus: 'pantry' })}>改常備材料</a></span></p>
    </div>`;
  },
  inputs: {
    'shop-text'(value) {
      ui.shopText = value;
    },
  },
  submits: {
    async 'shop-add'(fd, form) {
      const text = String(fd.get('text') || '').trim();
      if (!text) return;
      const added = await addShoppingText(text);
      ui.shopText = '';
      const input = form.querySelector('input');
      if (input) input.value = '';
      if (added.length) {
        buzz(8);
        toast(`已加入：${added.join('、')}`);
      } else toast('加唔到，請打材料名，例如「雞蛋 1 盒」。');
    },
  },
  actions: {
    async 'shop-toggle'({ id }) {
      const it = state.shopping.find((x) => x.id === id);
      if (!it) return;
      buzz(8);
      await updateShopping(id, { checked: !it.checked });
    },
    'shop-edit'({ id }) {
      ui.sheet = { kind: 'shop-item', id };
      rerender();
    },
    async 'shop-clear-done'() {
      const ids = state.shopping.filter((x) => x.checked).map((x) => x.id);
      if (!ids.length) return;
      const removed = await removeShopping(ids);
      toast(`已清走 ${removed.length} 樣已買`, { action: { label: '復原', run: () => restoreShopping(removed) } });
    },
    async 'shop-copy'() {
      const ok = await copyText(listToText(state.shopping));
      toast(ok ? '已複製，可以貼去 WhatsApp。' : '複製唔到，請再試一次。');
    },
    async 'shop-share'() {
      const res = await shareOrCopy({ title: '買餸清單', text: listToText(state.shopping) });
      if (res === 'copied') toast('已複製，可以貼去 WhatsApp。');
      else if (res === 'failed') toast('分享唔到，請再試一次。');
    },
    async 'shop-from-plan'() {
      const res = await addPlanToShopping(upcomingDates());
      if (!res.recipes) toast(res.already ? '今個星期嘅材料已經加咗。' : '今個星期冇未煮嘅食譜。');
      else toast(`已加入 ${res.recipes} 個食譜嘅材料（${res.added.length} 樣）${res.skipped.length ? '，常備材料冇加' : ''}`);
    },
  },
};

