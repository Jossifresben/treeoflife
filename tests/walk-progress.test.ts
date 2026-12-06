import { describe, expect, test } from 'vitest';
import {
  cameFromSite, continueTarget, homeShouldRedirect, readProgress, shouldRedirectToWalk, visit, writeProgress, type Progress,
} from '../src/lib/walk-progress';
import { memStorage, readOnlyStorage, throwingStorage } from './helpers/storage';

const p1: Progress = { chapter: 1, total: 6 };

describe('progress in storage', () => {
  test('round-trips under tol:walk', () => {
    const s = memStorage();
    writeProgress(s, { chapter: 2, total: 6, skipped: true });
    expect(JSON.parse(s.getItem('tol:walk')!)).toEqual({ chapter: 2, total: 6, skipped: true });
    expect(readProgress(s)).toEqual({ chapter: 2, total: 6, skipped: true });
  });
  test('no storage reads as null, writes silently', () => {
    expect(readProgress(null)).toBeNull();
    expect(() => writeProgress(null, p1)).not.toThrow();
  });
  test('storage that throws reads as null, writes silently', () => {
    expect(readProgress(throwingStorage)).toBeNull();
    expect(() => writeProgress(throwingStorage, p1)).not.toThrow();
  });
  test('storage that refuses writes, writes silently', () => expect(() => writeProgress(readOnlyStorage(), p1)).not.toThrow());
  test('bad JSON reads as null', () => expect(readProgress(memStorage({ 'tol:walk': '{"chapter":' }))).toBeNull());
  test('a value that is not progress reads as null', () => {
    for (const v of ['null', '3', '"x"', '[]', '{}', '{"chapter":0,"total":6}', '{"chapter":7,"total":6}',
      '{"chapter":1.5,"total":6}', '{"chapter":"1","total":6}', '{"chapter":1}'])
      expect(readProgress(memStorage({ 'tol:walk': v })), v).toBeNull();
  });
  test('only true flags are kept', () =>
    expect(readProgress(memStorage({ 'tol:walk': '{"chapter":2,"total":6,"skipped":"yes","done":false,"x":1}' })))
      .toEqual({ chapter: 2, total: 6 }));
});

describe('home', () => {
  test('no storage: home does not redirect', () => {
    expect(homeShouldRedirect(null)).toBe(false);
    expect(homeShouldRedirect(throwingStorage)).toBe(false);
  });
  test('working empty storage: home redirects to the walk', () => expect(homeShouldRedirect(memStorage())).toBe(true));
  test('storage that cannot keep progress: home does not redirect', () =>
    expect(homeShouldRedirect(readOnlyStorage())).toBe(false));
  test('unreadable progress in working storage: home redirects, and chapter 1 will overwrite it', () =>
    expect(homeShouldRedirect(memStorage({ 'tol:walk': 'nope' }))).toBe(true));
  test('deep link to chapter 3 means no redirect', () => {
    const s = memStorage();
    writeProgress(s, { chapter: 3, total: 6 });
    expect(shouldRedirectToWalk(readProgress(s))).toBe(false);
    expect(homeShouldRedirect(s)).toBe(false);
  });
  test('skipped mid-walk offers continue', () => expect(continueTarget({ chapter: 2, total: 6, skipped: true })).toBe(2));
  test('done offers nothing', () => expect(continueTarget({ chapter: 6, total: 6, done: true })).toBeNull());
  test('done midway offers nothing', () => expect(continueTarget({ chapter: 2, total: 6, done: true })).toBeNull());
  test('the last chapter offers nothing', () => expect(continueTarget({ chapter: 6, total: 6 })).toBeNull());
  test('no progress offers nothing', () => expect(continueTarget(null)).toBeNull());

  // Chapter 5 (2026-12-06): the walk grows. A reader who finished the shorter walk is offered the first new chapter,
  // and one who left in what was the last chapter is offered it back, now that it is no longer the last.
  test('a walk finished before it grew offers its first new chapter', () =>
    expect(continueTarget({ chapter: 4, total: 4, done: true }, 5)).toBe(5));
  test('a walk finished at its current length offers nothing', () =>
    expect(continueTarget({ chapter: 4, total: 4, done: true }, 4)).toBeNull());
  test('a walk left midway offers its chapter, whatever its length now', () =>
    expect(continueTarget({ chapter: 2, total: 4 }, 5)).toBe(2));
  test('a walk left in what was its last chapter offers it once the walk grows', () =>
    expect(continueTarget({ chapter: 4, total: 4 }, 5)).toBe(4));
});

describe('arriving at a chapter', () => {
  test('a first visit records the chapter', () => expect(visit(null, 1, 6)).toEqual({ chapter: 1, total: 6 }));
  test('a skip is forgotten', () => expect(visit({ chapter: 2, total: 6, skipped: true }, 4, 6)).toEqual({ chapter: 4, total: 6 }));
  test('a finished walk stays finished', () =>
    expect(visit({ chapter: 6, total: 6, done: true }, 2, 6)).toEqual({ chapter: 2, total: 6, done: true }));
  test('a finished walk that has grown is no longer finished', () =>
    expect(visit({ chapter: 4, total: 4, done: true }, 5, 5)).toEqual({ chapter: 5, total: 5 }));
  test('a finished walk of the same length stays finished', () =>
    expect(visit({ chapter: 3, total: 5, done: true }, 4, 5)).toEqual({ chapter: 4, total: 5, done: true }));
});

describe('cameFromSite', () => {
  const o = 'https://tree.example';
  test.each([
    ['an empty referrer', '', false],
    ['an external referrer', 'https://other.example/es/arbol/jesed/', false],
    ['the root page (the language redirect)', `${o}/`, false],
    ['a node page', `${o}/es/arbol/jesed/`, true],
    ['about', `${o}/en/about/`, true],
    ['a malformed string', 'ht!tp:// not a url', false],
  ])('%s', (_, referrer, want) => expect(cameFromSite(referrer, o)).toBe(want));
  test('never throws', () => expect(() => cameFromSite('::::', '')).not.toThrow());
});
