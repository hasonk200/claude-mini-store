// 網址 #/… → 畫面。全部用 hash，放喺 GitHub Pages 都唔使伺服器設定。

const ROUTES = [
  ['today', /^\/?(?:today)?$/],
  ['library', /^\/recipes$/],
  ['recipe', /^\/recipe\/([a-z0-9_-]{1,80})$/i],
  ['cook', /^\/cook\/([a-z0-9_-]{1,80})$/i],
  ['editor', /^\/new$/],
  ['editor', /^\/edit\/([a-z0-9_-]{1,80})$/i],
  ['plan', /^\/plan$/],
  ['shopping', /^\/shopping$/],
  ['guides', /^\/guides$/],
  ['guide', /^\/guide\/([a-z0-9_-]{1,80})$/i],
  ['guideEditor', /^\/guide-new$/],
  ['guideEditor', /^\/guide-edit\/([a-z0-9_-]{1,80})$/i],
  ['settings', /^\/settings$/],
  ['share', /^\/share\/([A-Za-z0-9_-]{2,60000})$/],
];

/** '#/recipe/abc?step=2' → { name: 'recipe', id: 'abc', query: { step: '2' }, path } */
export function parseHash(hash) {
  const h = String(hash || '').replace(/^#/, '');
  const [pathPart, queryPart = ''] = h.split('?');
  const path = pathPart || '/';
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  for (const [name, re] of ROUTES) {
    const m = path.match(re);
    if (m) return { name, id: m[1] || null, query, path };
  }
  return { name: 'notFound', id: null, query, path };
}

/** 砌網址：href('/recipes', { q: '雞', cat: '' }) → '#/recipes?q=雞'（空值唔要）。 */
export function href(path, query = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== '' && v != null && v !== false) q.set(k, v === true ? '1' : String(v));
  const s = q.toString();
  return `#${path}${s ? `?${s}` : ''}`;
}

/** 主要分頁（手機底部、桌面側邊）。 */
export const TABS = [
  { id: 'today', label: '今日', icon: 'today', path: '/' },
  { id: 'library', label: '食譜', icon: 'book', path: '/recipes' },
  { id: 'guides', label: '食材', icon: 'cleaver', path: '/guides' },
  { id: 'plan', label: '餐單', icon: 'calendar', path: '/plan' },
  { id: 'shopping', label: '買餸', icon: 'basket', path: '/shopping' },
];

/** 每個畫面屬於邊個分頁（底部分頁列要亮邊個）。 */
export function tabOf(route) {
  switch (route.name) {
    case 'library':
    case 'recipe':
    case 'editor':
    case 'share':
      return 'library';
    case 'guides':
    case 'guide':
    case 'guideEditor':
      return 'guides';
    case 'plan':
      return 'plan';
    case 'shopping':
      return 'shopping';
    case 'settings':
      return 'settings';
    case 'notFound':
      return null;
    default:
      return 'today';
  }
}
