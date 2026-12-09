// 收到分享嘅食譜（#/share/…）：先睇清楚，撳「加入我的食譜」先會儲存。
import { L } from '../i18n.js';
import { html } from '../dom.js';
import { icon } from '../icons.js';
import { rerender, go } from '../ctx.js';
import { state, saveRecipe } from '../store.js';
import { decodeRecipe } from '../lib/share.js';
import { parseIngredients, formatItemLine } from '../lib/ingredients.js';
import { normalize } from '../lib/text.js';
import { photo, metaRow, emptyState } from './parts.js';
import { toast } from '../ui.js';

const shared = { payload: '', status: 'idle', recipe: null };

export default {
  title: () => (shared.recipe ? L(`收到食譜：${shared.recipe.title}`, `Shared recipe: ${shared.recipe.title}`) : L('收到食譜', 'Shared recipe')),
  render(route) {
    if (shared.payload !== route.id) {
      shared.payload = route.id;
      shared.status = 'loading';
      shared.recipe = null;
      decodeRecipe(route.id).then((r) => {
        if (shared.payload !== route.id) return;
        shared.recipe = r;
        shared.status = r ? 'ok' : 'error';
        rerender();
      });
    }
    if (shared.status === 'loading') {
      return html`<div class="loading narrow" aria-busy="true"><h1 class="sr-only" id="page-title" tabindex="-1">${L('打開緊食譜', 'Opening recipe')}</h1><div class="skel skel-photo"></div><div class="skel skel-title"></div></div>`;
    }
    if (shared.status === 'error') {
      return html`<div class="narrow">
        <h1 class="sr-only" id="page-title" tabindex="-1">${L('打唔開呢個食譜', 'Can’t open this recipe')}</h1>
        ${emptyState({
          title: L('打唔開呢個食譜連結', 'Can’t open this recipe link'),
          body: L('呢條連結可能唔完整（例如被訊息 App 截斷咗）。請對方再傳一次，或者用「複製食譜文字」再貼喺「加新食譜」。', 'The link may be incomplete (some chat apps cut long links). Ask them to send it again, or copy the recipe text and paste it into “New recipe”.'),
          action: html`<a class="btn btn-ghost" href="#/">${L('返今日', 'Go to Today')}</a>`,
        })}
      </div>`;
    }
    const r = shared.recipe;
    const items = parseIngredients(r.ingredients);
    const dupe = state.recipes.some((x) => normalize(x.title) === normalize(r.title));
    return html`<div class="share-view narrow">
      <p class="share-kicker">${icon('share')}${L('有人分享咗一個食譜畀你', 'Someone shared a recipe with you')}</p>
      <article class="share-card">
        <div class="share-photo">${photo(r, { size: 'lg', eager: true, alt: r.photo ? r.title : '' })}</div>
        <div class="share-info">
          <h1 class="recipe-title" id="page-title" tabindex="-1">${r.title}</h1>
          ${r.summary ? html`<p class="recipe-summary">${r.summary}</p>` : ''}
          ${metaRow(r, { difficulty: true })}
        </div>
        <div class="share-cols">
          <section>
            <h2 class="block-title">${L('材料', 'Ingredients')}</h2>
            <ul class="share-ing">${items.map((it) => (it.type === 'group' ? html`<li class="ing-group">${it.name}</li>` : html`<li>${formatItemLine(it)}</li>`))}</ul>
          </section>
          <section>
            <h2 class="block-title">${L('做法', 'Method')}</h2>
            <ol class="share-steps">${r.steps.map((s) => html`<li>${s}</li>`)}</ol>
          </section>
        </div>
        ${r.tips ? html`<aside class="tips"><h3 class="tips-title">${L('小貼士', 'Tips')}</h3><p>${r.tips}</p></aside>` : ''}
      </article>
      ${dupe ? html`<div class="notice">${icon('info')}<p>${L('你已經有個同名食譜；加入嘅話會變成另一個，唔會蓋過舊嗰個。', 'You already have a recipe with this name. Adding it creates a separate copy and won’t replace yours.')}</p></div>` : ''}
      <div class="share-actions">
        <button type="button" class="btn btn-primary btn-lg" data-act="share-save">${icon('plus')}<span>${L('加入我的食譜', 'Add to my recipes')}</span></button>
        <a class="btn btn-ghost btn-lg" href="#/">${L('唔要', 'No thanks')}</a>
      </div>
    </div>`;
  },
  actions: {
    async 'share-save'() {
      if (!shared.recipe) return;
      const saved = await saveRecipe(shared.recipe);
      if (!saved) {
        toast(L('加唔到，請再試一次。', 'Couldn’t add it. Please try again.'));
        return;
      }
      shared.payload = '';
      shared.recipe = null;
      go(`/recipe/${saved.id}`, {}, { replace: true });
      toast(L(`已加入「${saved.title}」`, `Added “${saved.title}”`));
    },
  },
};
