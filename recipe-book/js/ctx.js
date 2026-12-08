// 畫面共用嘅狀態同工具：而家喺邊頁、暫存嘅輸入、重畫、轉頁。各個畫面都 import 呢度，避免互相 import。
import { parseHash, href } from './router.js';

/** 只存喺記憶體嘅畫面狀態（重新整理就冇；資料本身喺 store）。 */
export const ui = {
  route: parseHash(typeof location !== 'undefined' ? location.hash : ''),
  /** 今日推介：{ meal, id, seen: [] } */
  pick: null,
  /** 食譜頁揀咗幾多人份：{ [recipeId]: n } */
  servings: {},
  /** 編輯中嘅食譜草稿 */
  draft: null,
  /** 編輯中嘅食材筆記草稿 */
  guideDraft: null,
  /** 面板：{ kind, ...資料 } */
  sheet: null,
  /** 煮食模式：材料清單開咗未、剔咗邊啲材料 */
  cook: { panel: false, ticked: {} },
  /** 買餸頁打緊嘅字 */
  shopText: '',
  /** 新版 App 已經下載好 */
  updateReady: false,
  /** 資料未讀完 */
  loading: true,
};

let renderer = () => {};
export const setRenderer = (fn) => {
  renderer = fn;
};
/** 要求重畫（同一格畫面內合併成一次）。 */
export const rerender = () => renderer();

/** 轉頁。replace：唔加入上一頁紀錄（例如搜尋打字）。 */
export function go(path, query = {}, { replace = false } = {}) {
  const target = href(path, query);
  if (replace) {
    history.replaceState(history.state, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else if (location.hash !== target) {
    location.hash = target;
  } else {
    rerender();
  }
}

// 每個瀏覽紀錄都蓋個「第幾頁」印（history.state.idx），咁「‹ 返回」先知道上一頁係咪仲喺 App 入面。
let lastIdx = 0;
export function trackHistory() {
  const st = history.state;
  if (st && typeof st.idx === 'number') lastIdx = st.idx;
  else {
    lastIdx = st === null && lastIdx === 0 && !trackHistory.started ? 0 : lastIdx + 1;
    history.replaceState({ ...(st || {}), idx: lastIdx }, '');
  }
  trackHistory.started = true;
}

/** 返上一頁；上一頁唔係 App（例如直接開連結）就去 fallback。 */
export function back(fallback = '/') {
  if ((history.state?.idx ?? 0) > 0) history.back();
  else go(fallback, {}, { replace: true });
}

export { href };
