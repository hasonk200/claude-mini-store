// A short loop around the existing landmarks. Only the camera changes: entering a
// postcard, watering the garden and the journal itself remain explicit actions.
import { ISLAND_CAMERA } from './layout.mjs';

const STATIONS = {
  home: { title: '屋簷下', detail: '沿住石級，望吓暖暖屋嘅青苔屋頂。', yaw: 18, lift: 1.05 },
  library: {
    title: '觀星台',
    detail: '沿住書屋露台，望吓圓頂伸出嚟嘅黃銅望遠鏡。',
    yaw: -19,
    lift: 1.35,
  },
  lake: {
    title: '湖邊郵筒',
    detail: '碼頭邊有一個小郵筒，同一艘等風嘅木船。',
    yaw: 24,
    aim: [2.1, 1.3],
    lift: 0.55,
  },
  plaza: { title: '噴泉邊', detail: '由石仔砌成嘅小徑，行到噴泉旁邊。', yaw: -15, lift: 0.85 },
  garden: { title: '花園小徑', detail: '行近花床，留意一下今日嘅新芽。', yaw: -22, lift: 0.65 },
};

const route = Object.keys(STATIONS);

function nextStop(id, step) {
  return route[(route.indexOf(id) + step + route.length) % route.length];
}

// Look across the front of the chosen landmark, not straight down onto its pin.
// The world is offset slightly to centre the starting overview on its selected place.
function islandViewCamera(view, id, place, height, offset) {
  if (view !== 'walk' || !place || !Object.hasOwn(STATIONS, id)) return ISLAND_CAMERA;
  const stop = STATIONS[id];
  return {
    ...ISLAND_CAMERA,
    azimuth: stop.yaw,
    azimuthRange: 28,
    polar: 69,
    polarMin: 55,
    polarMax: 78,
    distance: 10,
    target: [
      place.x + offset.x + (stop.aim?.[0] || 0),
      height + stop.lift,
      place.z + offset.z + (stop.aim?.[1] || 0),
    ],
    needWidth: 7.5,
    needHeight: 5.6,
  };
}

export { STATIONS, route, nextStop, islandViewCamera };
