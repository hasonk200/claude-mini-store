// 買餸清單：按貨架分類、同一樣嘢自動合併份量、剔咗就落去「已買」；可以複製或者分享去 WhatsApp。
import { html, cls } from '../dom.js';
import { L, isEn } from '../i18n.js';
import { icon } from '../icons.js';
import { ui, rerender, href } from '../ctx.js';
import { state, today, addShoppingText, updateShopping, removeShopping, restoreShopping, addPlanToShopping, unshoppedPlan } from '../store.js';
import { groupByAisle, formatParts, listToText } from '../lib/shopping.js';
import { guideForName } from '../lib/guides.js';
import { weekDates, startOfWeek } from '../lib/dates.js';
import { pageHead, emptyState } from './parts.js';
import { toast, copyText, shareOrCopy, buzz } from '../ui.js';

function item(it) {
  const amount = formatParts(it.parts, it.name);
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
        ${g?.english && g.english !== it.name ? html`<span class="shop-en" lang=${isEn() ? 'zh-Hant-HK' : 'en'}>${g.english}</span>` : ''}
        ${it.note ? html`<span class="shop-note">${it.note}</span>` : ''}
        ${sources.length ? html`<span class="shop-src">${icon('book')}${sources.join(L('、', ', '))}</span>` : ''}
      </span>
    </button>
    <button type="button" class="icon-btn shop-more" data-act="shop-edit" data-id=${it.id} aria-label=${L(`改「${it.name}」`, `Edit “${it.name}”`)}>${icon('more')}</button>
  </li>`;
}

const upcomingDates = () => {
  const t = today();
  return weekDates(startOfWeek(t, state.settings.weekStartsOn)).filter((d) => d >= t);
};

export default {
  title: () => L('買餸清單', 'Shopping list'),
  render() {
    const list = state.shopping;
    const toBuy = list.filter((x) => !x.checked);
    const bought = list.filter((x) => x.checked);
    const groups = groupByAisle(list);
    const planned = unshoppedPlan(upcomingDates()).length;
    const sub = !list.length
      ? L('想買乜，打落嚟就得', 'Type what you need to buy')
      : toBuy.length
        ? L(`仲有 ${toBuy.length} 樣未買`, `${toBuy.length} item${toBuy.length === 1 ? '' : 's'} to buy`)
        : L('全部買齊喇！', 'All bought!');
    return html`<div class="shopping narrow">
      ${pageHead(L('買餸清單', 'Shopping list'), {
        sub,
        actions: toBuy.length
          ? html`<button type="button" class="btn btn-ghost" data-act="shop-share">${icon('share')}<span>${L('分享', 'Share')}</span></button>`
          : '',
      })}

      <form class="shop-add" data-submit="shop-add" autocomplete="off">
        <label class="sr-only" for="shop-add-input">${L('加一樣嘢', 'Add an item')}</label>
        <input class="input" id="shop-add-input" name="text" data-input="shop-text" value=${ui.shopText} placeholder=${L('例如：雞蛋 1 盒、番茄 3 個', 'e.g. 1 box eggs, 3 tomatoes')} enterkeyhint="done" maxlength="200">
        <button type="submit" class="btn btn-primary">${icon('plus')}<span>${L('加入', 'Add')}</span></button>
      </form>

      ${planned
        ? html`<button type="button" class="link-card plan-to-shop" data-act="shop-from-plan">
            ${icon('calendar')}
            <span><strong>${L('由餐單加入材料', 'Add from meal plan')}</strong><span class="muted">${L(`今個星期有 ${planned} 餐嘅材料未加，一撳就加晒`, `${planned} planned meal${planned === 1 ? '' : 's'} this week not added yet. One tap adds them all.`)}</span></span>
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
              <h2 class="aisle-title" id="ah-bought">${L('已買', 'Bought')}<span class="aisle-count">${bought.length}</span></h2>
              <button type="button" class="btn btn-ghost btn-sm" data-act="shop-clear-done">${icon('trash')}<span>${L('清走已買', 'Clear bought')}</span></button>
            </div>
            <ul class="shop-list">${bought.map(item)}</ul>
          </section>`
        : ''}

      ${!list.length
        ? emptyState({
            title: L('清單係空嘅', 'Your list is empty'),
            body: L('喺食譜撳「加入買餸」，或者喺餐單一次過加成個星期嘅材料；同一樣嘢會自動加埋份量。', 'Tap “Add to shopping” on a recipe, or add the whole week from the meal plan. The same item is merged automatically.'),
            action: html`<a class="btn btn-ghost" href="#/recipes">${L('揀食譜', 'Browse recipes')}</a>`,
          })
        : ''}

      ${list.length
        ? html`<div class="shop-foot">
            <button type="button" class="btn btn-ghost" data-act="shop-copy">${icon('copy')}<span>${L('複製成段文字', 'Copy as text')}</span></button>
          </div>`
        : ''}
      <p class="pantry-note muted">${icon('info')}<span>${L('鹽、糖、生抽呢啲常備材料唔會自動加入。', 'Pantry basics like salt, sugar and soy sauce aren’t added automatically. ')}<a href=${href('/settings', { focus: 'pantry' })}>${L('改常備材料', 'Edit pantry')}</a></span></p>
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
        toast(L(`已加入：${added.join('、')}`, `Added: ${added.join(', ')}`));
      } else toast(L('加唔到，請打材料名，例如「雞蛋 1 盒」。', 'Couldn’t add that. Type an item name, e.g. “1 box eggs”.'));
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
      toast(L(`已清走 ${removed.length} 樣已買`, `Cleared ${removed.length} bought item${removed.length === 1 ? '' : 's'}`), { action: { label: L('復原', 'Undo'), run: () => restoreShopping(removed) } });
    },
    async 'shop-copy'() {
      const ok = await copyText(listToText(state.shopping));
      toast(ok ? L('已複製，可以貼去 WhatsApp。', 'Copied. Paste it into any chat.') : L('複製唔到，請再試一次。', 'Couldn’t copy. Please try again.'));
    },
    async 'shop-share'() {
      const res = await shareOrCopy({ title: L('買餸清單', 'Shopping list'), text: listToText(state.shopping) });
      if (res === 'copied') toast(L('已複製，可以貼去 WhatsApp。', 'Copied. Paste it into any chat.'));
      else if (res === 'failed') toast(L('分享唔到，請再試一次。', 'Couldn’t share. Please try again.'));
    },
    async 'shop-from-plan'() {
      const res = await addPlanToShopping(upcomingDates());
      if (!res.recipes) toast(res.already ? L('今個星期嘅材料已經加咗。', 'This week’s ingredients are already added.') : L('今個星期冇未煮嘅食譜。', 'Nothing left to cook this week.'));
      else {
        toast(
          L(
            `已加入 ${res.recipes} 個食譜嘅材料（${res.added.length} 樣）${res.skipped.length ? '，常備材料冇加' : ''}`,
            `Added ingredients for ${res.recipes} recipe${res.recipes === 1 ? '' : 's'} (${res.added.length} item${res.added.length === 1 ? '' : 's'})${res.skipped.length ? '; pantry items skipped' : ''}`,
          ),
        );
      }
    },
  },
};

