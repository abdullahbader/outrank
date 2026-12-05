// Owner's rules from play-testing (2026-11-28): pass penalty, Zip It, open question,
// random starter in seating order, target score → Wild multiplier, seating order in the lobby.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, starterFor, wildForTarget } from '../src/engine.ts';
import { buildView } from '../src/views.ts';
import { Game, HOST, P, content, newGame, qid } from './helpers.ts';

const pass = (g: Game) => g.do(HOST, { type: 'reject', reason: 'pass', turnSerial: g.serial });

test('pass: first pass in a question is free, each further pass costs 1 point', () => {
  const g = newGame(['A', 'B']);
  pass(g); // A free
  pass(g); // B free
  pass(g); // A again: -1
  assert.equal(g.score('A'), -1);
  pass(g); // B again: -1
  pass(g); // A third time: -1 more
  assert.equal(g.score('A'), -2);
  assert.equal(g.score('B'), -1);
  g.endQ();
  g.next();
  // New question: passing is free again.
  pass(g);
  assert.equal(g.score(g.round.participants[0]), g.round.participants[0] === 'A' ? -2 : -1);
});

test('zip it: silenced player is skipped for the rest of the question, once per player per game', () => {
  const g = newGame(['A', 'B', 'C']);
  assert.equal(g.turnPlayer, 'A');
  g.do(P('A'), { type: 'zip_it', targetId: 'B', turnSerial: g.serial });
  g.answer(null); // A wrong → B is silenced → C
  assert.equal(g.turnPlayer, 'C');
  g.answer(null); // C → A (B skipped again)
  assert.equal(g.turnPlayer, 'A');
  // A has used it.
  g.fail(P('A'), { type: 'zip_it', targetId: 'C', turnSerial: g.serial }, 'CARD_USED');
  g.answer(null);
  // C cannot silence B again (already silenced in this game).
  assert.equal(g.turnPlayer, 'C');
  g.fail(P('C'), { type: 'zip_it', targetId: 'B', turnSerial: g.serial }, 'ALREADY_ZIPPED');
  g.fail(P('C'), { type: 'zip_it', targetId: 'C', turnSerial: g.serial }, 'UNKNOWN_PLAYER');
  // Next question: B plays again.
  g.endQ();
  g.next();
  assert.ok(g.round.participants.includes('B'));
  assert.equal(g.round.zipped, undefined);
});

test('zip it: only on your own turn; host plays it for the turn player in a one-phone game', () => {
  const g = newGame(['A', 'B', 'C']);
  g.fail(P('B'), { type: 'zip_it', targetId: 'C', turnSerial: g.serial }, 'NOT_YOUR_TURN');
  g.fail(HOST, { type: 'zip_it', targetId: 'C', turnSerial: g.serial }, 'NOT_PLAYER');
  const one = newGame(['A', 'B', 'C'], { hostOnly: true });
  one.do(HOST, { type: 'zip_it', targetId: 'C', turnSerial: one.serial });
  assert.equal(one.state.players.find((p) => p.id === 'A')!.zip, 'used');
  assert.deepEqual(one.round.zipped, ['C']);
});

test('open question: no turns or timer, host gives each answer to whoever said it first', () => {
  const g = newGame(['A', 'B', 'C']);
  g.wild('A'); // armed, then the host opens: the card goes back
  g.do(HOST, { type: 'open_floor', turnSerial: g.serial });
  assert.equal(g.card('A').wild, 'available');
  assert.equal(g.state.timer, null);
  g.fail(HOST, { type: 'confirm', rank: 1, turnSerial: g.serial }, 'WRONG_PHASE');
  g.fail(P('A'), { type: 'activate_wild', turnSerial: g.serial }, 'CARD_NOT_ALLOWED_NOW');
  g.do(HOST, { type: 'claim_open', playerId: 'C', rank: 10 });
  assert.equal(g.score('C'), 20);
  g.fail(HOST, { type: 'claim_open', playerId: 'B', rank: 10 }, 'ALREADY_CLAIMED');
  for (let r = 1; r <= 9; r++) g.do(HOST, { type: 'claim_open', playerId: 'B', rank: r });
  assert.equal(g.score('B'), 45);
  assert.equal(g.state.phase, 'results', 'all positive answers claimed → question over');
  // Players can see the question was open.
  const v = buildView(g.state, content(), P('A'));
  assert.equal(v.round!.open, true);
  assert.equal(v.round!.attempts.every((a) => a.open), true);
});

test('open question: claim needs an open question and a player who is not silenced', () => {
  const g = newGame(['A', 'B', 'C']);
  g.fail(HOST, { type: 'claim_open', playerId: 'B', rank: 1 }, 'NOT_OPEN');
  g.do(P('A'), { type: 'zip_it', targetId: 'B', turnSerial: g.serial });
  g.do(HOST, { type: 'open_floor', turnSerial: g.serial });
  g.fail(HOST, { type: 'claim_open', playerId: 'B', rank: 1 }, 'PLAYER_ZIPPED');
  g.do(HOST, { type: 'claim_open', playerId: 'A', rank: 1 });
  const att = g.state.attempts[g.state.attempts.length - 1];
  g.fail(HOST, { type: 'void_attempt', attemptId: att.id, replayTurn: true }, 'CANNOT_REPLAY');
  g.do(HOST, { type: 'void_attempt', attemptId: att.id, replayTurn: false });
  assert.equal(g.score('A'), 0);
});

test('random starter: everyone starts once per cycle, never twice in a row, turns follow seating', () => {
  const seats = ['A', 'B', 'C', 'D', 'E'];
  for (const seed of [1, 42, 999, 123456]) {
    const starters = Array.from({ length: 20 }, (_, n) => starterFor(seats, seed, n));
    for (let c = 0; c < 4; c++) assert.deepEqual([...starters.slice(c * 5, c * 5 + 5)].sort(), seats);
    for (let i = 1; i < starters.length; i++) assert.notEqual(starters[i], starters[i - 1]);
  }
  // Two players: still alternate.
  const two = Array.from({ length: 8 }, (_, n) => starterFor(['A', 'B'], 7, n));
  for (let i = 1; i < two.length; i++) assert.notEqual(two[i], two[i - 1]);

  const g = new Game(createGame({ now: 0, categories: ['geography'] }));
  for (const n of seats) g.do(P(n), { type: 'join', playerId: n, name: n });
  g.do(HOST, { type: 'start', questionIds: Array.from({ length: 20 }, (_, i) => qid(i + 1)), seed: 42 });
  for (let q = 0; q < 6; q++) {
    const parts = g.round.participants;
    assert.equal(parts[0], starterFor(seats, 42, q));
    const i = seats.indexOf(parts[0]);
    assert.deepEqual(parts, [...seats.slice(i), ...seats.slice(0, i)], 'seating order from the starter');
    g.answer(1); // a played question (one nobody answers keeps the same starter)
    g.endQ();
    g.next();
  }
});

test('lobby: host puts players in seating order', () => {
  const g = new Game(createGame({ now: 0, categories: ['geography'] }));
  for (const n of ['A', 'B', 'C']) g.do(P(n), { type: 'join', playerId: n, name: n });
  g.fail(P('A'), { type: 'reorder_players', playerIds: ['C', 'A', 'B'] }, 'NOT_HOST');
  g.fail(HOST, { type: 'reorder_players', playerIds: ['C', 'A'] }, 'BAD_ORDER');
  g.fail(HOST, { type: 'reorder_players', playerIds: ['C', 'A', 'A'] }, 'BAD_ORDER');
  g.do(HOST, { type: 'reorder_players', playerIds: ['C', 'A', 'B'] });
  assert.deepEqual(g.state.players.map((p) => p.id), ['C', 'A', 'B']);
});

test('target score sets the Wild multiplier', () => {
  assert.deepEqual([25, 50, 75, 100, 150].map(wildForTarget), [2, 3, 4, 5, 7]);
  const g = newGame(['A', 'B'], { targetScore: 50, wildMultiplier: wildForTarget(50) });
  g.wild('A');
  g.answer(5);
  assert.equal(g.score('A'), 15);
});

test('leaderboard counts each player\'s scoring answers for the whole game', () => {
  const g = newGame(['A', 'B']);
  g.answer(3);  // A
  g.answer(null); // B wrong
  g.answer(5);  // A
  g.endQ();
  g.next();
  const v = buildView(g.state, content(), HOST);
  const a = v.leaderboard.find((r) => r.id === 'A')!;
  const b = v.leaderboard.find((r) => r.id === 'B')!;
  assert.equal(a.answers, 2);
  assert.equal(a.score, 8);
  assert.equal(b.answers, 0);
});

test('countdowns wait for the big moments: answers #10-#12 (7 s) and Wild (3 s)', async () => {
  const { BIG_ANSWER_MS, WILD_MS } = await import('../src/engine.ts');
  const g = newGame(['A', 'B']);
  const before = g.state.timer!.deadline!;
  g.wild('A');
  assert.equal(g.state.timer!.deadline, before + WILD_MS);
  g.confirm(10); // A: #10 → Streak decision countdown waits for the 7-second moment
  const tm = g.state.timer!;
  assert.equal(tm.kind, 'streak');
  assert.equal(tm.totalMs, g.state.config.streakSeconds * 1000 + BIG_ANSWER_MS);
});

test('a sent answer stops the player clock; the next turn gets a fresh one', () => {
  const g = newGame(['A', 'B']);
  assert.equal(g.state.timer!.kind, 'answer');
  g.do(P('A'), { type: 'submit_answer', text: 'something', turnSerial: g.serial });
  assert.equal(g.state.timer, null);
  g.answer(null); // the host rules: wrong → B's turn
  assert.equal(g.turnPlayer, 'B');
  assert.equal(g.state.timer!.kind, 'answer');
});

test('the Streak choice lasts 5 seconds', () => {
  assert.equal(createGame({ now: 0, categories: ['x'], config: {} }).config.streakSeconds, 5);
});
