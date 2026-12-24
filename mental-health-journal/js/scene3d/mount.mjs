// The one place the rest of the app talks to: "show this scene in this container".
// Everything 3D is progressive enhancement. Callers always build their normal DOM; when 3D
// is available the canvas slides in behind it, and when it is not (no WebGL2, switched off,
// quiet mode, a lost context) nothing here runs and the 2D artwork stays exactly as before.
import { state } from '../state.mjs';
import { SCENE3D_KEY } from '../shared/storage-keys.mjs';
import { prefersReducedMotion } from '../shared/preferences.mjs';
import { toast } from '../shared/controls.mjs';
import { resolve3D, readEnvironment, normalizeSetting } from './support.mjs';
import {
  loadThree,
  loadedThree,
  getRenderer,
  onContextLost,
  contextLost,
  rendererInfo,
} from './renderer.mjs';
import { texturesSettled } from './textures.mjs';
import { createLoop } from './loop.mjs';
import { syncOverlay, resetOverlay, projectPoint } from './overlay.mjs';
import { spotPosition, orbitPosition } from './layout.mjs';
import { forwardClicks } from './picking.mjs';
import { palette } from './palette.mjs';

const SCENES = {
  home: () => import('./scenes/home.mjs'),
  park: () => import('./scenes/park.mjs'),
  cafe: () => import('./scenes/cafe.mjs'),
  lake: () => import('./scenes/lake.mjs'),
  street: () => import('./scenes/street.mjs'),
  island: () => import('./scenes/island.mjs'),
  haven: () => import('./scenes/haven.mjs'),
};
// The places a pet can go out to that have a 3D scene.
const OUTING_SCENES = ['park', 'cafe', 'lake', 'street'];
const loadedScenes = {};
const radians = (degrees) => (degrees * Math.PI) / 180;

let current = null,
  pendingToken = 0,
  loadFailed = false,
  fallback = () => {};

// The choice lives only on this device: it is never written to state or synced.
function local3DSetting() {
  try {
    return normalizeSetting(localStorage.getItem(SCENE3D_KEY));
  } catch (err) {
    return 'auto';
  }
}

function setLocal3DSetting(value) {
  try {
    localStorage.setItem(SCENE3D_KEY, normalizeSetting(value));
    return true;
  } catch (err) {
    return false;
  }
}

function use3D() {
  return resolve3D({
    ...readEnvironment(),
    setting: local3DSetting(),
    quiet: !!state.settings.quiet,
    failed: loadFailed || contextLost(),
  });
}

function draw() {
  if (!current || document.hidden || current.loop.suspended) return;
  const { THREE } = loadedThree();
  if (current.scene.render) current.scene.render(getRenderer());
  else getRenderer().render(current.scene.scene, current.scene.camera);
  syncOverlay(THREE, current.scene.camera, current.container, current.scene.anchors());
  afterOverlay(current.container);
}

// Called after the controls have been moved over their 3D objects, so anything that hangs
// off them (speech bubbles) can follow.
let afterOverlay = () => {};
const onOverlaySync = (handler) => (afterOverlay = handler);

function resize() {
  if (!current) return;
  const width = current.container.clientWidth,
    height = current.container.clientHeight;
  if (!width || !height) return;
  const { scene, controls } = current;
  getRenderer().setSize(width, height, false);
  const view = scene.frame(width, height);
  // Keep the angle the user has turned to; only the distance and focus follow the size.
  const offset = scene.camera.position.clone().sub(controls.target).setLength(view.distance);
  controls.target.set(...view.target);
  scene.camera.position.copy(controls.target).add(offset);
  controls.minDistance = controls.maxDistance = view.distance;
  controls.update();
  draw();
}

function setOrbitLimits(controls, setup) {
  controls.minAzimuthAngle = radians(setup.azimuth - setup.azimuthRange);
  controls.maxAzimuthAngle = radians(setup.azimuth + setup.azimuthRange);
  controls.minPolarAngle = radians(setup.polarMin);
  controls.maxPolarAngle = radians(setup.polarMax);
}

// Change the framing in place, keeping the mounted canvas and its scenery.
function setSceneView(kind, view) {
  const scene = scene3D(kind);
  if (!scene?.setView) return;
  scene.setView(view);
  resetCamera(scene);
}

function resetCamera(scene) {
  const setup = scene.cameraSetup;
  current.controls.target.set(...setup.target);
  scene.camera.position.set(...orbitPosition(setup));
  setOrbitLimits(current.controls, setup);
  resize();
}

function attach(container) {
  const canvas = getRenderer().domElement;
  const moved = current.container !== container || canvas.parentElement !== container;
  if (current.container !== container) current.container.classList.remove('is-3d');
  current.container = container;
  container.classList.add('is-3d');
  for (const flat of container.querySelectorAll(':scope > svg.scene')) flat.remove();
  if (!moved) return;
  container.prepend(canvas);
  current.observer.disconnect();
  current.observer.observe(container);
  current.visibility?.disconnect();
  current.visibility?.observe(container);
  resize();
}

function create(kind, container, reducedMotion, makeSnapshot) {
  const { THREE, OrbitControls } = loadedThree();
  const canvas = getRenderer().domElement;
  let loop = null;
  const scene = loadedScenes[kind].createScene({
    THREE,
    renderer: getRenderer(),
    palette,
    reducedMotion,
    requestRender: () => loop && loop.requestRender(),
  });
  // Some browsers deliver a media-query change after their next animation frame.
  // Check again before ticking, so no scene advances after the preference changes.
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function syncMotion() {
    if (current?.scene !== scene || motion.matches === current.reducedMotion) return false;
    if (scene.setReducedMotion) {
      // A preference change must not rebuild a whole island or reset a walking-tour view.
      current.reducedMotion = motion.matches;
      current.controls.enabled = !motion.matches;
      scene.setReducedMotion(motion.matches);
      loop.setReducedMotion(motion.matches);
      return true;
    }
    const view = scene.setView && scene.describe().view;
    mount3D(kind, current.container, current.makeSnapshot);
    if (view) setSceneView(kind, view);
    return true;
  }
  motion?.addEventListener('change', syncMotion);
  loop = createLoop({
    render: draw,
    tick: (dt) => {
      if (!syncMotion()) scene.tick(dt);
    },
    busy: () => scene.busy(),
    ambient: () => scene.ambient(),
    reducedMotion,
  });
  // A gentle look-around: a little left and right, a little up and down, no zoom or pan.
  const setup = scene.cameraSetup;
  const controls = new OrbitControls(scene.camera, canvas);
  controls.target.set(...setup.target);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.rotateSpeed = 0.45;
  setOrbitLimits(controls, setup);
  controls.enabled = !reducedMotion;
  controls.addEventListener('change', () => loop.requestRender());
  // Vertical swipes still scroll the page on touch screens.
  canvas.style.touchAction = 'pan-y';
  current = {
    kind,
    container,
    scene,
    loop,
    controls,
    reducedMotion,
    makeSnapshot,
    syncMotion,
    observer: new ResizeObserver(resize),
    visibility:
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            const hit = entries.at(-1);
            if (hit && current?.scene === scene && hit.target === current.container)
              loop.setInView(hit.isIntersecting);
          }),
    stopMotion: () => motion?.removeEventListener('change', syncMotion),
    stopClicks: forwardClicks(
      canvas,
      () => current && current.scene,
      () => current && current.container,
    ),
  };
  container.classList.add('is-3d');
  for (const flat of container.querySelectorAll(':scope > svg.scene')) flat.remove();
  container.prepend(canvas);
  current.observer.observe(container);
  current.visibility?.observe(container);
  resize();
  loop.start();
}

// Shows `kind` in `container`. Returns true when the 3D scene is live right now; false
// means the caller's 2D markup is what the user sees (possibly only until three.js loads).
function mount3D(kind, container, makeSnapshot) {
  if (!container || !SCENES[kind] || !use3D()) {
    unmount3D();
    return false;
  }
  const reducedMotion = prefersReducedMotion();
  if (
    current?.kind === kind &&
    current.reducedMotion !== reducedMotion &&
    current.scene.setReducedMotion
  )
    current.syncMotion();
  if (current && (current.kind !== kind || current.reducedMotion !== reducedMotion)) unmount3D();
  if (!current) {
    if (!loadedThree() || !loadedScenes[kind]) {
      const token = ++pendingToken;
      Promise.all([loadThree(), SCENES[kind]()])
        .then(([, module]) => {
          loadedScenes[kind] = module;
          if (token === pendingToken && container.isConnected)
            mount3D(kind, container, makeSnapshot);
        })
        .catch(() => {
          // three.js or the scene could not be fetched: stay in 2D for this visit.
          if (token !== pendingToken || !container.isConnected) return;
          loadFailed = true;
          unmount3D();
          fallback();
        });
      return false;
    }
    create(kind, container, reducedMotion, makeSnapshot);
  } else attach(container);
  current.makeSnapshot = makeSnapshot;
  const scene = current.scene;
  const framing = scene.cameraSetup;
  scene.update(makeSnapshot());
  if (scene.cameraSetup !== framing) resetCamera(scene);
  else draw();
  current.loop.requestRender();
  return true;
}

// True when `mount3D(kind, …)` would be live immediately, so callers can skip building
// the 2D artwork they are about to cover.
const ready3D = (kind) => !!(loadedThree() && loadedScenes[kind]) && use3D();

// The live scene of this kind, or null when the 2D version is showing.
const scene3D = (kind) => (current && current.kind === kind ? current.scene : null);

function unmount3D(kind) {
  pendingToken++;
  // Leaving 3D altogether (not just one scene) also puts the photo studio away.
  if (!kind && !use3D()) closeStudio();
  if (!current || (kind && current.kind !== kind)) return;
  const { scene, loop, controls, observer, visibility, stopClicks, stopMotion, container } =
    current;
  current = null;
  loop.stop();
  controls.dispose();
  observer.disconnect();
  visibility?.disconnect();
  stopClicks();
  stopMotion();
  resetOverlay(container, scene.anchors());
  scene.dispose();
  getRenderer().domElement.remove();
  container.classList.remove('is-3d');
  for (const fx of container.querySelectorAll('.fx')) fx.style.transform = '';
}

/* ---- still pictures, for the photo album ---- */

// The scene a photo is being taken of. It is kept while photos are taken one after another
// (an album full of them) and let go a moment after the last one.
let studio = null,
  studioLine = Promise.resolve(),
  studioClose = 0;

function closeStudio() {
  clearTimeout(studioClose);
  if (!studio) return;
  studio.scene.dispose();
  studio = null;
}

async function takePicture(kind, snapshot, width, height, zoom) {
  if (!SCENES[kind] || !use3D()) return null;
  await loadThree();
  loadedScenes[kind] ||= await SCENES[kind]();
  if (!use3D()) return null;
  const { THREE } = loadedThree(),
    renderer = getRenderer();
  clearTimeout(studioClose);
  if (!studio || studio.kind !== kind) {
    closeStudio();
    studio = {
      kind,
      // Photos are stills: everyone is already in place and nothing is mid-animation.
      scene: loadedScenes[kind].createScene({
        THREE,
        renderer,
        palette,
        reducedMotion: true,
        requestRender: () => {},
      }),
    };
  }
  const { scene } = studio;
  scene.update(snapshot);
  await texturesSettled();
  if (!studio || studio.scene !== scene || !use3D()) return null;
  // From here to the end nothing waits, so the page never shows the borrowed canvas.
  const ratio = renderer.getPixelRatio(),
    size = renderer.getSize(new THREE.Vector2());
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  const view = scene.frame(width, height),
    target = new THREE.Vector3(...view.target),
    offset = scene.camera.position
      .clone()
      .sub(new THREE.Vector3(...scene.cameraSetup.target))
      .setLength(view.distance * zoom);
  scene.camera.position.copy(target).add(offset);
  scene.camera.lookAt(target);
  renderer.render(scene.scene, scene.camera);
  const picture = renderer.domElement.toDataURL('image/jpeg', 0.9);
  // Put the camera back for the next photo, and the canvas back for the live scene.
  scene.camera.position.sub(target).add(new THREE.Vector3(...scene.cameraSetup.target));
  renderer.setPixelRatio(ratio);
  renderer.setSize(size.x, size.y, false);
  if (current) resize();
  return picture;
}

// A photo of `kind` showing `snapshot`, as an image address – or null when 3D is not in
// use (the caller then draws the 2D version). `zoom` below 1 steps the camera closer than
// the live view. Photos are taken one at a time.
function picture3D(kind, snapshot, width = 800, height = 500, zoom = 1) {
  const taken = studioLine.then(() =>
    takePicture(kind, snapshot, width, height, zoom).catch(() => null),
  );
  studioLine = taken.then(() => {
    clearTimeout(studioClose);
    studioClose = setTimeout(closeStudio, 400);
  });
  return taken;
}

// Called with a function that redraws the current page in 2D.
function initializeScene3D({ onFallback }) {
  fallback = onFallback;
  onContextLost(() => {
    unmount3D();
    toast('3D 暫時載入唔到，已轉返平面版。');
    fallback();
  });
  // Read-only diagnostics for the docs and the browser tests.
  window.JournalScene3D = {
    info() {
      const info = rendererInfo();
      return (
        info && {
          ...info,
          inView: current ? !current.loop.suspended : false,
          reducedMotion: current?.reducedMotion,
        }
      );
    },
    live: () => (current ? current.kind : null),
    use3D,
    describe: () => (current ? current.scene.describe() : null),
    // Where a point of the scene (or a home pet spot) currently is, in viewport pixels.
    pointOnPage(point) {
      if (!current) return null;
      const { container, scene } = current;
      const box = container.getBoundingClientRect();
      const p = projectPoint(loadedThree().THREE, scene.camera, point, box.width, box.height);
      return { x: box.left + p.x, y: box.top + p.y };
    },
    spotOnPage(spotId) {
      return this.pointOnPage(spotPosition(spotId));
    },
  };
}

export {
  mount3D,
  unmount3D,
  ready3D,
  scene3D,
  setSceneView,
  use3D,
  local3DSetting,
  setLocal3DSetting,
  initializeScene3D,
  picture3D,
  onOverlaySync,
  OUTING_SCENES,
};
