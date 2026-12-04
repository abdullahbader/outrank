import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { storage } from '../storage';
import type { LiveView } from '../useGame';

/** Simple countdown sounds (composed for Outrank, see assets/sounds). */
const SOURCES = {
  tick: require('../../assets/sounds/tick.wav'),
  tickhi: require('../../assets/sounds/tickhi.wav'),
  buzzer: require('../../assets/sounds/buzzer.wav'),
};
type Name = keyof typeof SOURCES;

const KEY = 'outrank.sound';

/** The phone's sound switch (on by default), remembered between games, shared by every screen. */
let soundOn = true;
const soundListeners = new Set<(on: boolean) => void>();
storage.get(KEY).then((v) => { soundOn = v !== 'off'; soundListeners.forEach((l) => l(soundOn)); });
export const isSoundOn = () => soundOn;
export function useSoundSetting() {
  const [on, setOn] = useState(soundOn);
  useEffect(() => { soundListeners.add(setOn); setOn(soundOn); return () => { soundListeners.delete(setOn); }; }, []);
  const toggle = () => {
    soundOn = !soundOn;
    storage.set(KEY, soundOn ? 'on' : 'off');
    soundListeners.forEach((l) => l(soundOn));
  };
  return { on, toggle };
}

let modeSet = false;

/** Reveal sounds (results screen): drumroll before each answer flips, a hit when it does. */
const SFX = {
  roll: require('../../assets/sounds/roll.wav'),
  hit: require('../../assets/sounds/hit.wav'),
  crash: require('../../assets/sounds/crash.wav'),
  // game moments: Wild played; answers #10–#12 (same suspense, then happy or sad ending)
  wild: require('../../assets/sounds/wild.wav'),
  suspense: require('../../assets/sounds/suspense.wav'),
  win: require('../../assets/sounds/win.wav'),
  fail: require('../../assets/sounds/fail.wav'),
  // every other answer: #1–#9 correct, or wrong (not on the list / already taken)
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
};
/** Funny sounds players send to the whole game (test sounds for now; the owner will send real ones). */
const FUN_SOURCES = {
  boing: require('../../assets/sounds/fun/boing.wav'),
  rimshot: require('../../assets/sounds/fun/rimshot.wav'),
  horn: require('../../assets/sounds/fun/horn.wav'),
  trombone: require('../../assets/sounds/fun/trombone.wav'),
  laugh: require('../../assets/sounds/fun/laugh.wav'),
  slide: require('../../assets/sounds/fun/slide.wav'),
};
export type FunSound = keyof typeof FUN_SOURCES;
const funPlayers: Partial<Record<FunSound, AudioPlayer>> = {};
/** Plays a funny sound on this phone, unless its sound switch is off. */
export function funSound(name: string) {
  if (!soundOn || !(name in FUN_SOURCES)) return;
  try {
    if (!modeSet) { modeSet = true; setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }
    const p = (funPlayers[name as FunSound] ??= createAudioPlayer(FUN_SOURCES[name as FunSound]));
    p.volume = 0.9;
    p.seekTo(0);
    p.play();
  } catch {}
}

/** How long the suspense sound lasts before the ending plays. */
export const SUSPENSE_MS = 5000;
const sfxPlayers: Partial<Record<keyof typeof SFX, AudioPlayer>> = {};
export function sfx(name: keyof typeof SFX, volume = 0.7) {
  try {
    if (!modeSet) { modeSet = true; setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }
    const p = (sfxPlayers[name] ??= createAudioPlayer(SFX[name]));
    p.volume = volume;
    p.seekTo(0);
    p.play();
  } catch {}
}
export function stopSfx() {
  for (const p of Object.values(sfxPlayers)) { try { p?.pause(); } catch {} }
}

/**
 * While someone is answering, the host's phone and the answering player's phone play a soft
 * clock tick each second, a short beep for each of the last 5 seconds, and a gentle tone at
 * zero. Every other phone stays quiet.
 */
export function useCountdownSound(view: LiveView, enabled: boolean, always = false) {
  const players = useRef<Partial<Record<Name, AudioPlayer>>>({});
  const lastSec = useRef<number | null>(null);
  const buzzed = useRef<string | null>(null);

  const tm = view.timer;
  const listener = always || view.role === 'host' || !!view.me?.isMyTurn;
  const active = enabled && listener && view.phase === 'question' && !view.paused && tm?.kind === 'answer' && tm.deadline != null;
  const key = `${view.turnSerial}`;

  const get = (n: Name) => {
    if (!players.current[n]) {
      players.current[n] = createAudioPlayer(SOURCES[n]);
    }
    return players.current[n]!;
  };
  const shot = (n: Name, volume: number) => {
    try { const p = get(n); p.volume = volume; p.seekTo(0); p.play(); } catch {}
  };

  // Tick along with the answer countdown.
  useEffect(() => {
    if (!modeSet) { modeSet = true; setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }
    if (!active) {
      lastSec.current = null;
      return;
    }
    const offset = view.clockOffset ?? 0;
    const deadline = tm!.deadline!;
    const id = setInterval(() => {
      const left = deadline - (Date.now() + offset);
      if (left <= 0) {
        if (buzzed.current !== key) { buzzed.current = key; shot('buzzer', 0.8); }
        return;
      }
      const secs = Math.ceil(left / 1000); // whole seconds left
      if (secs === lastSec.current) return;
      lastSec.current = secs;
      if (secs <= 5) shot('tickhi', 0.6);
      else shot('tick', 0.35);
    }, 80);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key, tm?.deadline]);

  // Release the sounds when leaving the game.
  useEffect(() => () => {
    for (const p of Object.values(players.current)) { try { p?.pause(); p?.remove(); } catch {} }
    players.current = {};
  }, []);
}
