import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../src/views.ts';
import { HOST, P, content, newGame } from './helpers.ts';

test('host removes the player whose turn it is: the next player gets the turn', () => {
  const g = newGame(['A', 'B', 'C', 'D']);
  assert.equal(g.turnPlayer, 'A');
  g.answer(3); // A scores
  assert.equal(g.turnPlayer, 'B');
  const serial = g.serial;
  g.do(HOST, { type: 'remove_player', playerId: 'B' });
  assert.equal(g.turnPlayer, 'C');
  assert.ok(g.serial > serial, 'a new turn');
  assert.deepEqual(g.round.participants, ['A', 'C', 'D']);
  assert.deepEqual(g.state.players.map((p) => p.id), ['A', 'C', 'D']);
  g.answer(null); // C
  assert.equal(g.turnPlayer, 'D');
  g.answer(null); // D
  assert.equal(g.turnPlayer, 'A', 'round the table without B');
});

test('removing someone else keeps the current turn', () => {
  const g = newGame(['A', 'B', 'C', 'D']);
  g.answer(null); g.answer(null); // A, B
  assert.equal(g.turnPlayer, 'C');
  const serial = g.serial;
  g.do(HOST, { type: 'remove_player', playerId: 'A' });
  assert.equal(g.turnPlayer, 'C');
  assert.equal(g.serial, serial, 'same turn goes on');
  g.answer(null); // C
  assert.equal(g.turnPlayer, 'D');
  g.answer(null); // D
  assert.equal(g.turnPlayer, 'B');
});

test('removing the last player in the seating order wraps to the first', () => {
  const g = newGame(['A', 'B', 'C']);
  g.answer(null); g.answer(null);
  assert.equal(g.turnPlayer, 'C');
  g.do(HOST, { type: 'remove_player', playerId: 'C' });
  assert.equal(g.turnPlayer, 'A');
});

test('a removed player keeps their found answers on the board but leaves the leaderboard', () => {
  const g = newGame(['A', 'B', 'C']);
  g.answer(1); // A finds #1
  g.do(HOST, { type: 'remove_player', playerId: 'A' });
  assert.ok(g.round.claimed['1'], '#1 stays found');
  const v = buildView(g.state, content(), HOST);
  assert.equal(v.players.length, 2);
  assert.deepEqual(v.departed.map((d) => d.name), ['A']);
  assert.ok(!v.leaderboard.some((r) => r.id === 'A'));
});

test('only the host can remove, and never the last player', () => {
  const g = newGame(['A', 'B']);
  g.fail(P('A'), { type: 'remove_player', playerId: 'B' }, 'NOT_HOST');
  g.do(HOST, { type: 'remove_player', playerId: 'B' });
  g.fail(HOST, { type: 'remove_player', playerId: 'A' }, 'LAST_PLAYER');
  assert.equal(g.turnPlayer, 'A');
});

test('removal on the results screen updates the next question order', () => {
  const g = newGame(['A', 'B', 'C']);
  g.endQ();
  assert.equal(g.state.phase, 'results');
  g.do(HOST, { type: 'remove_player', playerId: 'B' });
  assert.ok(!g.state.rotation.includes('B'));
  g.next();
  assert.ok(!g.round.participants.includes('B'));
  assert.equal(g.round.participants.length, 2);
});
