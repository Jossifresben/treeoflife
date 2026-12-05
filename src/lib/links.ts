import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? htmlFiles(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);
}

const isFile = (p: string) => existsSync(p) && statSync(p).isFile();

/** Internal href/src values (starting with a single "/") in the built pages of `dir` that resolve to no file, as "<page> -> <href>". */
export function brokenLinks(dir: string): string[] {
  const broken: string[] = [];
  for (const file of htmlFiles(dir)) {
    const page = relative(dir, file);
    for (const m of readFileSync(file, 'utf8').matchAll(/\b(?:href|src)=["']([^"']*)["']/g)) {
      const href = m[1];
      if (!href.startsWith('/') || href.startsWith('//')) continue;
      const path = decodeURI(href.split(/[?#]/)[0]).replace(/\/+$/, '');
      const ok = [join(dir, path, 'index.html'), join(dir, `${path}.html`), join(dir, path)].some(isFile);
      if (!ok) broken.push(`${page} -> ${href}`);
    }
  }
  return broken;
}
