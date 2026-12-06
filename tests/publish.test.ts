import { expect, test } from 'vitest';
import type { PageData } from '../src/lib/schema';
import { isPublishable, published } from '../src/lib/publish';

const common: Pick<Extract<PageData, { kind: 'sefirah' }>, 'label' | 'period' | 'sources' | 'drafted_by' | 'drafted_on'> = {
  label: 'tradition', period: 'Medieval', sources: [{ work: 'zohar' }],
  drafted_by: 'claude', drafted_on: '2026-12-05',
};
const sef = (id: string, lang: 'es' | 'en', status: 'draft' | 'approved', lens: 'jewish' | 'inner' | 'western' = 'jewish'): PageData =>
  ({ ...common, kind: 'sefirah', id, lang, lens, title: id, status });
const chapter = (id: string, lang: 'es' | 'en', status: 'draft' | 'approved'): PageData =>
  ({ ...common, kind: 'chapter', id, lang, title: id, status, order: 1, slug: id });
const section = (id: string, chap: string, lang: 'es' | 'en', status: 'draft' | 'approved'): PageData =>
  ({ ...common, kind: 'section', id, lang, title: id, status, chapter: chap, order: 1 });

const hesedEsDraft = sef('hesed', 'es', 'draft');
const hesedEsApproved = sef('hesed', 'es', 'approved');
const hesedEnApproved = sef('hesed', 'en', 'approved');
const gevurahEsApproved = sef('gevurah', 'es', 'approved');
const gevurahEnDraft = sef('gevurah', 'en', 'draft');

const chapter2Es = chapter('ch2', 'es', 'approved');
const chapter2En = chapter('ch2', 'en', 'approved');
const w2aEs = section('w2a', 'ch2', 'es', 'approved');
const w2aEn = section('w2a', 'ch2', 'en', 'approved');
const w2bEs = section('w2b', 'ch2', 'es', 'approved');
const w2bEn = section('w2b', 'ch2', 'en', 'draft');

const all = [hesedEsDraft, hesedEnApproved, gevurahEsApproved, gevurahEnDraft, chapter2Es, chapter2En, w2aEs, w2aEn, w2bEs, w2bEn];
const allBothApproved = [hesedEsApproved, hesedEnApproved];

test('draft is not published in production', () => expect(isPublishable(hesedEsDraft, all, 'production')).toBe(false));
test('es approved + en draft: neither ships in production', () => {
  expect(isPublishable(gevurahEsApproved, all, 'production')).toBe(false);
  expect(isPublishable(gevurahEnDraft, all, 'production')).toBe(false);
});
test('both approved: ships', () => expect(isPublishable(hesedEsApproved, allBothApproved, 'production')).toBe(true));
test('missing counterpart does not ship', () => expect(isPublishable(hesedEsApproved, [hesedEsApproved], 'production')).toBe(false));
test('pairing respects lens', () => {
  const inner = sef('hesed', 'en', 'approved', 'inner');
  expect(isPublishable(hesedEsApproved, [hesedEsApproved, inner], 'production')).toBe(false);
});
test('preview ships drafts', () => expect(isPublishable(hesedEsDraft, all, 'preview')).toBe(true));
test('chapter with one unpublishable section does not ship', () => expect(isPublishable(chapter2Es, all, 'production')).toBe(false));
test('section of an unpublishable chapter does not ship', () => expect(isPublishable(w2aEs, all, 'production')).toBe(false));
test('chapter ships when all its sections ship', () => {
  const ok = [chapter2Es, chapter2En, w2aEs, w2aEn];
  expect(isPublishable(chapter2Es, ok, 'production')).toBe(true);
  expect(isPublishable(w2aEn, ok, 'production')).toBe(true);
});
test('published() filters by gate', () => {
  expect(published(all, 'production')).toEqual([]);
  expect(published(all, 'preview')).toHaveLength(all.length);
  expect(published([hesedEsApproved, hesedEnApproved, gevurahEsApproved], 'production')).toEqual([hesedEsApproved, hesedEnApproved]);
});

test('sections with the same id in two chapters do not block each other', () => {
  const sec = (chap: string, lang: 'es' | 'en', status: 'draft' | 'approved') => section('intro', chap, lang, status);
  const set = [
    chapter('c1', 'es', 'approved'), chapter('c1', 'en', 'approved'), sec('c1', 'es', 'approved'), sec('c1', 'en', 'approved'),
    chapter('c2', 'es', 'approved'), chapter('c2', 'en', 'approved'), sec('c2', 'es', 'approved'), sec('c2', 'en', 'draft'),
  ];
  expect(isPublishable(chapter('c1', 'es', 'approved'), set, 'production')).toBe(true);
  expect(isPublishable(sec('c1', 'en', 'approved'), set, 'production')).toBe(true);
  expect(isPublishable(chapter('c2', 'es', 'approved'), set, 'production')).toBe(false);
});
