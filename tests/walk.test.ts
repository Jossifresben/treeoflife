import { expect, test } from 'vitest';
import { sceneFor, stateFor } from '../src/components/walk';

test('a tree visual sets what shows, what is highlighted and the layout', () =>
  expect(stateFor({ kind: 'tree', show: ['keter', 'hokhmah'], highlight: ['hokhmah'], layout: 'kircher' }))
    .toEqual({ show: ['keter', 'hokhmah'], highlight: ['hokhmah'], layout: 'kircher' }));
test('a tree visual with nothing set is the full tree', () => expect(stateFor({ kind: 'tree' })).toEqual({}));
test('no visual is the full tree', () => expect(stateFor(null)).toEqual({}));
test('a scene leaves the tree full behind it', () => expect(stateFor({ kind: 'scene', scene: 'map' })).toEqual({}));

test('a scene visual shows that scene at its step', () =>
  expect(sceneFor({ kind: 'scene', scene: 'unfold', step: 2 })).toEqual({ scene: 'unfold', step: 2 }));
test('a scene visual with no step leaves the step to the scene', () =>
  expect(sceneFor({ kind: 'scene', scene: 'map' })).toEqual({ scene: 'map', step: undefined }));
test('a tree visual or no visual shows no scene', () => {
  expect(sceneFor({ kind: 'tree', highlight: ['hesed'] })).toBeNull();
  expect(sceneFor(null)).toBeNull();
});
