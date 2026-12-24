import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
// Runtime packages ship via package-lock. OnTime's JS sources are bundled *inside*
// the function directory; no relative ../../js lookups after deployment.
const result = await build({entryPoints:['src/index.ts'], bundle:true, platform:'node', target:'node22', format:'esm',
  packages:'external', outfile:'lib/index.js', metafile:true, legalComments:'inline'});
const browserOnly = Object.keys(result.metafile.inputs).filter(f=>/\/js\/(store|sync|actions|app)\.js$/.test(f));
if (browserOnly.length) throw Error('Browser singleton imported by function: '+browserOnly.join(','));
const built = await readFile('lib/index.js','utf8');
if (/from\s+['"]\.\.\/\.\.\/js\//.test(built)) throw Error('Runtime would depend on files outside the function');
console.info('OnTime function bundled; no browser store, timers or UI in module graph.');
