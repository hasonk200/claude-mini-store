// 首頁頂部的動畫場景：天色跟著現在時間，小人跟著目前狀態移動。街景由首頁的按鈕展開。
import { esc } from '../ui.js';
import { cityLayer, tree, home, stop, office, person, bus, car, pavement } from './commute-art.js';

function skyOf(hour) {
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19.5) return 'dusk';
  return 'night';
}

const SKY = {
  dawn: ['#ECAC98', '#F8EBDD'],
  day: ['#9BCDE1', '#EAF1E7'],
  dusk: ['#D5949D', '#F9CC9F'],
  night: ['#172542', '#415470']
};

// 太陽 6–18 點、月亮 18–6 點，沿弧線移動。
function celestial(hour, W, H, compact) {
  const isSun = hour >= 6 && hour < 18;
  const frac = isSun ? (hour - 6) / 12 : ((hour - 18 + 24) % 24) / 12;
  const x = compact ? W * 0.8 + (frac - 0.5) * W * 0.3 : (W * 0.52) + (frac - 0.5) * (W * 0.8);
  const y = compact ? H - 200 - Math.sin(Math.PI * frac) * 70 : H - 90 - Math.sin(Math.PI * frac) * (H - 150);
  if (isSun) {
    return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><circle r="44" class="sun-glow"/><circle r="34" class="sun-ray"/><circle r="24" class="sun-core"/></g>`;
  }
  return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><circle r="40" class="moon-glow"/><g mask="url(#hero-moon)"><circle r="20" class="moon-core"/><circle r="2.6" cx="-9" cy="5" class="moon-crater"/><circle r="1.8" cx="-6" cy="-8" class="moon-crater"/></g></g>`;
}

function lamp(x, hidden) {
  return `<g class="lamp${hidden ? ' is-hidden' : ''}" transform="translate(${x} 192)"><path d="M-46 0 L-14 -60 H14 L46 0 Z" class="lamp-cone"/><rect x="-2" y="-66" width="4" height="66" class="lamp-pole"/><rect x="-10" y="-70" width="20" height="7" rx="3.5" class="lamp-head"/><circle cy="-62" r="3.5" class="lamp-bulb"/></g>`;
}

function streetLayer(W, from = 0, skip = null) {
  const parts = [];
  let i = 0;
  for (let x = from; x < W + 40; x += 150) {
    const hidden = skip ? x > skip[0] && x < skip[1] : false;
    parts.push(i % 2 ? lamp(x, hidden) : tree(x, i, hidden));
    i++;
  }
  return parts.join('');
}

// 走路：從 from 走到 to，循環播放。
function walker(from, to, { dur = 9 } = {}) {
  const facing = to >= from ? 1 : -1;
  return `<g class="walker" style="--from:${from}px;--to:${to}px;animation-duration:${dur}s"><g transform="translate(0 196)">${person({ facing, mood: 'is-walking' })}</g></g>`;
}

function standing(x, mood, facing = 1) {
  return `<g transform="translate(${x} 196)">${person({ facing, mood })}</g>`;
}

const STARS = [[60, 30], [140, 70], [210, 22], [300, 52], [380, 16], [460, 78], [540, 36], [620, 62], [700, 20], [780, 48], [860, 26], [940, 66], [1020, 30], [1100, 58], [1170, 18], [250, 96], [500, 104], [820, 98]];

// 收起模式：只留一條細的天色橫條和文字，不畫場景。
function heroStrip({ now, headline, line, eyebrow }) {
  const d = new Date(now);
  const sky = skyOf(d.getHours() + d.getMinutes() / 60);
  return `<section class="hero hero-strip" data-sky="${sky}" aria-label="今天的狀態">
    <div class="hero-text"><span class="hero-eyebrow">${esc(eyebrow)}</span><strong class="hero-headline">${esc(headline)}</strong>${line ? `<span class="hero-line">${esc(line)}</span>` : ''}</div>
    <button type="button" class="hero-toggle" data-action="hero-toggle" aria-expanded="false" aria-label="展開街景">街景</button>
  </section>`;
}

export function heroHTML({ state, now, headline, line, eyebrow, compact = false, collapsed = false }) {
  if (collapsed) return heroStrip({ now, headline, line, eyebrow });
  const W = compact ? 640 : 1200;
  const H = compact ? 300 : 300;
  const dy = H - 240;
  const hx = compact ? -100 : 0;
  const wx = compact ? W - 1200 + 50 : 0;
  const stopX = compact ? 262 : 470;
  const d = new Date(now);
  const hour = d.getHours() + d.getMinutes() / 60;
  const sky = skyOf(hour);
  const night = sky === 'night';
  const riding = state === 'ride' || state === 'ride2';
  const working = state === 'work' || state === 'break';
  const atWork = working || state === 'arrive';
  const homeX = 195 + hx;
  const workDoor = 1042 + wx;

  let actor = '';
  if (state === 'out') actor = walker(homeX + 40, stopX - 18, { dur: compact ? 7 : 9 });
  else if (state === 'arrive') actor = walker(stopX + 30, workDoor - 70, { dur: compact ? 8 : 11 });
  else if (state === 'off') actor = walker(workDoor - 60, stopX + 24, { dur: compact ? 8 : 11 });
  else if (state === 'work') actor = standing(workDoor - 62, 'is-working');
  else if (state === 'break') actor = `${standing(workDoor - 62, 'is-break')}<g class="steam" transform="translate(${workDoor - 46} ${196 - 40})"><path d="M-3 0 q3 -6 0 -12 M3 0 q3 -6 0 -12" class="steam-line"/></g>`;
  else if (state === 'free' && !night) actor = standing(homeX + 70, 'is-idle');

  const boxes = state === 'work' ? `<g class="belt-boxes">${[0, 1, 2].map((i) => `<rect x="${1012 + wx}" y="171" width="14" height="12" rx="2" class="box" style="animation-delay:${(-i * 1.4).toFixed(1)}s"/>`).join('')}</g>` : '';
  const zz = state === 'sleep' ? `<g class="zz" transform="translate(${hx} 0)"><text x="196" y="96">Z</text><text x="214" y="78" class="zz-2">z</text><text x="230" y="62" class="zz-3">z</text></g>` : '';
  const homeLit = night && state !== 'sleep';
  const silhouette = night && state === 'free' ? `<circle cx="160" cy="148" r="5" class="win-person"/><rect x="154" y="153" width="12" height="12" rx="4" class="win-person"/>` : '';
  const cat = night || sky === 'dusk' ? `<g class="cat" transform="translate(${145 + hx} 94)"><path d="M0 0 q-2 -10 4 -12 l2 -5 2 5 h4 l2 -5 2 5 q6 2 4 12 z" class="cat-body"/><path d="M18 -2 q10 -2 8 -14" class="cat-tail"/></g>` : '';
  const birds = !night ? `<g class="birds">${[0, 1, 2].map((i) => `<g class="bird-path" style="--by:${30 + (i % 2) * 14}px;animation-delay:${(-i * 0.9).toFixed(1)}s"><path d="M0 0 q5 -5 10 0 q5 -5 10 0" class="bird" style="animation-delay:${(i * 0.13).toFixed(2)}s"/></g>`).join('')}</g>` : '';

  const skip = [930 + wx - 40, 1130 + wx];
  const travelling = riding ? `
      <g class="pan pan-far${state === 'ride2' ? ' is-back' : ''}" style="--w:${W}px"><g>${cityLayer(W)}</g><g transform="translate(${W} 0)">${cityLayer(W)}</g></g>
      <g class="pan pan-near${state === 'ride2' ? ' is-back' : ''}" style="--w:${W}px"><g>${streetLayer(W, 40)}</g><g transform="translate(${W} 0)">${streetLayer(W, 40)}</g></g>` : `
      <g class="city">${cityLayer(W)}</g>
      <g class="street">${streetLayer(W, compact ? 340 : 590, skip)}</g>`;

  const buildings = riding ? '' :
    home(hx, { lit: homeLit, sleep: state === 'sleep', silhouette, cat, zz }) +
    stop(stopX) + office(wx, { working, atWork, night, state }) + boxes;

  const traffic = riding
    ? car('car-oncoming', '#BD746A', 208, state === 'ride2' ? 1 : -1)
    : `${car('car-a', '#D9894D', 228, 1)}${car('car-b', '#50998E', 208, -1)}`;

  return `<section class="hero${compact ? ' is-compact' : ''}" data-sky="${sky}" data-state="${esc(state)}" style="--ar:${W}/${H};--sw:${W}px" aria-label="現在的場景">
    <svg class="hero-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="${esc(headline)}">
      <defs><linearGradient id="hero-sky-${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY[sky][0]}"/><stop offset="1" stop-color="${SKY[sky][1]}"/></linearGradient>
        <mask id="hero-moon" maskUnits="userSpaceOnUse" x="-30" y="-30" width="60" height="60"><circle r="21" fill="#fff"/><circle r="18" cx="10" cy="-7" fill="#000"/></mask></defs>
      <rect width="${W}" height="${H}" fill="url(#hero-sky-${sky})"/>
      ${night ? `<g class="stars">${STARS.filter(([x]) => x < W).map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 === 0 ? 1.9 : 1.2}" style="animation-delay:${(i * 0.41).toFixed(2)}s"/>`).join('')}</g>` : ''}
      ${celestial(hour, W, H, compact)}
      ${birds}
      <g class="cloud cloud-a"><path d="M0 62q0-10 17-11 8-16 24-13 9-17 30-13 17 3 22 17 18-1 23 11 19 0 23 10z"/></g>
      <g class="cloud cloud-b"><path d="M0 94q4-9 17-9 6-12 21-9 9-10 20-5 9 3 12 12 15-1 19 6 9 0 12 5z"/></g>
      <g class="cloud cloud-c"><path d="M0 31q5-6 15-6 5-8 15-6 10-8 19 0 10 0 14 6 9 1 13 6z"/></g>
      <g transform="translate(0 ${dy})">
      ${travelling}
      ${buildings}
      <rect y="196" width="${W}" height="44" class="road"/>
      ${pavement(W)}
      <line x1="0" y1="219" x2="${W}" y2="219" class="lane${riding ? (state === 'ride2' ? ' is-moving-back' : ' is-moving') : ''}"/>
      ${traffic}
      ${riding ? bus(state === 'ride2' ? -1 : 1, compact ? 320 : 600) : ''}
      ${actor}
      </g>
    </svg>
    <button type="button" class="hero-toggle" data-action="hero-toggle" aria-expanded="true" aria-label="收起街景">收起</button>
    <div class="hero-text">
      <span class="hero-eyebrow">${esc(eyebrow)}</span>
      <strong class="hero-headline">${esc(headline)}</strong>
      ${line ? `<span class="hero-line">${esc(line)}</span>` : ''}
    </div>
  </section>`;
}
