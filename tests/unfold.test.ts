import { expect, test } from 'vitest';
import { stepOf } from '../src/components/scenes/unfold';

test('no step is the last one', () => expect(stepOf(undefined, 7)).toBe(6));
test('a step in range is itself', () => {
  expect(stepOf(0, 7)).toBe(0);
  expect(stepOf(4, 7)).toBe(4);
});
test('a step past the end is the last one', () => expect(stepOf(9, 7)).toBe(6));
