// The inline theme script of a built page, run in a sandbox, and the root page's copy of it.
import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import { memStorage, readOnlyStorage, throwingStorage } from '../helpers/storage';
import { html, themeScripts } from './helpers';

describe('the theme script', () => {
  const src = () => themeScripts(html('es/arbol/jesed/index.html'))[0];
  type Handler = (e?: unknown) => void;
  // A fake page: the root element, a button, storage, matchMedia; returns what the script did.
  function run(opts: { stored?: string | null; storage?: 'ok' | 'throws' | 'readonly'; dark?: boolean; ready?: boolean; last?: string }) {
    const attrs = new Map<string, string>();
    const doc: Record<string, Handler[]> = {};
    const btn = { hidden: true, attrs: new Map<string, string>(), setAttribute(k: string, v: string) { this.attrs.set(k, v); }, closest(sel: string) { return sel.includes('data-theme-toggle') ? this : null; } };
    const mem = memStorage(opts.stored ? { 'tol:theme': opts.stored } : {});
    const storage = opts.storage === 'throws' ? throwingStorage : opts.storage === 'readonly' ? readOnlyStorage(opts.stored ? { 'tol:theme': opts.stored } : {}) : mem;
    const order: string[] = [];
    const root = { setAttribute: (k: string, v: string) => { order.push(`${k}=${v}`); attrs.set(k, v); }, getAttribute: (k: string) => attrs.get(k) ?? null };
    const document = {
      documentElement: root,
      readyState: opts.ready ? 'complete' : 'loading',
      querySelector: (sel: string) => (sel.includes('data-theme-toggle') ? btn
        : sel === 'meta[name="tol:last"]' && opts.last !== undefined ? { getAttribute: (k: string) => (k === 'content' ? opts.last : null) } : null),
      addEventListener: (t: string, f: Handler) => { (doc[t] ??= []).push(f); },
    };
    const sandbox = {
      document,
      matchMedia: () => ({ matches: !!opts.dark, addEventListener: () => {} }),
      get localStorage() { if (opts.storage === 'throws') throw new Error('SecurityError'); return storage; },
      location: { pathname: '/en/tree/chesed/hasidism/' },
    };
    runInNewContext(src(), sandbox);
    return {
      attrs, btn, order, storage: mem, doc,
      parsed: () => (doc.DOMContentLoaded ?? []).forEach((f) => f()),
      click: () => (doc.click ?? []).forEach((f) => f({ target: btn })),
    };
  }
  test('a stored "dark" is applied before anything else runs', () => {
    const r = run({ stored: 'dark', dark: false });
    expect(r.order[0]).toBe('data-theme=dark');
  });
  test('a stored "light" wins over a dark system', () => expect(run({ stored: 'light', dark: true }).attrs.get('data-theme')).toBe('light'));
  test('nothing stored leaves the system theme alone', () => expect(run({ dark: true }).attrs.has('data-theme')).toBe(false));
  test('a stored value that is neither is ignored', () => expect(run({ stored: 'blue' }).attrs.has('data-theme')).toBe(false));
  test('storage that throws leaves no data-theme and throws nothing', () => {
    expect(() => run({ storage: 'throws' })).not.toThrow();
    expect(run({ storage: 'throws' }).attrs.has('data-theme')).toBe(false);
  });
  test('the button is revealed once the page is parsed, with aria-pressed for the theme in effect', () => {
    const r = run({ dark: true });
    r.parsed();
    expect(r.btn.hidden).toBe(false);
    expect(r.btn.attrs.get('aria-pressed')).toBe('true');
    const l = run({ dark: false });
    l.parsed();
    expect(l.btn.attrs.get('aria-pressed')).toBe('false');
  });
  test('when the page is already parsed, it reveals the button at once', () => {
    const r = run({ ready: true });
    expect(r.btn.hidden).toBe(false);
  });
  test('a click flips the theme in effect, stores it, and updates aria-pressed', () => {
    const r = run({ dark: false });
    r.parsed();
    r.click();
    expect(r.attrs.get('data-theme')).toBe('dark');
    expect(r.storage.getItem('tol:theme')).toBe('dark');
    expect(r.btn.attrs.get('aria-pressed')).toBe('true');
    r.click();
    expect(r.attrs.get('data-theme')).toBe('light');
    expect(r.storage.getItem('tol:theme')).toBe('light');
    expect(r.btn.attrs.get('aria-pressed')).toBe('false');
  });
  test('on a dark system, the first click goes to light', () => {
    const r = run({ dark: true });
    r.parsed();
    r.click();
    expect(r.attrs.get('data-theme')).toBe('light');
  });
  test('with storage blocked or full, the click still switches this page and throws nothing', () => {
    for (const storage of ['throws', 'readonly'] as const) {
      const r = run({ storage, dark: false });
      r.parsed();
      expect(() => r.click(), storage).not.toThrow();
      expect(r.attrs.get('data-theme'), storage).toBe('dark');
    }
  });
  // The last page read, for the home's «Continue where you left off» (src/lib/last-page.ts).
  test('a page that names itself in <meta name="tol:last"> is kept as the last page; one without is not', () => {
    expect(JSON.parse(run({ last: 'Chesed · Hasidism' }).storage.getItem('tol:last')!)).toEqual({ path: '/en/tree/chesed/hasidism/', label: 'Chesed · Hasidism' });
    expect(run({}).storage.getItem('tol:last')).toBeNull();
  });
  test('with storage blocked or full, keeping the last page throws nothing', () => {
    for (const storage of ['throws', 'readonly'] as const) expect(() => run({ storage, last: 'Chesed · Hasidism' }), storage).not.toThrow();
  });
  test('a click elsewhere does nothing', () => {
    const r = run({ dark: false });
    r.parsed();
    r.btn.closest = () => null;
    r.click();
    expect(r.attrs.has('data-theme')).toBe(false);
  });
});

describe('the root page', () => {
  test('applies the stored theme too, from its head, and still redirects', () => {
    const head = html('index.html').split('</head>')[0];
    expect(themeScripts(head)).toHaveLength(1);
    expect(html('index.html')).toContain('location.replace');
  });
});
