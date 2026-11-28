// Daily question: one question a day for everyone, played alone, works offline. Picked from the
// questions built into the app by the date, so every phone gets the same one on the same day.
import { basePoints, suggestRank, type QuestionContent } from '@outrank/shared';
import { builtInQuestions } from './offline';
import { storage } from './storage';

const KEY = 'outrank.daily';
export const STRIKES = 3;

export interface DailyRun { date: string; questionId: string; found: number[]; guesses: string[]; strikes: number; done: boolean }
export interface DailyStore { streak: number; best: number; lastDone: string | null; played: number; run: DailyRun | null }

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayBefore = (key: string) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d - 1)); };
/** Day number since the first daily question (shown in the share text). */
export const dayNumber = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 10, 1)) / 86_400_000) + 1; };

/** Today's question: the date decides (same order for everyone, each question once before any repeats). */
export function questionFor(key: string): QuestionContent {
  const list = builtInQuestions();
  const n = dayNumber(key);
  const cycle = Math.floor((n - 1) / list.length);
  // A fixed shuffle per cycle so neighbouring days are from different categories.
  let a = (cycle + 1) * 2654435761 >>> 0;
  const order = list.map((q, i) => ({ q, k: (a = (a * 1664525 + 1013904223) >>> 0) ^ i })).sort((x, y) => x.k - y.k).map((x) => x.q);
  return order[(((n - 1) % list.length) + list.length) % list.length];
}

export async function loadDaily(): Promise<DailyStore> {
  try {
    const raw = await storage.getLarge(KEY);
    if (raw) return JSON.parse(raw) as DailyStore;
  } catch {}
  return { streak: 0, best: 0, lastDone: null, played: 0, run: null };
}
const saveDaily = (s: DailyStore) => storage.setLarge(KEY, JSON.stringify(s));

/** The streak as it stands today (broken if yesterday was missed). */
export const liveStreak = (s: DailyStore, today = dayKey()) => (s.lastDone === today || s.lastDone === dayBefore(today) ? s.streak : 0);

export const runScore = (r: DailyRun) => r.found.reduce((n, rank) => n + basePoints(rank), 0);

/** Today's run, started fresh if there is none for today. */
export function todayRun(s: DailyStore, today = dayKey()): DailyRun {
  if (s.run?.date === today) return s.run;
  return { date: today, questionId: questionFor(today).id, found: [], guesses: [], strikes: 0, done: false };
}

export type GuessOutcome = { kind: 'found'; rank: number; points: number } | { kind: 'trap'; rank: number; points: number } | { kind: 'again'; rank: number } | { kind: 'miss' } | { kind: 'empty' };

/** One typed answer. Ranks 1–10 score; 11 and 12 cost points and a strike; a miss costs a strike. */
export async function guess(store: DailyStore, text: string): Promise<{ store: DailyStore; outcome: GuessOutcome }> {
  const today = dayKey();
  const run = { ...todayRun(store, today) };
  if (run.done || !text.trim()) return { store, outcome: { kind: 'empty' } };
  const q = questionFor(today);
  const rank = suggestRank(q, text);
  let outcome: GuessOutcome;
  run.guesses = [...run.guesses, text.trim()];
  if (rank && run.found.includes(rank)) outcome = { kind: 'again', rank };
  else if (rank && rank <= 10) { run.found = [...run.found, rank]; outcome = { kind: 'found', rank, points: basePoints(rank) }; }
  else if (rank) { run.found = [...run.found, rank]; run.strikes += 1; outcome = { kind: 'trap', rank, points: basePoints(rank) }; }
  else { run.strikes += 1; outcome = { kind: 'miss' }; }
  const allTen = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((r) => run.found.includes(r));
  if (run.strikes >= STRIKES || allTen) run.done = true;
  const next = run.done ? finish(store, run) : { ...store, run };
  await saveDaily(next);
  return { store: next, outcome };
}

/** Stop early and see all the answers. */
export async function giveUp(store: DailyStore): Promise<DailyStore> {
  const run = { ...todayRun(store), done: true };
  const next = finish(store, run);
  await saveDaily(next);
  return next;
}

function finish(store: DailyStore, run: DailyRun): DailyStore {
  if (store.lastDone === run.date) return { ...store, run };
  const streak = store.lastDone === dayBefore(run.date) ? store.streak + 1 : 1;
  return { streak, best: Math.max(store.best, streak), lastDone: run.date, played: store.played + 1, run };
}

/** Share text: score and a row of squares, one per rank (no answers given away). */
export function shareText(run: DailyRun, streak: number, t: (k: string, v?: Record<string, string | number>) => string) {
  const squares = Array.from({ length: 12 }, (_, i) => (run.found.includes(i + 1) ? (i >= 10 ? '🟥' : '🟩') : '⬜')).join('');
  return t('daily.shareText', { n: dayNumber(run.date), score: runScore(run), squares, streak });
}
