// No repeated questions: unplayed first, then the ones played longest ago.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshFirst } from '../src/selection.ts';

test('questions already played go last, oldest first', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(freshFirst(ids, {}), ids);
  assert.deepEqual(freshFirst(ids, { b: 30, d: 10 }), ['a', 'c', 'e', 'd', 'b']);
  assert.deepEqual(freshFirst(ids, { a: 5, b: 4, c: 3, d: 2, e: 1 }), ['e', 'd', 'c', 'b', 'a']);
});
