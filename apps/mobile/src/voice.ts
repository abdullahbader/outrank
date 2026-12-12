// Voice chat for games where everyone plays on their own phone (also from different places).
// LiveKit carries the audio. Our server hands out a ticket per game; nothing is recorded.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { Room, RoomEvent, Track, type Participant, type RemoteTrack } from 'livekit-client';
import { api } from './api';
import { isLocalGame } from './offline';
import { askMic, checkMic, openMicSettings, playRemoteAudio, prepareVoice, startVoiceAudio, stopVoiceAudio } from './voice-setup';

export type VoiceStatus = 'off' | 'joining' | 'on' | 'error';
export interface VoiceState {
  gameId: string | null;
  status: VoiceStatus;
  error: string | null;
  /** My own microphone is muted. */
  muted: boolean;
  /** Everyone in the voice room (player ids, or "host"), me included. */
  inVoice: string[];
  /** Who is talking right now. */
  speaking: string[];
  /** Who has their microphone off. */
  mutedIds: string[];
  me: string | null;
}

const empty: VoiceState = { gameId: null, status: 'off', error: null, muted: false, inVoice: [], speaking: [], mutedIds: [], me: null };
let state: VoiceState = empty;
let room: Room | null = null;
const detach = new Map<string, () => void>();
const listeners = new Set<() => void>();
const set = (patch: Partial<VoiceState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };

let enabled: boolean | null = null;
/** Whether the server has voice switched on (asked once). */
export async function voiceAvailable() {
  if (enabled === null) {
    try { enabled = !!(await api<{ voice?: boolean }>('GET', '/app-config')).voice; } catch { enabled = false; }
  }
  return enabled;
}
/** Voice is for games where everyone has their own phone; one-phone games are in one room anyway. */
export const voiceFits = (gameId: string, hostOnly?: boolean) => !hostOnly && !isLocalGame(gameId);

function refresh() {
  if (!room) return;
  const all: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
  set({
    inVoice: all.map((p) => p.identity),
    mutedIds: all.filter((p) => !p.isMicrophoneEnabled).map((p) => p.identity),
    muted: !room.localParticipant.isMicrophoneEnabled,
  });
}

export async function joinVoice(gameId: string) {
  if (room && state.gameId === gameId && (state.status === 'on' || state.status === 'joining')) return;
  await leaveVoice();
  set({ ...empty, gameId, status: 'joining' });
  try {
    prepareVoice();
    // Ask for the microphone first, so the phone's prompt shows the moment you tap "Join".
    const perm = await askMic().catch(() => 'ask' as const);
    const t = await api<{ url: string; token: string; identity: string }>('POST', `/games/${gameId}/voice`);
    await startVoiceAudio();
    const r = new Room({ adaptiveStream: false, dynacast: false });
    room = r;
    r.on(RoomEvent.ActiveSpeakersChanged, (who) => set({ speaking: who.map((p) => p.identity) }))
      .on(RoomEvent.ParticipantConnected, refresh)
      .on(RoomEvent.ParticipantDisconnected, refresh)
      .on(RoomEvent.TrackMuted, refresh)
      .on(RoomEvent.TrackUnmuted, refresh)
      .on(RoomEvent.LocalTrackPublished, refresh)
      .on(RoomEvent.TrackPublished, refresh)
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio && track.sid) detach.set(track.sid, playRemoteAudio(track as never));
        refresh();
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        if (track.sid) { detach.get(track.sid)?.(); detach.delete(track.sid); }
        refresh();
      })
      .on(RoomEvent.Disconnected, () => { if (room === r) { cleanup(); set({ ...empty }); } });
    await r.connect(t.url, t.token);
    set({ status: 'on', me: t.identity });
    if (perm === 'granted') await enableMic(r); // without the microphone you still hear everyone, just muted
    else set({ error: perm === 'blocked' ? 'MIC_BLOCKED' : 'MIC_DENIED' });
    refresh();
  } catch (e) {
    cleanup();
    set({ ...empty, gameId, status: 'error', error: (e as { code?: string })?.code ?? 'VOICE_FAILED' });
  }
}

/** Ask for the microphone (the phone's own prompt) and switch it on. Errors: MIC_DENIED (said no,
 * can ask again) or MIC_BLOCKED (only Settings can allow it now). */
async function enableMic(r: Room): Promise<boolean> {
  const perm = await askMic().catch(() => 'ask' as const);
  if (perm !== 'granted') { set({ error: perm === 'blocked' ? 'MIC_BLOCKED' : 'MIC_DENIED' }); return false; }
  try {
    await r.localParticipant.setMicrophoneEnabled(true);
    set({ error: null });
    return true;
  } catch {
    set({ error: 'MIC_BLOCKED' });
    return false;
  }
}

export const micNotAllowed = (s: VoiceState) => s.error === 'MIC_BLOCKED' || s.error === 'MIC_DENIED';

/**
 * The "Allow microphone" button: asks again when the phone still lets us; otherwise opens this app's
 * page in Settings. Coming back to the app switches the microphone on by itself (see below).
 * Returns false when nothing could be opened (a browser: allow it from the address bar).
 */
export async function allowMic(): Promise<boolean> {
  if (!room) return false;
  const r = room;
  const perm = await checkMic().catch(() => 'ask' as const);
  if (perm === 'blocked') return openMicSettings();
  await enableMic(r);
  refresh();
  return true;
}

// Back from Settings with the microphone allowed: switch it on without another tap.
AppState.addEventListener?.('change', (s) => {
  if (s !== 'active' || !room || !micNotAllowed(state)) return;
  const r = room;
  checkMic().then((p) => { if (p === 'granted' && room === r) enableMic(r).then(refresh); }).catch(() => {});
});

function cleanup() {
  detach.forEach((d) => d());
  detach.clear();
  const r = room;
  room = null;
  if (r) { r.removeAllListeners(); r.disconnect().catch(() => {}); }
  stopVoiceAudio().catch(() => {});
}

export async function leaveVoice() {
  if (!room && state.status === 'off') return;
  cleanup();
  set({ ...empty });
}

export async function toggleMute() {
  if (!room) return;
  if (micNotAllowed(state) && !room.localParticipant.isMicrophoneEnabled) { await allowMic(); return; }
  const on = room.localParticipant.isMicrophoneEnabled;
  try {
    await room.localParticipant.setMicrophoneEnabled(!on);
    set({ error: null });
  } catch {
    set({ error: 'MIC_BLOCKED' });
  }
  refresh();
}

/** Host only: switch someone else's microphone off (they can turn it back on). */
export async function muteOther(gameId: string, identity: string) {
  await api('POST', `/games/${gameId}/voice/mute`, { identity });
}

export function useVoice(): VoiceState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state, () => state);
}
