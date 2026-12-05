import { describe, expect, test } from 'vitest';
import body from '../src/data/body.json';
import sefirot from '../src/data/sefirot.json';
import { checkBody, REGIONS, type Body } from '../src/lib/body';
import { t } from '../src/lib/i18n';

const TEN_SEFIROT = sefirot.map((s) => s.id).filter((id) => id !== 'daat');
const flat = (groups: Body['steiner']['groups']) => groups.flatMap((g) => g.nodes);
const data = body as Body;
const broken = (change: (b: Body) => void) => {
  const b = structuredClone(data);
  change(b);
  return checkBody(b);
};

describe('body.json', () => {
  test('steiner groups cover the ten sefirot once', () => expect(flat(data.steiner.groups).sort()).toEqual(TEN_SEFIROT.sort()));
  test('steiner groups are the spec’s: head, chest, limbs, earth', () =>
    expect(data.steiner.groups).toEqual([
      { region: 'head', nodes: ['keter', 'hokhmah', 'binah'] },
      { region: 'chest', nodes: ['hesed', 'gevurah', 'tiferet'] },
      { region: 'limbs', nodes: ['netzah', 'hod', 'yesod'] },
      { region: 'earth', nodes: ['malkhut'] },
    ]));
  test('adam kadmon starts from the spec', () =>
    expect(data.adam_kadmon.regions).toMatchObject({ hesed: 'right-arm', gevurah: 'left-arm', tiferet: 'trunk' }));
  test('both maps name their source', () => {
    expect(data.adam_kadmon.source.work).toBeTruthy();
    expect(data.steiner.source.work).toBe('steiner-ga-353');
  });
  test('passes checkBody', () => expect(checkBody(data)).toEqual([]));
  test('every region has a name in both languages', () => {
    for (const r of REGIONS) {
      expect(t('es', `body.region.${r}`)).toBeTruthy();
      expect(t('en', `body.region.${r}`)).toBeTruthy();
    }
  });
});

describe('checkBody', () => {
  test('a sefirah in two steiner groups', () =>
    expect(broken((b) => b.steiner.groups[1].nodes.push('keter'))).toContain('steiner: keter is in more than one group'));
  test('a sefirah in no steiner group', () =>
    expect(broken((b) => b.steiner.groups[3].nodes.pop())).toContain('steiner: malkhut is in no group'));
  test('Da’at or an unknown id in a steiner group', () => {
    expect(broken((b) => b.steiner.groups[0].nodes.push('daat' as never))).toContain('steiner: daat is not one of the ten sefirot');
    expect(broken((b) => b.steiner.groups[0].nodes.push('aleph' as never))).toContain('steiner: aleph is not one of the ten sefirot');
  });
  test('a steiner region other than the four, or one used twice', () => {
    expect(broken((b) => { b.steiner.groups[0].region = 'trunk' as never; })).toContain('steiner: trunk is not head, chest, limbs or earth');
    expect(broken((b) => { b.steiner.groups[1].region = 'head'; })).toContain('steiner: head is used twice');
  });
  test('an adam kadmon key that is not a sefirah, or a region the figure does not have', () => {
    expect(broken((b) => { (b.adam_kadmon.regions as Record<string, string>).bet = 'trunk'; })).toContain('adam_kadmon: bet is not a sefirah');
    expect(broken((b) => { (b.adam_kadmon.regions as Record<string, string>).hesed = 'wing'; })).toContain('adam_kadmon: hesed is on "wing", which the figure does not have');
  });
  test('a source that is not a registry id', () =>
    expect(broken((b) => { b.steiner.source.work = 'GA 353'; })).toContain('steiner: source.work "GA 353" is not a work id (see src/data/works.json)'));
  test('a missing source', () => {
    expect(broken((b) => { b.adam_kadmon.source.work = ' '; })).toContain('adam_kadmon: source.work is empty');
    expect(broken((b) => { b.steiner.source.work = ''; })).toContain('steiner: source.work is empty');
  });
});
