// Who's who (spec 2026-12-06 whos-who §9): the first mention of each person in a page's rendered Markdown links to their
// entry. A pure transform on HTML: only text inside `.md` containers is touched, never headings, links, block quotes,
// captions, code or inline quotes, and never text between quotation marks.
import type { Element, ElementContent, Root, RootContent } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import type { Person } from './people';

export type Matcher = { id: string; strings: string[] };

/** One matcher per person, with the strings that name them in `lang`. A string two people share is an error. */
export function matchersFor(lang: keyof Person['names'], people: Person[]): Matcher[] {
  const owner = new Map<string, string>();
  for (const p of people) {
    for (const s of p.names[lang].match) {
      const o = owner.get(s);
      if (o !== undefined && o !== p.id) throw new Error(`«${s}» names two people: ${o} and ${p.id}`);
      owner.set(s, p.id);
    }
  }
  return people.map((p) => ({ id: p.id, strings: [...p.names[lang].match] }));
}

// Text inside these is never linked: headings, links, quotes and code.
const SKIP = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'blockquote', 'figcaption', 'code', 'pre', 'q', 'script', 'style']);
// Quote state starts afresh in each of these; inline elements (em, strong, span…) share their block's.
const BLOCKS = new Set(['p', 'li', 'dd', 'dt', 'td', 'th', 'caption', 'div', 'section', 'article', 'aside', 'header', 'footer',
  'nav', 'main', 'figure', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol', 'dl', 'details', 'summary']);

type Quotes = { guillemets: number; curly: number; straight: boolean };
const fresh = (): Quotes => ({ guillemets: 0, curly: 0, straight: false });
const quoted = (q: Quotes) => q.guillemets > 0 || q.curly > 0 || q.straight;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasClass = (e: Element, c: string) => {
  const cls = e.properties?.className;
  return Array.isArray(cls) && cls.includes(c);
};

/**
 * Links the first mention of each person in `html` to `hrefFor(id)`, as `<a class="person" href>`; later mentions, and
 * people already in `seen` (shared across calls, so a page's parts count as one), stay text. A person `hrefFor` gives no
 * target for is left as text and not marked seen. Returns the input string itself when nothing links.
 */
export function linkPeople(
  html: string,
  matchers: Matcher[],
  hrefFor: (id: string) => string | null,
  seen: Set<string> = new Set(),
): { html: string; linked: string[] } {
  const owner = new Map(matchers.flatMap((m) => m.strings.map((s) => [s, m.id] as const)));
  if (owner.size === 0) return { html, linked: [] };
  const alternatives = [...owner.keys()].sort((a, b) => b.length - a.length).map(escape).join('|');
  const names = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, 'gu');
  const linked: string[] = [];

  // The nodes a stretch of unquoted text becomes: text, with each first mention of a person wrapped in a link.
  const linkIn = (text: string): ElementContent[] => {
    const out: ElementContent[] = [];
    let from = 0;
    for (const m of text.matchAll(names)) {
      const id = owner.get(m[0])!;
      if (seen.has(id)) continue;
      const href = hrefFor(id);
      if (href === null) continue;
      seen.add(id);
      linked.push(id);
      if (m.index > from) out.push({ type: 'text', value: text.slice(from, m.index) });
      out.push({ type: 'element', tagName: 'a', properties: { className: ['person'], href }, children: [{ type: 'text', value: m[0] }] });
      from = m.index + m[0].length;
    }
    if (from < text.length) out.push({ type: 'text', value: text.slice(from) });
    return out;
  };

  // Splits a text node at its quotation marks, updating the block's quote state, and links the unquoted stretches.
  // Returns null when nothing in it linked, so the node stays as it was.
  const visitText = (value: string, q: Quotes): ElementContent[] | null => {
    const out: ElementContent[] = [];
    let changed = false;
    let start = 0;
    const flush = (end: number) => {
      if (end <= start) return;
      const part = value.slice(start, end);
      if (quoted(q)) { out.push({ type: 'text', value: part }); return; }
      const nodes = linkIn(part);
      if (nodes.some((n) => n.type === 'element')) changed = true;
      out.push(...nodes);
    };
    for (let i = 0; i < value.length; i++) {
      const c = value[i];
      if (c !== '«' && c !== '»' && c !== '“' && c !== '”' && c !== '"') continue;
      flush(i);
      start = i;
      if (c === '«') q.guillemets++;
      else if (c === '»') q.guillemets = Math.max(0, q.guillemets - 1);
      else if (c === '“') q.curly++;
      else if (c === '”') q.curly = Math.max(0, q.curly - 1);
      else q.straight = !q.straight;
    }
    flush(value.length);
    return changed ? out : null;
  };

  const walk = (node: Root | Element, inMd: boolean, q: Quotes) => {
    const children = node.children as Array<RootContent | ElementContent>;
    for (let i = 0; i < children.length; i++) {
      const c = children[i];
      if (c.type === 'element') {
        if (SKIP.has(c.tagName)) continue;
        walk(c, inMd || hasClass(c, 'md'), BLOCKS.has(c.tagName) ? fresh() : q);
      } else if (c.type === 'text' && inMd) {
        const nodes = visitText(c.value, q);
        if (nodes) {
          children.splice(i, 1, ...nodes);
          i += nodes.length - 1;
        }
      }
    }
  };

  const tree = fromHtml(html, { fragment: true });
  walk(tree, false, fresh());
  // Named references (&quot;, &amp;) keep attribute values as the rest of the site writes them.
  return linked.length ? { html: toHtml(tree, { characterReferences: { useNamedReferences: true } }), linked } : { html, linked };
}
