import type { GameEvent, GameView } from '@outrank/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { getApiToken } from './api';
import { API_URL } from './config';
import { funSound } from './game/sound';
import { actLocal, isLocalGame, subscribeLocal } from './offline';

/** What the server sends: the engine view for this phone, plus who is online. */
export type LiveView = GameView & { gameId: string; code: string; version: number; hostOnline: boolean; online: Record<string, boolean>; practice?: boolean; isPublic?: boolean; serverNow?: number; clockOffset?: number };

export interface ChatMessage { id: number; role: 'host' | 'player'; playerId: string | null; name: string; text: string; at: string }
export interface Reaction { key: number; emoji: string; name: string; playerId: string | null; role: 'host' | 'player' }
export const REACTIONS = ['😂', '🔥', '😱', '👏', '🤯', '😭', '🎯', '🙈'];
/** Funny sounds (2 per player per game), with the emoji that floats up when one plays. */
export const FUN = [
  { id: 'boing', emoji: '🦘' }, { id: 'rimshot', emoji: '🥁' }, { id: 'horn', emoji: '📯' },
  { id: 'trombone', emoji: '🎺' }, { id: 'laugh', emoji: '🤣' }, { id: 'slide', emoji: '🎢' },
] as const;
export const FUN_PER_GAME = 2;

export type ActionInput = Record<string, unknown> & { type: string };
export type ActResult = { ok: true; version: number } | { ok: false; error: string };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Live connection to one game. The server is the source of truth: the phone shows the newest
 * version it has received and never computes scores. On every (re)connect it asks for a fresh
 * snapshot, so a phone that missed events — or was in the background — catches up in one step.
 */
export function useGame(gameId: string | undefined) {
  const [view, setView] = useState<LiveView | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastEvents, setLastEvents] = useState<{ id: number; events: GameEvent[] }>({ id: 0, events: [] });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [muted, setMuted] = useState<string[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  /** The host started a rematch: the new game's id (every phone follows). */
  const [movedTo, setMovedTo] = useState<string | null>(null);
  const reactionKey = useRef(0);
  const socketRef = useRef<Socket | null>(null);
  const versionRef = useRef(0);

  const accept = useCallback((v: LiveView, events: GameEvent[] = []) => {
    if (v.version < versionRef.current) return; // older than what we show: ignore
    versionRef.current = v.version;
    setView(v.serverNow ? { ...v, clockOffset: v.serverNow - Date.now() } : v);
    if (events.length) setLastEvents((old) => ({ id: old.id + 1, events }));
  }, []);

  const local = isLocalGame(gameId);

  // One-phone game on this phone: no server, the engine runs here (see offline.ts).
  useEffect(() => {
    if (!gameId || !local) return;
    setConnected(true);
    return subscribeLocal(gameId, (v, events) => accept(v, events), () => setError('GAME_NOT_FOUND'));
  }, [gameId, local, accept]);

  useEffect(() => {
    if (!gameId || local) return;
    const socket = io(API_URL, { auth: { token: getApiToken() }, transports: ['websocket'], reconnectionDelay: 500, reconnectionDelayMax: 4000 });
    socketRef.current = socket;
    const subscribe = (fromResume = false) => {
      socket.timeout(8000).emit('game:subscribe', { gameId }, (err: unknown, res: { ok: boolean; view?: LiveView; error?: string }) => {
        // Back from the background on a connection that only looks alive (the phone slept): no
        // answer means it is dead, so start a fresh one now instead of waiting a minute for it to time out.
        if (err) { if (fromResume) { socket.disconnect(); socket.connect(); } return; }
        if (res?.ok && res.view) {
          setError(null);
          accept(res.view);
          socket.timeout(8000).emit('chat:history', { gameId }, (e2: unknown, h: { ok: boolean; messages?: ChatMessage[]; muted?: string[] }) => {
            if (!e2 && h?.ok) { setMessages(h.messages ?? []); setMuted(h.muted ?? []); }
          });
        } else setError(res?.error ?? 'ERROR');
      });
    };
    socket.on('connect', () => { setConnected(true); subscribe(); });
    socket.on('disconnect', () => setConnected(false));
    socket.on('game:moved', (m: { gameId: string }) => setMovedTo(m.gameId));
    socket.on('game:state', (m: { view: LiveView; events: GameEvent[] }) => accept(m.view, m.events));
    socket.on('chat:message', (m: ChatMessage) => setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m].slice(-150))));
    socket.on('chat:deleted', (m: { id: number }) => setMessages((list) => list.filter((x) => x.id !== m.id)));
    socket.on('chat:muted', (m: { playerId: string; muted: boolean }) => setMuted((list) => (m.muted ? [...new Set([...list, m.playerId])] : list.filter((x) => x !== m.playerId))));
    socket.on('reaction', (r: Omit<Reaction, 'key'>) => {
      reactionKey.current += 1;
      const key = reactionKey.current;
      setReactions((list) => [...list.slice(-12), { ...r, key }]);
      setTimeout(() => setReactions((list) => list.filter((x) => x.key !== key)), 3200);
    });
    socket.on('fun:sound', (r: { sound: string; name: string; playerId: string | null; role: 'host' | 'player' }) => {
      funSound(r.sound);
      reactionKey.current += 1;
      const key = reactionKey.current;
      const emoji = FUN.find((f) => f.id === r.sound)?.emoji ?? '🔊';
      setReactions((list) => [...list.slice(-12), { key, emoji, name: r.name, playerId: r.playerId, role: r.role }]);
      setTimeout(() => setReactions((list) => list.filter((x) => x.key !== key)), 3200);
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      if (socket.connected) subscribe(true);
      else socket.connect(); // reconnect straight away, not after the next retry delay
    });
    return () => { sub.remove(); socket.disconnect(); socketRef.current = null; };
  }, [gameId, local, accept]);

  const act = useCallback((action: ActionInput): Promise<ActResult> => {
    if (local && gameId) return Promise.resolve(actLocal(gameId, action as unknown as Parameters<typeof actLocal>[1]));
    const socket = socketRef.current;
    if (!socket || !socket.connected || !gameId) return Promise.resolve({ ok: false, error: 'OFFLINE' });
    return new Promise((resolve) => {
      socket.timeout(8000).emit('game:action', { gameId, clientActionId: newId(), action }, (err: unknown, res: ActResult) => {
        resolve(err ? { ok: false, error: 'OFFLINE' } : res);
      });
    });
  }, [gameId, local]);

  const emit = useCallback(<T,>(event: string, body: Record<string, unknown>): Promise<T | { ok: false; error: string }> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected || !gameId) return Promise.resolve({ ok: false, error: 'OFFLINE' });
    return new Promise((resolve) => socket.timeout(8000).emit(event, { gameId, ...body }, (err: unknown, res: T) => resolve(err ? { ok: false, error: 'OFFLINE' } : res)));
  }, [gameId]);

  const chat = {
    messages,
    muted,
    reactions,
    send: (text: string) => emit<{ ok: boolean; error?: string }>('chat:send', { text }),
    remove: (messageId: number) => emit<{ ok: boolean; error?: string }>('chat:delete', { messageId }),
    mute: (playerId: string, on: boolean) => emit<{ ok: boolean; error?: string }>('chat:mute', { playerId, muted: on }),
    report: (messageId: number) => emit<{ ok: boolean; error?: string }>('chat:report', { messageId }),
    react: (emoji: string) => emit<{ ok: boolean; error?: string }>('react', { emoji }),
    fun: (sound: string) => emit<{ ok: boolean; error?: string; left?: number }>('fun:play', { sound }),
    funLeft: () => emit<{ ok: boolean; error?: string; left?: number }>('fun:status', {}),
  };

  return { view, connected, error, act, lastEvents, chat, movedTo };
}
