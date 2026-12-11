// Bundle budget: brotli size of the code a first visit downloads, per route. Run after `bun run build`.
// Guards the leaks that shipped before (all games' messages in both locales on the room route, ~96 KB brotli, and
// whole game boards in the shell). First load = entry + root layout (from 200.html) + the route node, following only
// static imports; dynamic `import()` (lazy per-game code) is not counted.
// Raise a limit on purpose, in the same commit that adds the weight.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync } from 'node:zlib';

const web = path.resolve(import.meta.dirname, '../apps/web');
const build = path.join(web, 'build');
const manifest = path.join(web, '.svelte-kit/output/server/manifest.js');
if (!existsSync(path.join(build, '200.html')) || !existsSync(manifest)) {
  console.error(
    'budget: run `bun run build` first (missing apps/web/build or the server manifest)',
  );
  process.exit(1);
}

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
const routes = [
  { id: '/', limit: 72 * 1024 },
  { id: '/room/[id]', limit: 68 * 1024 },
];

const html = readFileSync(path.join(build, '200.html'), 'utf8');
const preloads = [
  ...html.matchAll(/(?:href|src)="(\/_app\/immutable\/[^"]+\.js)"/g),
].map((m) => m[1]);
const server = readFileSync(manifest, 'utf8');

/** Brotli size of one built file, from the precompressed sibling when the build wrote one. */
const size = (file) => {
  const br = file + '.br';
  return existsSync(br)
    ? readFileSync(br).length
    : brotliCompressSync(readFileSync(file)).length;
};

/** Every file reachable from `file` through static imports (`from"./x.js"` and bare `import"./x.js"`). */
function closure(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(
    /(?:\bfrom\s*|(?<![.\w])import\s*)["'](\.[^"']+\.js)["']/g,
  ))
    closure(path.resolve(path.dirname(file), m[1]), seen);
  return seen;
}

function leafNode(id) {
  const at = server.indexOf(`id: ${JSON.stringify(id)},`);
  const leaf =
    at < 0 ? null : server.slice(at, at + 400).match(/leaf:\s*(\d+)/)?.[1];
  if (!leaf) throw new Error(`route ${id} is missing from the server manifest`);
  return leaf;
}

// Built nodes are named `nodes/<index>.<hash>.js`; the root layout is already preloaded by 200.html.
const nodesDir = path.join(build, '_app/immutable/nodes');
const nodeFile = (index) => {
  const name = readdirSync(nodesDir).find(
    (f) => f.startsWith(index + '.') && f.endsWith('.js'),
  );
  if (!name) throw new Error(`node ${index} is missing from the build`);
  return path.join(nodesDir, name);
};

let failed = false;
for (const route of routes) {
  const files = new Set();
  for (const p of preloads) closure(path.join(build, p), files);
  closure(nodeFile(leafNode(route.id)), files);
  const total = [...files].reduce((sum, f) => sum + size(f), 0);
  const ok = total <= route.limit;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${route.id.padEnd(12)} ${kb(total).padStart(9)} / ${kb(route.limit)} brotli (${files.size} files)`,
  );
  if (!ok) {
    failed = true;
    const top = [...files]
      .map((f) => [size(f), path.relative(build, f)])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 5);
    for (const [s, f] of top) console.log(`       ${kb(s).padStart(9)}  ${f}`);
  }
}
process.exit(failed ? 1 : 0);
