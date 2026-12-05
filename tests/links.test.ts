import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { brokenLinks } from '../src/lib/links';

const dir = mkdtempSync(join(tmpdir(), 'tol-links-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
function put(p: string, body = '') {
  mkdirSync(dirname(join(dir, p)), { recursive: true });
  writeFileSync(join(dir, p), body);
}

put('index.html', '<a href="/en/">en</a><a href="/es/x">gone</a><img src="/img/a.svg"><a href="https://x.org/">ext</a>');
put('en/index.html', '<a href="/en/page/#top">page</a><a href="/en/loose?q=1">loose</a><a href="/fonts/f.woff2">f</a><a href="#here">h</a><a href="//cdn.x/y">cdn</a>');
put('en/page/index.html', '<a href="/en/">home</a>');
put('en/loose.html', '');
put('fonts/f.woff2', '');

describe('brokenLinks', () => {
  test('reports only internal hrefs and srcs that resolve to nothing, as "page -> href"', () => {
    expect(brokenLinks(dir).sort()).toEqual(['index.html -> /es/x', 'index.html -> /img/a.svg']);
  });
  test('a dir/index.html, a dir/<path>.html and a plain file all resolve, with fragment and query ignored', () => {
    expect(brokenLinks(dir).some((b) => b.startsWith('en/'))).toBe(false);
  });
});
