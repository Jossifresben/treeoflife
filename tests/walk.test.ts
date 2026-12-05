import { expect, test } from 'vitest';
import { stateFor } from '../src/components/walk';

test('a tree visual sets what shows, what is highlighted and the layout', () =>
  expect(stateFor({ kind: 'tree', show: ['keter', 'hokhmah'], highlight: ['hokhmah'], layout: 'kircher' }))
    .toEqual({ show: ['keter', 'hokhmah'], highlight: ['hokhmah'], layout: 'kircher' }));
test('a tree visual with nothing set is the full tree', () => expect(stateFor({ kind: 'tree' })).toEqual({}));
test('no visual is the full tree', () => expect(stateFor(null)).toEqual({}));
test('a scene is the full tree until the scenes exist', () => expect(stateFor({ kind: 'scene', scene: 'map' })).toEqual({}));
