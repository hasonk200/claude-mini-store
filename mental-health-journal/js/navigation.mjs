import { $, $$ } from './shared/dom.mjs';

const PAGES = [
  'island',
  'arcade',
  'adventure',
  'haven',
  'today',
  'pet',
  'draw',
  'sos',
  'evidence',
  'ladder',
  'wisdom',
  'review',
  'plan',
  'about',
];
// Pages with their own button in the phone dock; every other page sits behind 「更多」.
const DOCK = ['island', 'haven', 'today', 'draw', 'pet'];
let routes, beforeNavigate, afterNavigate;

function toggleMenu(open) {
  $('.nav').classList.toggle('open', open);
  $('#nav-more').setAttribute('aria-expanded', String(open));
}
function go(page) {
  if (!PAGES.includes(page)) return;
  beforeNavigate(page);
  $$('.page').forEach((p) => p.classList.toggle('on', p.id === 'page-' + page));
  toggleMenu(false);
  $('#nav-more').classList.toggle('here', !DOCK.includes(page));
  $$('.tab[data-page]').forEach((t) =>
    t.setAttribute(
      'aria-current',
      t.dataset.page === page ||
        (t.dataset.page === 'island' && page === 'haven') ||
        (t.dataset.page === 'arcade' && page === 'adventure')
        ? 'page'
        : 'false',
    ),
  );
  routes[page]?.();
  afterNavigate();
  try {
    history.replaceState(null, '', '#' + page);
  } catch (e) {}
  window.scrollTo(0, 0);
}
function initializeNavigation(options) {
  ({ routes, beforeNavigate, afterNavigate } = options);
  $$('.tab[data-page]').forEach((t) => t.addEventListener('click', () => go(t.dataset.page)));
  $('#nav-more').addEventListener('click', () => toggleMenu(!$('.nav').classList.contains('open')));
  $('#nav-scrim').addEventListener('click', () => toggleMenu(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('.nav').classList.contains('open')) {
      toggleMenu(false);
      $('#nav-more').focus();
    }
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-goto]');
    if (a) {
      e.preventDefault();
      go(a.dataset.goto);
    }
  });
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
}

export { go, PAGES, initializeNavigation };
