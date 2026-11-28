// "Show on TV": the host's phone sends the public picture of the game to a TV (any browser) through
// the server's TV relay (game.gateway.ts). The TV never sees what only the host sees: answers not
// found yet, aliases, the suggested match. Works for online and one-phone games alike.
import type { GameEvent } from '@outrank/shared';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { api, getApiToken } from './api';
import { API_URL } from './config';
import type { LiveView } from './useGame';

/** The web version's address, as the server reports it (Render fills it in). */
let webUrl: string | null = null;
export async function loadWebUrl() {
  try { webUrl = (await api<{ webUrl?: string | null }>('GET', '/app-config')).webUrl ?? null; } catch {}
  return webUrl;
}

/** Address of the TV page. */
export function tvLink(): string {
  const set = webUrl ?? process.env.EXPO_PUBLIC_WEB_URL;
  if (set) return `${set.replace(/\/$/, '')}/tv`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/tv`;
  return `${API_URL.replace(/:\d+$/, '')}:8091/tv`; // development: the computer running the web app
}

/** The host's view with everything private taken out. */
export function tvViewOf(view: LiveView): LiveView {
  const r = view.round;
  const round = r ? {
    ...r,
    suggestedRank: null,
    explanation: r.finished ? r.explanation : null,
    slots: r.slots.map((s) => {
      const { aliases: _a, ...rest } = s as typeof s & { aliases?: string[] };
      return s.claimedBy || r.finished ? rest : { ...rest, text: null, valueNote: null };
    }),
  } : r;
  return {
    ...view,
    role: 'player' as LiveView['role'],
    me: null,
    round: round as LiveView['round'],
    // The TV works out the clock difference from this (game clock at the moment of sending).
    serverNow: Date.now() + (view.clockOffset ?? 0),
    clockOffset: undefined,
  };
}

// ───────────── the host phone's side

interface TvState { code: string | null; watching: number; busy: boolean; error: string | null }
let state: TvState = { code: null, watching: 0, busy: false, error: null };
const listeners = new Set<(s: TvState) => void>();
const set = (patch: Partial<TvState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l(state)); };
let socket: Socket | null = null;
let last: { view: LiveView; events: GameEvent[] } | null = null;

export const isTvOn = () => !!state.code;

function connect(): Socket {
  if (socket) return socket;
  socket = io(API_URL, { auth: { token: getApiToken() }, transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 4000 });
  // After a reconnect: claim the same code again and send the latest picture.
  socket.on('connect', () => { if (state.code) open(state.code).then(() => { if (last) pushTv(last.view, []); }); });
  return socket;
}

function open(code?: string | null): Promise<string | null> {
  const s = connect();
  return new Promise((resolve) => {
    s.timeout(8000).emit('tv:open', { code }, (err: unknown, res: { ok: boolean; code?: string; error?: string }) => {
      if (err || !res?.ok || !res.code) { set({ busy: false, error: err ? 'OFFLINE' : res?.error ?? 'ERROR' }); resolve(null); return; }
      set({ code: res.code, busy: false, error: null });
      resolve(res.code);
    });
  });
}

export async function startTv(view: LiveView) {
  set({ busy: true, error: null });
  const code = await open(state.code);
  if (code) pushTv(view, []);
}

export function stopTv() {
  set({ code: null, watching: 0 });
  socket?.disconnect();
  socket = null;
}

/** Send the newest picture (and what just happened, for the TV's animations and sounds). */
export function pushTv(view: LiveView, events: GameEvent[]) {
  last = { view, events };
  if (!state.code || !socket) return;
  socket.timeout(8000).emit('tv:push', { code: state.code, view: tvViewOf(view), events }, (err: unknown, res: { ok: boolean; watching?: number }) => {
    if (!err && res?.ok && res.watching !== state.watching) set({ watching: res.watching ?? 0 });
  });
}

export function useTv() {
  const [s, setS] = useState(state);
  useEffect(() => { listeners.add(setS); setS(state); return () => { listeners.delete(setS); }; }, []);
  return s;
}
