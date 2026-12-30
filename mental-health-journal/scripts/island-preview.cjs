// Build a portable, offline scene viewer. Only follow the island's static module
// imports. Do not load the account, storage, router or Firebase entry points.
const fs = require('node:fs');
const path = require('node:path');
const { posix } = path;
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8').replaceAll('\r\n', '\n');
const moduleURL = (source) =>
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
function between(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error('Island template marker missing: ' + start);
  return source.slice(a, b);
}
function buildPreview() {
  const imports = {};
  function add(name) {
    if (Object.hasOwn(imports, name)) return name;
    if (!name.startsWith('js/')) throw new Error('Unexpected dependency: ' + name);
    imports[name] = null;
    const code = read(name).replace(/from ['"](\.[^'"]+)['"]/g, (_, relative) => {
      const key = add(posix.join(posix.dirname(name), relative));
      return "from '" + key + "'";
    });
    imports[name] = moduleURL(code);
    return name;
  }
  for (const key of ['scenes/island', 'overlay', 'loop', 'picking'])
    add('js/scene3d/' + key + '.mjs');
  add('js/data/island.mjs');
  imports.three = moduleURL(read('vendor/three/three.module.min.js'));
  imports.orbit = moduleURL(read('vendor/three/addons/controls/OrbitControls.js'));
  const fragment = between(
    read('index.html'),
    '<div class="world-frame">',
    '<div class="world-caption">',
  );
  const panel = fragment.replace('class="world" id', 'class="world is-3d" id');
  const css = read('css/island.css');
  const styles =
    between(css, '.world-frame{', '.world-art{') +
    between(css, '.map-stop{', '.map-stop small{') +
    css.slice(css.indexOf('/* The five map stops'));
  return read('scripts/island-preview.html')
    .replace('THREE_LICENSE', () => read('vendor/three/LICENSE'))
    .replace('STYLES', () => styles)
    .replace('PANEL', () => panel)
    .replace('IMPORTS', () => JSON.stringify({ imports }));
}
if (require.main === module) fs.writeFileSync('Heartland-Island.html', buildPreview());
module.exports = { buildPreview };
