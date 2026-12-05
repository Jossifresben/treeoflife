import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
// @ts-expect-error plain ESM script
import { buildSnapshot } from '../scripts/import-zohar.mjs';

const fixture = 'tests/fixtures/zohar';
const run = (dir: string) => buildSnapshot(dir);
const sha = (o: unknown) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

describe('buildSnapshot on the fixture', () => {
  test('picks top symbols by passages, ties by id', () =>
    expect(run(fixture).by_node.hesed.symbols.map((s: { id: string }) => s.id)).toEqual(['abraham', 'grace', 'right']));
  test('symbol carries labels and passage count', () =>
    expect(run(fixture).by_node.hesed.symbols[0]).toEqual({ id: 'abraham', label_es: 'Abraham', label_en: 'Abraham', label_he: 'אברהם', passages: 5 }));
  test('passage requires both languages', () => expect(run(fixture).by_node.gevurah.passage?.id).toBe('2.019a.003'));
  test('passage carries texts, interpretations and provenance', () => {
    expect(run(fixture).by_node.hesed.passage).toEqual({
      id: '1.001a.001', es: 'Texto uno.', en: 'Text one.', interp_es: 'Significa uno.', interp_en: 'Means one.',
      model: 'test-model', created_at: '2026-01-02',
    });
  });
  test('interpretation keys are omitted when absent', () => expect(Object.keys(run(fixture).by_node.gevurah.passage)).not.toContain('interp_es'));
  test('node with no translated passage gets null', () => expect(run(fixture).by_node.hod.passage).toBeNull());
  test('only the ten sefirot are keyed, never ein_sof, sitra_ahra or daat', () => {
    const keys = Object.keys(run(fixture).by_node);
    expect(keys).not.toContain('ein_sof');
    expect(keys).not.toContain('sitra_ahra');
    expect(keys).not.toContain('daat');
  });
  test('records version and input hashes', () => {
    const z = run(fixture);
    expect(z.tables_version).toBe('0.1.0');
    expect(z.source_sha256.tables).toMatch(/^[0-9a-f]{64}$/);
    expect(z.source_sha256.translations).toMatch(/^[0-9a-f]{64}$/);
    expect(z.source_sha256.interpretations).toMatch(/^[0-9a-f]{64}$/);
  });
  test('deterministic', () => expect(sha(run(fixture))).toBe(sha(run(fixture))));
});

describe('real snapshot', () => {
  test('10 sefirot, hod has 1 symbol', () => {
    const z = readJson('src/data/zohar/zohar.json');
    expect(Object.keys(z.by_node)).toHaveLength(10);
    expect(z.by_node.hod.symbols).toHaveLength(1);
  });
  test('no node has more than 3 symbols', () => {
    const z = readJson('src/data/zohar/zohar.json');
    for (const n of Object.values(z.by_node) as { symbols: unknown[] }[]) expect(n.symbols.length).toBeLessThanOrEqual(3);
  });
});
