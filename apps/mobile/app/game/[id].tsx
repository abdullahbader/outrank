import { leaveVoice } from '@/voice';
import { Icon as Feather } from '@/icons';
import type { GameEvent } from '@outrank/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Category } from '@/api';
import { useApp, useLocalized } from '@/app-context';
import { people } from '@/game/helpers';
import { isLocalGame, loadCategories } from '@/offline';
import { Lobby } from '@/game/Lobby';
import { buzz, Play } from '@/game/Play';
import { Final, Results } from '@/game/Results';
import { PowerUp, type Burst } from '@/game/PowerUp';
import { Social } from '@/game/Social';
import { Cast } from '@/game/Cast';
import { playMoments, readMoments } from '@/game/moments';
import { isSoundOn } from '@/game/sound';
import { isTvOn, pushTv } from '@/tv';
import { startSuspense, Suspense, type SuspenseMoment } from '@/game/Suspense';
import { color, inkOn, radius, space } from '@/theme';
import { Button, Gap, Loading, ltr, Screen, Txt, useReducedMotion } from '@/ui';
import { useGame, type LiveView } from '@/useGame';

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, errorText, locale } = useApp();
  const L = useLocalized();
  const router = useRouter();
  const { view, connected, error, act, lastEvents, chat, movedTo } = useGame(id);
  const [cats, setCats] = useState<Category[]>([]);
  const [toast, setToast] = useState<{ id: number; text: string; tone: string } | null>(null);
  const toastId = useRef(0);
  const [burst, setBurst] = useState<Burst | null>(null);
  const burstKey = useRef(0);
  const [suspense, setSuspense] = useState<SuspenseMoment | null>(null);
  /** Toast held back until the suspense moment has shown the result. */
  const heldToast = useRef<{ text: string; tone: string } | null>(null);

  useEffect(() => { loadCategories().then(setCats); }, []);
  // Voice: leave the call when leaving this game (players can still chat on the final scores).
  useEffect(() => () => { leaveVoice(); }, [id]);
  // Rematch: everyone moves to the new game.
  useEffect(() => { if (movedTo) router.replace(`/game/${movedTo}`); }, [movedTo, router]);

  const show = (text: string, tone: string) => { toastId.current += 1; setToast({ id: toastId.current, text, tone }); };
  const onError = (code: string) => show(errorText(code), color.bad);

  // Show on TV: the host's phone sends every new picture (and what just happened) to the TV.
  const pushedEvents = useRef(0);
  useEffect(() => {
    if (!view || view.role !== 'host' || !isTvOn()) return;
    const fresh = lastEvents.id !== pushedEvents.current;
    pushedEvents.current = lastEvents.id;
    // The TV shows the game in the host's language.
    pushTv({ ...view, hostLocale: locale } as typeof view, fresh ? lastEvents.events : []);
  }, [view, lastEvents, locale]);

  // What just happened, for everyone (brief §8: who answered, answer, rank, points, multiplier).
  useEffect(() => {
    if (!view || !lastEvents.events.length) return;
    const m = readMoments(lastEvents.events, view);
    // Sounds play on the host's phone and on the phone of the player concerned (not every phone in
    // the room). With the TV on, the TV is the room's speaker and the host's phone stays quiet.
    playMoments(m, (playerId) => isSoundOn() && ((view.role === 'host') || (!!playerId && view.me?.playerId === playerId)));
    // Wild or Streak played: the super-power burst on every phone (host included).
    if (m.burst) {
      burstKey.current += 1;
      setBurst({ key: burstKey.current, card: m.burst.card, name: m.burst.name, mult: m.burst.mult });
      buzz('good');
    }
    const msg = describe(lastEvents.events, view, t, L);
    // Answers #10, #11, #12: the same 5-second build-up, then +20 (happy) or a trap (sad): 7 seconds.
    if (m.high) {
      startSuspense();
      heldToast.current = msg;
      setSuspense({ key: lastEvents.id, ...m.high });
      return;
    }
    // The host gets the dark Undo bar for correct answers (Play.tsx) instead of this message.
    if (msg && !(view.role === 'host' && m.correct)) {
      show(msg.text, msg.tone);
      if (msg.tone === color.good && view.me) buzz('good');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvents.id]);

  if (error === 'NOT_IN_GAME' || error === 'GAME_NOT_FOUND') {
    return (
      <Screen>
        <Gap h={20} />
        <Txt v="h2" center>{errorText(error)}</Txt>
        <Gap />
        <Button label={t('final.home')} icon="home" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  if (!view) return <Loading />;

  const categoryName = view.round ? L(cats.find((c) => c.id === view.round!.categoryId)?.name) || view.round.categoryId : '';

  let body;
  if (view.phase === 'lobby') body = <Lobby view={view} act={act} onError={onError} />;
  else if (view.phase === 'question') body = <Play view={view} act={act} onError={onError} categoryName={categoryName} />;
  else if (view.phase === 'results') body = <Results view={view} act={act} onError={onError} categoryName={categoryName} categoryNameOf={(id) => L(cats.find((c) => c.id === id)?.name) || id} />;
  else body = <Final view={view} />;

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {body}
      {isLocalGame(id) ? null : <Social view={view} chat={chat} onError={onError} lift={view.phase === 'question' ? 0 : -4} />}
      {view.paused && view.phase !== 'finished' ? <PausedOverlay view={view} onResume={() => act({ type: 'resume' }).then((r) => { if (!r.ok) onError(r.error); })} /> : null}
      <Connection connected={connected} />
      {toast ? <Toast key={toast.id} text={toast.text} tone={toast.tone} onDone={() => setToast(null)} /> : null}
      {burst ? <PowerUp key={burst.key} burst={burst} onDone={() => setBurst(null)} /> : null}
      <Cast view={view} events={lastEvents} />
      {suspense ? <Suspense key={suspense.key} moment={suspense} onDone={() => {
        setSuspense(null);
        const held = heldToast.current;
        heldToast.current = null;
        if (held) show(held.text, held.tone);
        if (suspense.positive && view.me?.playerId === suspense.playerId) buzz('good');
      }} /> : null}
    </View>
  );
}

function describe(events: GameEvent[], view: LiveView, t: (k: string, v?: Record<string, string | number>) => string, L: (v: { en: string; ar?: string } | null | undefined) => string) {
  const p = people(view);
  const ev = (type: string) => events.find((e) => e.type === type) as (GameEvent & Record<string, any>) | undefined;
  const typed = ev('answer_submitted');
  if (typed) return { text: t('answer.toast', { name: p.name(typed.playerId), text: String(typed.text) }), tone: color.streak };
  const combo = ev('combo_11_12');
  if (combo) return { text: t('feed.combo', { name: p.name(combo.playerId) }), tone: color.gold };
  const reached = ev('target_reached');
  if (reached) return { text: t('game.targetReached', { names: p.list(reached.playerIds as string[]), n: view.targetScore }), tone: color.gold };
  const lost = ev('streak_failed');
  if (lost) return { text: t('feed.streakLost', { name: p.name(lost.playerId), n: lost.lostPoints }), tone: color.bad };
  const ok = ev('answer_confirmed');
  if (ok) {
    const slot = view.round?.slots.find((s) => s.rank === ok.rank);
    const mult = ok.multiplier > 1 ? ` ×${ok.multiplier}` : '';
    const pts = ok.points > 0 ? `+${ok.points}` : `${ok.points}`;
    return { text: `${t('feed.correct', { name: p.name(ok.playerId), rank: ok.rank, answer: L(slot?.text) })}  ${ltr(pts + mult)}`, tone: ok.points < 0 ? color.bad : color.good };
  }
  const bad = ev('answer_rejected');
  if (bad) return { text: t(bad.outcome === 'already_claimed' ? 'feed.claimed' : 'feed.wrong', { name: p.name(bad.playerId) }), tone: color.bad };
  const passed = ev('turn_passed');
  if (passed) return passed.points < 0
    ? { text: t('feed.passedCost', { name: p.name(passed.playerId) }), tone: color.bad }
    : { text: t('feed.passed', { name: p.name(passed.playerId) }), tone: color.streak };
  const zip = events.find((e) => e.type === 'card_activated' && e.card === 'zip') as (GameEvent & Record<string, any>) | undefined;
  if (zip) return { text: t('feed.zipped', { name: p.name(zip.playerId), target: p.name(zip.targetId) }), tone: color.text };
  if (ev('question_opened')) return { text: t('game.openPlayerHint'), tone: color.secondary };
  const timeUp = ev('time_up');
  if (timeUp) return { text: t('feed.timeUp', { name: p.name(timeUp.playerId) }), tone: color.bad };
  const skipped = ev('turn_skipped');
  if (skipped) return { text: t('feed.skipped', { name: p.name(skipped.playerId) }), tone: color.textDim };
  const removed = ev('player_removed');
  if (removed && view.phase !== 'lobby') return { text: t('remove.toast', { name: p.name(removed.playerId) }), tone: color.textDim };
  if (ev('card_activated')) return null; // shown as the full-screen power-up instead
  if (ev('attempt_voided')) return { text: t('feed.voided'), tone: color.warn };
  return null;
}

function Toast({ text, tone, onDone }: { text: string; tone: string; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const y = useRef(new Animated.Value(reduced ? 0 : -80)).current;
  useEffect(() => {
    const native = Platform.OS !== 'web';
    Animated.sequence([
      Animated.spring(y, { toValue: 0, friction: 7, useNativeDriver: native }),
      Animated.delay(2600),
      Animated.timing(y, { toValue: -120, duration: 300, useNativeDriver: native }),
    ]).start(onDone);
  }, [y, onDone]);
  return (
    <Animated.View pointerEvents="none" style={[styles.toast, { top: insets.top + space(2), borderColor: tone, transform: [{ translateY: y }] }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
      <Txt numberOfLines={2} style={{ flex: 1 }}>{text}</Txt>
    </Animated.View>
  );
}

function PausedOverlay({ view, onResume }: { view: LiveView; onResume: () => void }) {
  const { t } = useApp();
  return (
    <View style={styles.overlay}>
      <View style={styles.pauseCard}>
        <Feather name={view.hostOnline ? 'pause-circle' : 'wifi-off'} size={42} color={color.warn} />
        <Gap h={3} />
        <Txt v="title" center>{t('game.paused')}</Txt>
        <Txt dim center>{view.role === 'host' ? '' : view.hostOnline ? t('game.pausedHint') : t('game.waitingHost')}</Txt>
        {view.role === 'host' ? <><Gap h={4} /><Button label={t('game.resume')} icon="play" onPress={onResume} /></> : null}
      </View>
    </View>
  );
}

/**
 * Connection to the game lost: after a moment (short blips stay silent) a clear bar at the top says
 * the app is reconnecting and that the seat and points are kept; when it is back, "Back in the game"
 * shows for two seconds.
 */
function Connection({ connected }: { connected: boolean }) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<'ok' | 'lost' | 'back'>('ok');
  const shown = useRef(false);
  useEffect(() => {
    if (!connected) {
      const id = setTimeout(() => { shown.current = true; setState('lost'); }, 1500);
      return () => clearTimeout(id);
    }
    if (!shown.current) return;
    shown.current = false;
    setState('back');
    const id = setTimeout(() => setState('ok'), 2000);
    return () => clearTimeout(id);
  }, [connected]);
  if (state === 'ok') return null;
  const lost = state === 'lost';
  const bg = lost ? color.warn : color.good;
  return (
    <View pointerEvents="none" style={[styles.offline, { top: insets.top + 8, backgroundColor: bg }]} accessibilityLiveRegion="polite">
      <Feather name={lost ? 'wifi-off' : 'check'} size={18} color={inkOn(bg)} />
      <View style={{ flexShrink: 1 }}>
        <Txt v="small" color={inkOn(bg)} style={{ fontWeight: '800' }}>{lost ? t('connection.lost') : t('connection.back')}</Txt>
        {lost ? <Txt v="small" color={inkOn(bg)} style={{ fontSize: 12 }}>{t('connection.kept')}</Txt> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: { position: 'absolute', left: space(4), right: space(4), maxWidth: 560, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3.5), borderRadius: radius.lg, backgroundColor: color.bgRaised, borderWidth: 1.5, shadowColor: '#193B2A', shadowOpacity: 0.18, shadowRadius: 20, elevation: 8 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#F5FAF6EE', alignItems: 'center', justifyContent: 'center', padding: space(6) },
  pauseCard: { width: '100%', maxWidth: 380, alignItems: 'center', padding: space(6), borderRadius: radius.xl, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  offline: { position: 'absolute', alignSelf: 'center', zIndex: 60, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, maxWidth: 420, borderRadius: radius.lg, backgroundColor: color.warn },
});
