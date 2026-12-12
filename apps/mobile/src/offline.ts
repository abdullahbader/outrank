// One-phone games run entirely on the phone: no server, no internet. The same game engine the
// server uses (@outrank/shared) applies every action here, and the questions come from the list
// built into the app (content/questions-main.json, the same file the server imports).
import {
  apply, buildView, createGame, selectQuestions, wildForTarget,
  type Action, type Actor, type GameEvent, type GameState, type QuestionContent,
} from '@outrank/shared';
import { AppState } from 'react-native';
import type { Category } from './api';
import { api } from './api';
import { storage } from './storage';
import type { LiveView } from './useGame';
import questionFile from '../../../content/questions-main.json';
import categoryFile from '../../../content/categories.json';

// Hermes may not have structuredClone (the engine copies state with it). Game state is plain JSON.
if (typeof globalThis.structuredClone !== 'function') {
  (globalThis as { structuredClone: unknown }).structuredClone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
}

const PREFIX = 'local-';
const SAVE_KEY = 'outrank.localGame';
const PLAYED_KEY = 'outrank.playedQuestions';
const QUESTIONS_PER_GAME = 1000; // every ready question in the chosen categories
const MIN_QUESTIONS = 15;
const MAX_PLAYERS = 16;
const COLORS = ['#3F8F65', '#75AFC5', '#E8C66A', '#D4876F', '#8E7CC3', '#5E9E8F', '#C8614F', '#6F8FB8', '#B5A04A', '#A0789A'];

export const isLocalGame = (id: string | undefined | null) => !!id && id.startsWith(PREFIX);

// ───────────── questions built into the app

type RawAnswer = [string, string?, string[]?, string?] | { en: string; ar?: string; aliases?: string[]; note?: string };
interface RawQuestion {
  id: string; category: string; difficulty?: number; title: { en: string; ar?: string };
  rankingBasis?: { en: string; ar?: string }; explanation?: { en: string; ar?: string }; asOf?: string;
  status?: string; verification?: string; answers: RawAnswer[];
}

const ready = (questionFile.questions as unknown as RawQuestion[]).filter((q) => (q.status ?? 'active') === 'active' && q.verification === 'verified');
const content: Record<string, QuestionContent> = Object.fromEntries(ready.map((q) => [q.id, {
  id: q.id,
  categoryId: q.category,
  title: q.title,
  difficulty: q.difficulty ?? 2,
  rankingBasis: q.rankingBasis,
  explanation: q.explanation,
  asOf: q.asOf,
  answers: q.answers.map((raw, k) => {
    const a = Array.isArray(raw) ? { en: raw[0], ar: raw[1], aliases: raw[2], note: raw[3] } : raw;
    return { rank: k + 1, text: { en: a.en, ar: a.ar ?? undefined }, aliases: a.aliases ?? [], valueNote: a.note ?? undefined };
  }),
} satisfies QuestionContent]));

/** Every question built into the app, in a fixed order (daily question). */
export const builtInQuestions = () => Object.values(content).sort((a, b) => (a.id < b.id ? -1 : 1));

/** Categories with how many built-in questions each has. */
export const localCategories: Category[] = (categoryFile as { id: string; en: string; ar: string; icon?: string; sort?: number; active?: boolean }[])
  .filter((c) => c.active !== false)
  .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  .map((c) => ({ id: c.id, name: { en: c.en, ar: c.ar }, icon: c.icon ?? 'star', ready: ready.filter((q) => q.category === c.id).length }));

/** Categories from the server when it answers, otherwise the ones built into the app. */
export async function loadCategories(): Promise<Category[]> {
  try {
    return await api<Category[]>('GET', '/categories');
  } catch {
    return localCategories;
  }
}

// ───────────── questions this phone already played (they go to the back of the next game)

let playedOnPhone: Record<string, number> = {};
storage.getLarge(PLAYED_KEY).then((raw) => { try { playedOnPhone = { ...JSON.parse(raw ?? '{}'), ...playedOnPhone }; } catch {} });

function notePlayed(s: GameState) {
  const round = s.rounds[s.rounds.length - 1];
  if (!round || playedOnPhone[round.questionId] === round.startedAt) return;
  playedOnPhone[round.questionId] = round.startedAt;
  storage.setLarge(PLAYED_KEY, JSON.stringify(playedOnPhone));
}

// ───────────── the game on this phone

type Listener = (view: LiveView, events: GameEvent[]) => void;
interface Local { id: string; state: GameState; version: number; listeners: Set<Listener>; alarm?: ReturnType<typeof setTimeout>; saveTimer?: ReturnType<typeof setTimeout> }

let game: Local | null = null;
const rnd = () => Math.random();
const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function viewOf(g: Local): LiveView {
  return {
    gameId: g.id, code: '', version: g.version, hostOnline: true, online: {},
    ...buildView(g.state, content, { role: 'host' }),
  } as LiveView;
}

function save(g: Local) {
  if (g.saveTimer) clearTimeout(g.saveTimer);
  g.saveTimer = setTimeout(() => {
    if (g.state.phase === 'finished') storage.removeLarge(SAVE_KEY);
    else storage.setLarge(SAVE_KEY, JSON.stringify({ id: g.id, state: g.state, version: g.version }));
  }, 400);
}

/** When a countdown runs out, tell the engine (what the server does for online games). */
function schedule(g: Local) {
  if (g.alarm) clearTimeout(g.alarm);
  g.alarm = undefined;
  const deadline = g.state.timer?.deadline;
  if (!deadline || g.state.phase === 'finished') return;
  const serial = g.state.turnSerial;
  g.alarm = setTimeout(() => run(g, { role: 'system' }, { type: 'timeout', turnSerial: serial }), Math.max(0, deadline - Date.now()) + 50);
}

// Back from the background: a countdown that ran out meanwhile fires now.
AppState.addEventListener('change', (s) => { if (s === 'active' && game) schedule(game); });

function run(g: Local, actor: Actor, action: Action): { ok: true; version: number } | { ok: false; error: string } {
  let act = action;
  if (action.type === 'start') {
    const pool = ready.map((q) => ({ id: q.id, categoryId: q.category }));
    // Rotate through the chosen categories in order, random inside each, unplayed questions first.
    const picked = selectQuestions(pool, g.state.categories, QUESTIONS_PER_GAME, rnd, playedOnPhone);
    if (picked.length < g.state.config.minQuestions) return { ok: false, error: 'NOT_ENOUGH_QUESTIONS' };
    act = { type: 'start', questionIds: picked, seed: Math.floor(Math.random() * 2 ** 31) };
  }
  const r = apply(g.state, actor, act, Date.now());
  if (!r.ok) return { ok: false, error: r.error };
  g.state = r.state;
  g.version += 1;
  notePlayed(g.state);
  schedule(g);
  save(g);
  const view = viewOf(g);
  for (const l of g.listeners) l(view, r.events);
  return { ok: true, version: g.version };
}

function open(id: string, state: GameState, version: number): Local {
  if (game?.alarm) clearTimeout(game.alarm);
  game = { id, state, version, listeners: game?.id === id ? game.listeners : new Set() };
  schedule(game);
  return game;
}

/** Start a new one-phone game on this phone. Returns its id (for the /game/[id] screen). */
export function createLocalGame(opts: { categories: string[]; answerSeconds: number; targetScore: number }): string {
  const state = createGame({
    now: Date.now(),
    categories: opts.categories,
    config: { minQuestions: MIN_QUESTIONS, maxPlayers: MAX_PLAYERS, targetScore: opts.targetScore, wildMultiplier: wildForTarget(opts.targetScore), answerSeconds: opts.answerSeconds, hostOnly: true },
  });
  const g = open(newId(PREFIX), state, 1);
  save(g);
  return g.id;
}

/** Throw away the one-phone game on this phone (Home's delete button, or starting an online game). */
export async function discardLocalGame() {
  if (game) {
    if (game.alarm) clearTimeout(game.alarm);
    if (game.saveTimer) clearTimeout(game.saveTimer);
    game = null;
  }
  await storage.removeLarge(SAVE_KEY);
}

/** The unfinished one-phone game saved on this phone, if any (for "continue" on Home). */
export async function savedLocalGame(): Promise<{ gameId: string; status: 'lobby' | 'playing' } | null> {
  const status = (s: GameState) => (s.phase === 'lobby' ? 'lobby' as const : 'playing' as const);
  if (game && game.state.phase !== 'finished') return { gameId: game.id, status: status(game.state) };
  const raw = await storage.getLarge(SAVE_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as { id: string; state: GameState; version: number };
    return s.state.phase === 'finished' ? null : { gameId: s.id, status: status(s.state) };
  } catch {
    return null;
  }
}

async function load(id: string): Promise<Local | null> {
  if (game?.id === id) return game;
  const raw = await storage.getLarge(SAVE_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as { id: string; state: GameState; version: number };
    return s.id === id ? open(s.id, s.state, s.version) : null;
  } catch {
    return null;
  }
}

/** Watch a local game. Calls back at once with the current view, then after every change. */
export function subscribeLocal(id: string, listener: Listener, onMissing: () => void): () => void {
  let gone = false;
  load(id).then((g) => {
    if (gone) return;
    if (!g) { onMissing(); return; }
    g.listeners.add(listener);
    listener(viewOf(g), []);
  });
  return () => { gone = true; if (game?.id === id) game.listeners.delete(listener); };
}

/** The host does something (every action in a one-phone game is the host's). */
export function actLocal(id: string, action: Action) {
  if (!game || game.id !== id) return { ok: false as const, error: 'GAME_NOT_FOUND' };
  return run(game, { role: 'host' }, action);
}

/** The host adds a player by name (lobby). */
export function addLocalPlayer(id: string, name: string) {
  if (!game || game.id !== id) return { ok: false as const, error: 'GAME_NOT_FOUND' };
  const clean = name.trim().replace(/\s+/g, ' ');
  if (game.state.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) return { ok: false as const, error: 'NAME_TAKEN' };
  return run(game, { role: 'system' }, { type: 'join', playerId: newId('p_'), name: clean, color: COLORS[game.state.players.length % COLORS.length] });
}

/** Quick rematch: same players in the same seats, same settings, straight into the first question. */
export function rematchLocal(id: string, start = true): { ok: true; gameId: string } | { ok: false; error: string } {
  if (!game || game.id !== id) return { ok: false, error: 'GAME_NOT_FOUND' };
  const old = game.state;
  const { seed: _seed, ...config } = old.config;
  const g = open(newId(PREFIX), createGame({ now: Date.now(), categories: old.categories, config }), 1);
  for (const p of old.players) run(g, { role: 'system' }, { type: 'join', playerId: newId('p_'), name: p.name, color: p.color, emoji: p.emoji });
  if (!start) return { ok: true, gameId: g.id }; // lobby first: the host changes the players, then starts
  const r = run(g, { role: 'host' }, { type: 'start', questionIds: [] });
  return r.ok ? { ok: true, gameId: g.id } : r;
}

/** Forget the game on this phone (host left or ended it). */
export function forgetLocalGame(id: string) {
  if (game?.id !== id) return;
  if (game.alarm) clearTimeout(game.alarm);
  game = null;
  storage.removeLarge(SAVE_KEY);
}
