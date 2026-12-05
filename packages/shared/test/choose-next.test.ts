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
  assert.ok(host.nextChoices.length > 0 && host.nextChoices.length <= 8);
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
