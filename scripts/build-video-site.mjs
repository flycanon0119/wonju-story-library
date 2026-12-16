import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const types = new Map([
  ['html', 'text/html; charset=utf-8'], ['css', 'text/css; charset=utf-8'],
  ['js', 'application/javascript; charset=utf-8'], ['svg', 'image/svg+xml'],
  ['webp', 'image/webp'], ['json', 'application/json']
]);

const entries = [];
for (const entry of await readdir('dist', { withFileTypes: true })) {
  if (!entry.isFile() || entry.name.endsWith('.example.js')) continue;
  const type = types.get(entry.name.split('.').at(-1));
  if (!type) continue;
  if (entry.name.endsWith('.webp')) {
    const data = (await readFile(join('dist',entry.name))).toString('base64');
    entries.push(JSON.stringify('/'+entry.name)+': { type: "image/webp", body: () => Uint8Array.from(atob('+JSON.stringify(data)+'), byte => byte.charCodeAt(0)) }');
    continue;
  }
  const contents = await readFile(join('dist', entry.name), 'utf8');
  entries.push(JSON.stringify('/' + entry.name) + ': { type: ' + JSON.stringify(type) + ', body: ' + JSON.stringify(contents) + ' }');
}
for (const name of (await readdir('dist/assets/portraits')).filter(name => name.endsWith('.webp'))) {
  const base64 = (await readFile(join('dist/assets/portraits', name))).toString('base64');
  // Preserve existing image URLs while serving a smaller WebP representation.
  const pathname = '/assets/portraits/' + name.replace(/\.webp$/, '.png');
  entries.push(JSON.stringify(pathname) + ': { type: "image/webp", body: () => Uint8Array.from(atob(' + JSON.stringify(base64) + '), byte => byte.charCodeAt(0)) }');
}
for (const name of await readdir('dist/assets/fonts')) {
  if (!name.endsWith('.woff2') && !name.endsWith('.txt')) continue;
  const pathname = '/assets/fonts/' + name;
  const buffer = await readFile(join('dist', pathname));
  const asset = name.endsWith('.woff2')
    ? '{ type:"font/woff2", body:() => Uint8Array.from(atob(' + JSON.stringify(buffer.toString('base64')) + '), byte => byte.charCodeAt(0)) }'
    : JSON.stringify({ type:'text/plain; charset=utf-8', body:buffer.toString('utf8') });
  entries.push(JSON.stringify(pathname) + ':' + asset);
}
const config = await readFile('dist/firebase-config.js', 'utf8');
const project = config.match(/projectId\s*:\s*['"]([a-z0-9-]+)['"]/)?.[1];
if (!project) throw Error('A Firebase web configuration is required for the Sites build.');

const video = (await readFile('worker/video.mjs', 'utf8')).replace(/^export /gm, '');
const site = (await readFile('worker/site.mjs', 'utf8')).replace(/^import .*\r?\n/gm, '').replace(/^export /gm, '');
await mkdir('dist/server', { recursive: true });
await writeFile('dist/server/index.js', [
  video, (await readFile('worker/report-mail.mjs','utf8')).replace(/^export /gm,''), site,
  'const assets = new Map(Object.entries({' + entries.join(',\n') + '}));',
  'export default createWorker(assets, ' + JSON.stringify({ FIREBASE_PROJECT_ID: project }) + ');'
].join('\n'));
