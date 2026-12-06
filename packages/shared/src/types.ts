// Engine types. Plain TypeScript (no enums) so Node can run it directly.

export type WildState = 'available' | 'armed' | 'used';
export type StreakState = 'available' | 'used';
export type ZipState = 'available' | 'used';

export interface GameConfig {
  targetScore: number;      // 100
  wildMultiplier: number;   // 5
  minPlayers: number;       // 2
  maxPlayers: number;       // 16
  minQuestions: number;     // questions needed to start
  answerSeconds: number;    // time to answer on a turn; 0 = no timers at all
  streakSeconds: number;    // time to decide on Streak
  nextSeconds: number;      // results screen before the next question starts
  /** One-phone game: the host adds players by name and does everything for them (Wild, Streak). */
  hostOnly?: boolean;
  /** Random number fixed when the game starts: decides which player starts each question (engine stays pure). */
  seed?: number;
}

export interface Player {
  id: string;
  name: string;
  color?: string;           // avatar colour the player picked (display only)
  emoji?: string;           // profile picture emoji (display only)
  score: number;            // derived from attempts — never set directly
  wild: WildState;
  streak: StreakState;
  /** Zip It card (missing on games saved before it existed = available). */
  zip?: ZipState;
  /** Already silenced by someone's Zip It in this game: cannot be silenced again. */
  zipped?: boolean;
}

export type AttemptOutcome = 'correct' | 'incorrect' | 'already_claimed' | 'passed' | 'skipped' | 'timed_out';

export interface Attempt {
  id: string;
  roundIndex: number;
  turnIndex: number;
  playerId: string;
  attemptNo: 1 | 2;
  rank: number | null;
  outcome: AttemptOutcome;
  basePoints: number;
  multiplier: number;       // 1, or the Wild multiplier
  points: number;           // basePoints × multiplier (0 when not correct)
  usedWild: boolean;        // Wild was consumed on this attempt
  usedStreak: boolean;      // this was the Streak second attempt
  cancelledByStreak: boolean; // first-attempt points cancelled because the Streak attempt failed
  voided: boolean;
  /** Claimed while the question was open to everyone (no turns, no cards). */
  open?: boolean;
  at: number;
}

export interface Turn {
  playerId: string;
  attemptNo: 1 | 2;
  awaitingStreakDecision: boolean;
  firstAttemptId: string | null;
  /** What the player typed for this attempt (the host still rules on it). */
  typed?: string | null;
}

export interface Round {
  index: number;
  questionId: string;
  isTiebreak: boolean;
  participants: string[];   // turn order for this question
  turnIndex: number;
  turn: Turn | null;        // null once the round is finished
  claimed: Record<string, string>; // rank → attemptId
  rotationBefore: string[]; // game rotation when this question started (restored if a turn is replayed after it ended)
  finished: boolean;
  startedAt: number;
  /** Players silenced by Zip It for the rest of this question (their turns are skipped). */
  zipped?: string[];
  /** The host opened the question to everyone: first to say an answer gets it. */
  open?: boolean;
}

export type Phase = 'lobby' | 'question' | 'results' | 'finished';
export type NextStep = 'next_question' | 'tiebreak' | 'finished';
export type FinishReason = 'winner' | 'out_of_questions' | 'ended_by_host' | 'shared_win';

export interface CardUse {
  playerId: string;
  card: 'wild' | 'streak' | 'zip';
  targetId?: string;        // Zip It: who was silenced
  roundIndex: number;
  attemptId: string | null; // filled when the card takes effect
  at: number;
}

export interface GameState {
  v: 1;
  config: GameConfig;
  phase: Phase;
  paused: boolean;
  categories: string[];
  players: Player[];
  /** Players the host removed during the game (names kept so their answers still show who found them). */
  departed?: { id: string; name: string; color?: string; emoji?: string }[];
  rotation: string[];
  queue: string[];
  rounds: Round[];
  attempts: Attempt[];
  cardLog: CardUse[];
  endgame: { triggered: boolean; byAttemptId: string | null };
  nextStep: NextStep | null;
  tiedPlayerIds: string[];
  outcome: { winnerIds: string[]; reason: FinishReason } | null;
  turnSerial: number;
  seq: number;
  createdAt: number;
  /** The running countdown (server time). Frozen while paused (deadline null, remainingMs kept). */
  timer?: GameTimer | null;
  /** The host is choosing the next question: the results countdown waits. */
  choosingNext?: boolean;
}

export type TimerKind = 'answer' | 'streak' | 'next';
export interface GameTimer { key: string; kind: TimerKind; deadline: number | null; remainingMs: number | null; totalMs: number }

export type Actor = { role: 'host' } | { role: 'player'; playerId: string } | { role: 'system' };

export type Action =
  | { type: 'join'; playerId: string; name: string; color?: string; emoji?: string }
  | { type: 'leave' }
  | { type: 'remove_player'; playerId: string }
  /** The host hands hosting to a player (sent by the server, which also moves the phones). `stay`: the
   *  old host takes over that player's seat (points, cards, turn) under their own name; otherwise the
   *  seat leaves the game like a removed player. */
  | { type: 'hand_over'; playerId: string; stay: boolean; name?: string; color?: string; emoji?: string }
  | { type: 'reorder_players'; playerIds: string[] }
  | { type: 'set_categories'; categories: string[] }
  | { type: 'start'; questionIds: string[]; seed?: number }
  | { type: 'confirm'; rank: number; turnSerial: number }
  | { type: 'reject'; reason: 'incorrect' | 'already_claimed' | 'pass'; turnSerial: number }
  | { type: 'skip_turn'; turnSerial: number }
  | { type: 'end_turn'; turnSerial: number }
  | { type: 'activate_wild'; turnSerial: number }
  | { type: 'activate_streak'; turnSerial: number }
  | { type: 'zip_it'; targetId: string; turnSerial: number }
  | { type: 'open_floor'; turnSerial: number }
  | { type: 'claim_open'; playerId: string; rank: number }
  | { type: 'void_attempt'; attemptId: string; replayTurn: boolean }
  | { type: 'end_question' }
  | { type: 'submit_answer'; text: string; turnSerial: number }
  | { type: 'timeout'; turnSerial: number }
  /** Host: start the next question. `questionId` picks one of the questions still to come (it jumps the line). */
  | { type: 'next_question'; questionId?: string }
  /** Host: the "choose the next question" list is open (true) or closed. While it is open the results countdown waits. */
  | { type: 'choose_next'; open: boolean }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'end_game' };

export type ErrorCode =
  | 'NOT_HOST' | 'NOT_PLAYER' | 'NOT_YOUR_TURN' | 'WRONG_PHASE' | 'PAUSED' | 'STALE_TURN'
  | 'ALREADY_CLAIMED' | 'INVALID_RANK' | 'CARD_USED' | 'CARD_NOT_ALLOWED_NOW'
  | 'NAME_TAKEN' | 'NAME_INVALID' | 'GAME_FULL' | 'ALREADY_JOINED' | 'NOT_ENOUGH_PLAYERS'
  | 'NOT_ENOUGH_QUESTIONS' | 'NO_CATEGORIES' | 'UNKNOWN_PLAYER' | 'UNKNOWN_QUESTION' | 'UNKNOWN_ATTEMPT'
  | 'CANNOT_REPLAY' | 'ANSWER_INVALID' | 'TOO_EARLY' | 'NO_TIMER' | 'NOTHING_CLAIMED' | 'ALREADY_VOIDED' | 'NOT_CURRENT_QUESTION' | 'GAME_FINISHED' | 'NOT_PAUSED' | 'UNKNOWN_ACTION'
  | 'BAD_ORDER' | 'LAST_PLAYER' | 'HOST_ONLY_GAME' | 'ALREADY_ZIPPED' | 'PLAYER_ZIPPED' | 'NOT_OPEN';

export interface GameEvent {
  type: string;
  [key: string]: unknown;
}

export type ApplyResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: ErrorCode };
