// Who's who (spec 2026-12-06 whos-who §9): linkPeople links the first mention of each person in the rendered Markdown
// of a page, and nothing else: not headings, links, quotes, captions or code, and nothing outside the `.md` containers.
import { describe, expect, test } from 'vitest';
import { linkPeople, matchersFor, type Matcher } from '../src/lib/link-people';
import { PEOPLE } from '../src/lib/people';

const M: Matcher[] = [
  { id: 'luria', strings: ['Isaac Luria', 'Luria'] },
  { id: 'vital', strings: ['Jaim Vital', 'Vital'] },
  { id: 'gra', strings: ['Eliyahu de Vilna', 'Gra'] },
  { id: 'pico', strings: ['Pico'] },
  { id: 'cordovero', strings: ['Cordovero'] },
];
const href = (id: string) => `/es/quien-es-quien/#${id}`;
const link = (id: string, text: string) => `<a class="person" href="/es/quien-es-quien/#${id}">${text}</a>`;
const run = (html: string, seen?: Set<string>) => linkPeople(html, M, href, seen);

describe('linkPeople', () => {
  test('only text inside .md elements is touched', () => {
    const { html } = run('<p>Vital</p><div class="md"><p>Vital</p></div>');
    expect(html).toBe(`<p>Vital</p><div class="md"><p>${link('vital', 'Vital')}</p></div>`);
  });

  test('the first mention of each person is linked, later ones stay text', () => {
    const { html } = run('<div class="md"><p>Vital y Luria. Vital otra vez.</p><p>Luria.</p></div>');
    expect(html).toBe(`<div class="md"><p>${link('vital', 'Vital')} y ${link('luria', 'Luria')}. Vital otra vez.</p><p>Luria.</p></div>`);
  });

  test('a shared `seen` carries across calls', () => {
    const seen = new Set<string>();
    expect(run('<div class="md"><p>Vital</p></div>', seen).linked).toEqual(['vital']);
    const second = run('<div class="md"><p>Vital y Pico</p></div>', seen);
    expect(second.html).toBe(`<div class="md"><p>Vital y ${link('pico', 'Pico')}</p></div>`);
    expect([...seen]).toEqual(['vital', 'pico']);
  });

  test.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'blockquote', 'figcaption', 'code', 'pre', 'q'])('never inside <%s>', (tag) => {
    const inner = tag === 'a' ? '<a href="/x">Vital</a>' : `<${tag}>Vital</${tag}>`;
    const { html, linked } = run(`<div class="md">${inner}<p>Vital</p></div>`);
    expect(linked).toEqual(['vital']);
    expect(html).toBe(`<div class="md">${inner}<p>${link('vital', 'Vital')}</p></div>`);
  });

  test.each([
    ['guillemets', '<p>«dijo Vital» y Vital</p>'],
    ['curly quotes', '<p>“said Vital” and Vital</p>'],
    ['straight quotes', '<p>"said Vital" and Vital</p>'],
  ])('text in %s is skipped', (_, p) => {
    const { html } = run(`<div class="md">${p}</div>`);
    expect(html.match(/class="person"/g)).toHaveLength(1);
    expect(html).toContain(`and ${link('vital', 'Vital')}`.replace('and', p.includes('y Vital') ? 'y' : 'and'));
  });

  test('a quote spanning <em> is skipped as a whole', () => {
    const { html } = run('<div class="md"><p>"dijo <em>x</em> Vital" y Vital</p></div>');
    expect(html).toBe(`<div class="md"><p>"dijo <em>x</em> Vital" y ${link('vital', 'Vital')}</p></div>`);
  });

  test('quote state does not carry from one block to the next', () => {
    const { html } = run('<div class="md"><p>"un párrafo que abre</p><p>Vital</p></div>');
    expect(html).toBe(`<div class="md"><p>"un párrafo que abre</p><p>${link('vital', 'Vital')}</p></div>`);
  });

  test.each(['vital', 'pico', 'vitalidad', 'Grado', 'Vitalidad', 'Picos'])('%s never matches', (word) => {
    const input = `<div class="md"><p>${word}</p></div>`;
    expect(run(input)).toEqual({ html: input, linked: [] });
  });

  test.each([
    ['Luria\'s', 'luria', 'Luria', '\'s'],
    ['Luria’s', 'luria', 'Luria', '’s'],
    ['el Gra,', 'gra', 'Gra', ','],
    ['Cordovero.', 'cordovero', 'Cordovero', '.'],
  ])('%s links the bare name', (text, id, name, tail) => {
    const { html } = run(`<div class="md"><p>${text}</p></div>`);
    expect(html).toBe(`<div class="md"><p>${text.slice(0, text.indexOf(name))}${link(id, name)}${tail}</p></div>`);
  });

  test('the longest match wins', () => {
    expect(run('<div class="md"><p>Isaac Luria</p></div>').html).toBe(`<div class="md"><p>${link('luria', 'Isaac Luria')}</p></div>`);
    expect(run('<div class="md"><p>Eliyahu de Vilna, el Gra</p></div>').html)
      .toBe(`<div class="md"><p>${link('gra', 'Eliyahu de Vilna')}, el Gra</p></div>`);
  });

  test('no target, no link: the text stays, and the person is not marked seen', () => {
    const seen = new Set<string>();
    const input = '<div class="md"><p>Vital</p></div>';
    expect(linkPeople(input, M, () => null, seen)).toEqual({ html: input, linked: [] });
    expect(seen.size).toBe(0);
  });

  test('when nothing links, the output is the input string itself', () => {
    const input = '<div class="md"><p class=x>Nadie&nbsp;aquí, <b>ni</b> allí.</p></div>';
    expect(run(input).html).toBe(input);
  });

  test('`linked` lists the ids in the order of their first link', () => {
    expect(run('<div class="md"><p>Pico, luego Cordovero y Vital; otra vez Pico.</p></div>').linked).toEqual(['pico', 'cordovero', 'vital']);
  });
});

describe('matchersFor', () => {
  test('one matcher per person of the registry, with that language\'s match strings', () => {
    const es = matchersFor('es', PEOPLE);
    expect(es.map((m) => m.id)).toEqual(PEOPLE.map((p) => p.id));
    expect(es.find((m) => m.id === 'gra')!.strings).toEqual(['Eliyahu de Vilna', 'Gra']);
    expect(matchersFor('en', PEOPLE).find((m) => m.id === 'gra')!.strings).toEqual(['Elijah of Vilna', 'Gra']);
  });

  test('a string two people share is refused', () => {
    const twice = [PEOPLE[0], { ...PEOPLE[1], names: { ...PEOPLE[1].names, es: { ...PEOPLE[1].names.es, match: [PEOPLE[0].names.es.match[0]] } } }];
    expect(() => matchersFor('es', twice)).toThrow(/two people/);
  });
});
