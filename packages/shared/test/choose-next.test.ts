import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../src/views.ts';
import { HOST, P, content, newGame, qid } from './helpers.ts';

test('the host picks which question comes next', () => {
  const g = newGame(['A', 'B'], { answerSeconds: 30 });
  assert.equal(g.round.questionId, qid(1));
  g.endQ();
  assert.equal(g.state.phase, 'results');
  g.do(HOST, { type: 'next_question', questionId: qid(7) });
  assert.equal(g.round.questionId, qid(7));
  assert.ok(!g.state.queue.includes(qid(7)), 'it is taken out of the line');
  g.endQ();
  g.next(); // no choice: the line goes on as before
  assert.equal(g.round.questionId, qid(2));
});

test('a question that is not still to come is refused', () => {
  const g = newGame(['A', 'B']);
  g.endQ();
  g.fail(HOST, { type: 'next_question', questionId: qid(1) }, 'UNKNOWN_QUESTION');
  g.fail(HOST, { type: 'next_question', questionId: 'nope' }, 'UNKNOWN_QUESTION');
  g.fail(P('A'), { type: 'next_question', questionId: qid(3) }, 'NOT_HOST');
});

test('while the host is choosing, the results countdown waits', () => {
  const g = newGame(['A', 'B'], { answerSeconds: 30 });
  g.endQ();
  assert.equal(g.state.timer?.kind, 'next');
  g.do(HOST, { type: 'choose_next', open: true });
  assert.equal(g.state.timer ?? null, null, 'no countdown');
  g.do(HOST, { type: 'choose_next', open: false });
  assert.equal(g.state.timer?.kind, 'next', 'the countdown is back');
  g.do(HOST, { type: 'choose_next', open: true });
  g.do(HOST, { type: 'next_question', questionId: qid(4) });
  assert.equal(g.state.choosingNext, false, 'cleared for the next question');
  g.fail(HOST, { type: 'choose_next', open: true }, 'WRONG_PHASE');
});

test('the host sees the questions still to come, players do not', () => {
  const g = newGame(['A', 'B']);
  g.endQ();
  const host = buildView(g.state, content(), { role: 'host' });
  assert.equal(host.nextChoices[0].id, qid(2), 'in the order they would come');
  assert.equal(host.nextChoices.length, g.state.queue.length, 'every question still to come (no per-category limit)');
  const player = buildView(g.state, content(), { role: 'player', playerId: 'A' });
  assert.deepEqual(player.nextChoices, []);
});

test('a question nobody answered keeps the same player to start the next one', () => {
  const g = newGame(['A', 'B', 'C'], { seed: 42 });
  const first = g.turnPlayer;
  g.skip(); // a skip is not an answer
  g.endQ();
  assert.equal(g.state.rotation[0], first, 'still the same starter');
  g.next();
  assert.equal(g.turnPlayer, first);
  g.endQ(); g.next(); // changed again, still nobody answered
  assert.equal(g.turnPlayer, first);
  g.answer(1); // now someone answers
  g.endQ();
  assert.notEqual(g.state.rotation[0], first, 'after a played question the order moves on');
});

test('the starters of played questions are not disturbed by skipped ones', () => {
  const plain = newGame(['A', 'B', 'C'], { seed: 7 });
  const starters: string[] = [];
  for (let i = 0; i < 4; i++) { starters.push(plain.turnPlayer!); plain.answer(1); plain.endQ(); plain.next(); }
  const g = newGame(['A', 'B', 'C'], { seed: 7 });
  const got: string[] = [];
  for (let i = 0; i < 4; i++) {
    g.endQ(); g.next(); // one unanswered question before each played one
    got.push(g.turnPlayer!); g.answer(1); g.endQ(); g.next();
  }
  assert.deepEqual(got, starters);
});

test('Wild on rank 10 counts the rank (10), not the usual 20: ×5 gives 50', () => {
  const g = newGame(['A', 'B'], { wildMultiplier: 5 });
  g.wild('A'); g.answer(10);
  assert.equal(g.score('A'), 50);
  g.answer(9); // B, no Wild
  g.endQ(); g.next();
  const first = g.turnPlayer!;
  g.answer(10); // no Wild: still 20
  assert.equal(g.score(first), first === 'A' ? 70 : 29);
});

test('hand over hosting: the old host takes the new host\'s seat (points, cards, turn)', () => {
  const g = newGame(['A', 'B', 'C']);
  g.answer(5); // A +5
  g.do(HOST, { type: 'hand_over', playerId: 'A', stay: true, name: 'Host' });
  const seat = g.state.players.find((p) => p.id === 'A')!;
  assert.equal(seat.name, 'Host');
  assert.equal(g.score('A'), 5, 'the points stay with the seat');
  assert.equal(g.state.players.length, 3);
  assert.ok(g.events.some((e) => e.type === 'host_changed' && e.newHostName === 'A'));
  // The old host saw the answers: no more turns in this question...
  assert.ok(!g.round.participants.includes('A'));
  for (let i = 0; i < 4; i++) { assert.notEqual(g.turnPlayer, 'A'); g.answer(null); }
  // ...and back in the turns from the next question.
  g.endQ(); g.next();
  assert.ok(g.round.participants.includes('A'));
});

test('hand over hosting and leave: the new host\'s seat leaves the game', () => {
  const g = newGame(['A', 'B', 'C']);
  const turn = g.turnPlayer!;
  g.do(HOST, { type: 'hand_over', playerId: turn, stay: false });
  assert.ok(!g.state.players.some((p) => p.id === turn));
  assert.notEqual(g.turnPlayer, turn, 'the turn moved on');
  assert.ok(g.state.departed?.some((d) => d.id === turn));
});

test('hand over: a taken name gets a number; one-phone games and the last player are refused', () => {
  const g = newGame(['A', 'B']);
  g.do(HOST, { type: 'hand_over', playerId: 'A', stay: true, name: 'b' });
  assert.equal(g.state.players.find((p) => p.id === 'A')!.name, 'b 2');
  const solo = newGame(['A', 'B']);
  solo.do(HOST, { type: 'remove_player', playerId: 'B' });
  solo.fail(HOST, { type: 'hand_over', playerId: 'A', stay: false }, 'LAST_PLAYER');
  solo.fail(P('A'), { type: 'hand_over', playerId: 'A', stay: true }, 'NOT_HOST');
});
