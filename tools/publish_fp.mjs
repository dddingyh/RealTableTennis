// Copies this branch as a page of its own into a folder of another checkout, so that both versions can be opened from one site:
//   node tools/publish_fp.mjs <checkout of the live branch>/first-person        (vendor/ and assets/ are shared with the site one level up)
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'fs/promises'; import { join } from 'path'; import { fileURLToPath } from 'url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = process.argv[2]; if (!OUT || !/first-person\/?$/.test(OUT)) { console.error('target must be a folder named first-person'); process.exit(1); }
await rm(OUT, { recursive: true, force: true }); await mkdir(OUT, { recursive: true }); for (const d of ['src', 'css']) await cp(join(ROOT, d), join(OUT, d), { recursive: true });
await cp(join(ROOT, 'assets/final'), join(OUT, '../assets/final'), { recursive: true }); await cp(join(ROOT, 'assets/pro'), join(OUT, '../assets/pro'), { recursive: true }); await cp(join(ROOT, 'assets/semi'), join(OUT, '../assets/semi'), { recursive: true });          // pictures only this version has
const walk = async (d) => (await Promise.all((await readdir(d, { withFileTypes: true })).map((e) => (e.isDirectory() ? walk(join(d, e.name)) : join(d, e.name))))).flat(); let n = 0;
for (const f of await walk(join(OUT, 'src'))) { const a = await readFile(f, 'utf8'), b = a.replace(/((?:\.\.\/)+)(vendor|assets)\//g, '../$1$2/'); if (a !== b) { await writeFile(f, b); n++; } }
for (const f of ['index.html', 'controller.html']) await writeFile(join(OUT, f), (await readFile(join(ROOT, f), 'utf8')).replace(/"\.\/vendor\//g, '"../vendor/').replace(/(src|href)="(vendor|assets)\//g, '$1="../$2/')); console.log(`${OUT}: ${n} files point to the shared folders`);
