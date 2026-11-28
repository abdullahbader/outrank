import type { GameEvent } from '@outrank/shared';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { Category } from '../api';
import { useApp, useLocalized } from '../app-context';
import { joinLink } from '../config';
import { Icon } from '../icons';
import { loadCategories } from '../offline';
import { catStyle, color, inkOn, radius, rankColor, space } from '../theme';
import { Avatar, Confetti, ltr, Pop, Pulse, QR, Txt } from '../ui';
import type { LiveView } from '../useGame';
import { useSecondsLeft, timeTint } from './Countdown';
import { people, turnStates } from './helpers';
import { playMoments, readMoments } from './moments';
import { PowerUp, type Burst } from './PowerUp';
import { Reveal } from './Reveal';
import { isSoundOn, useCountdownSound, useSoundSetting } from './sound';
import { startSuspense, Suspense, type SuspenseMoment } from './Suspense';

/**
 * What the TV shows: the question, the answers found so far (never the hidden ones), whose turn it
 * is with the countdown, the seats and the scores. Big moments play full-screen, and the TV is the
 * room's speaker (the host's phone goes quiet while it is on).
 */
export function TvScreen({ view, events, size, silent = false }: { view: LiveView; events: { id: number; events: GameEvent[] }; size?: { width: number; height: number }; silent?: boolean }) {
  const { t } = useApp();
  const L = useLocalized();
  const sound = useSoundSetting();
  const win = useWindowDimensions();
  const { width, height } = size ?? win; // a cast screen has its own size
  const wide = width > height;
  const k = Math.max(1, Math.min(width / 1280, height / 720) * 1.15); // scale everything with the screen
  const [cats, setCats] = useState<Category[]>([]);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [suspense, setSuspense] = useState<SuspenseMoment | null>(null);
  const burstKey = useRef(0);
  useEffect(() => { loadCategories().then(setCats); }, []);
  useCountdownSound(view, !silent && sound.on && view.phase === 'question', true);

  useEffect(() => {
    if (!events.events.length) return;
    const m = readMoments(events.events, view);
    playMoments(m, () => !silent && isSoundOn());
    if (m.burst) { burstKey.current += 1; setBurst({ key: burstKey.current, card: m.burst.card, name: m.burst.name, mult: m.burst.mult }); }
    if (m.high) { startSuspense(); setSuspense({ key: events.id, ...m.high }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events.id]);

  const categoryName = view.round ? L(cats.find((c) => c.id === view.round!.categoryId)?.name) || view.round.categoryId : '';

  let body;
  if (view.phase === 'lobby') body = <TvLobby view={view} k={k} />;
  else if (view.phase === 'finished') body = <TvFinal view={view} k={k} />;
  else body = (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', gap: space(5) * k, padding: space(6) * k }}>
      <View style={{ flex: wide ? 1.7 : undefined }}><TvQuestion view={view} k={k} categoryName={categoryName} /></View>
      <View style={{ flex: 1, gap: space(4) * k }}>
        <TvTurn view={view} k={k} />
        <TvScores view={view} k={k} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {body}
      {view.phase === 'results' ? <Reveal view={view} big loud={!silent && sound.on} /> : null}
      {burst ? <PowerUp key={burst.key} burst={burst} big onDone={() => setBurst(null)} /> : null}
      {suspense ? <Suspense key={suspense.key} moment={suspense} big onDone={() => setSuspense(null)} /> : null}
      {silent ? null : <Pressable onPress={sound.toggle} accessibilityRole="button" accessibilityLabel={sound.on ? t('game.soundOff') : t('game.soundOn')} style={styles.mute}>
        <Icon name={sound.on ? 'volume-high' : 'volume-off'} size={22} color={sound.on ? color.accent : color.textFaint} />
      </Pressable>}
    </View>
  );
}

function TvQuestion({ view, k, categoryName }: { view: LiveView; k: number; categoryName: string }) {
  const { t } = useApp();
  const L = useLocalized();
  const p = people(view);
  const r = view.round!;
  const st = catStyle(r.categoryId);
  const column = (slots: typeof r.slots) => (
    <View style={{ flex: 1, gap: space(2) * k }}>
      {slots.map((s) => {
        const claimed = !!s.claimedBy;
        const tint = rankColor(s.rank);
        const text = s.text ? L(s.text) : null;
        return (
          <View key={s.rank} style={[styles.slot, { minHeight: 58 * k, borderRadius: radius.md * k, paddingHorizontal: space(3) * k }, claimed ? { backgroundColor: tint + '22', borderColor: tint } : null]}>
            <View style={[styles.rank, { width: 38 * k, height: 38 * k, borderRadius: 19 * k, backgroundColor: claimed || r.finished ? tint : 'transparent', borderColor: tint }]}>
              <Txt v="number" color={claimed || r.finished ? inkOn(tint) : tint} style={{ fontSize: 18 * k, lineHeight: 22 * k }}>{s.rank}</Txt>
            </View>
            {text ? (
              <Pop trigger={s.claimedBy} style={{ flex: 1 }}>
                <Txt numberOfLines={1} color={claimed ? color.text : color.textDim} style={{ fontSize: 22 * k, lineHeight: 28 * k }}>{text}</Txt>
              </Pop>
            ) : <Txt style={{ flex: 1, fontSize: 22 * k, lineHeight: 28 * k, letterSpacing: 6 }} color={color.textFaint}>?</Txt>}
            {claimed ? <Avatar name={p.name(s.claimedBy)} tint={p.tint(s.claimedBy!)} emoji={p.emoji(s.claimedBy)} size={34 * k} /> : null}
            <Txt v="number" color={tint} style={{ fontSize: 18 * k, lineHeight: 22 * k }}>{ltr(s.points > 0 ? `+${s.points}` : `${s.points}`)}</Txt>
          </View>
        );
      })}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: space(2) * k, alignItems: 'center', flexWrap: 'wrap' }}>
        <View style={[styles.tag, { backgroundColor: st.tint }]}><Txt v="label" color="#FFFFFF" style={{ fontSize: 14 * k }}>{categoryName}</Txt></View>
        <View style={styles.tag}><Txt v="label" style={{ fontSize: 14 * k }}>{r.isTiebreak ? t('game.tiebreak') : t('game.question', { n: r.number })}</Txt></View>
        {r.open ? <View style={[styles.tag, { backgroundColor: color.secondary }]}><Txt v="label" color="#FFFFFF" style={{ fontSize: 14 * k }}>{t('game.openTitle')}</Txt></View> : null}
      </View>
      <Txt v="hero" style={{ fontSize: 44 * k, lineHeight: 52 * k, marginTop: space(3) * k }} numberOfLines={3}>{L(r.title)}</Txt>
      {r.rankingBasis ? <Txt dim numberOfLines={2} style={{ fontSize: 18 * k, lineHeight: 24 * k, marginTop: space(1) * k }}>{L(r.rankingBasis)}</Txt> : null}
      <View style={{ flexDirection: 'row', gap: space(3) * k, marginTop: space(5) * k }}>
        {column(r.slots.slice(0, 6))}
        {column(r.slots.slice(6))}
      </View>
    </View>
  );
}

/** Whose turn it is, big, with the countdown, then the seats round the table. */
function TvTurn({ view, k }: { view: LiveView; k: number }) {
  const { t } = useApp();
  const p = people(view);
  const r = view.round!;
  const secs = useSecondsLeft(view);
  const states = turnStates(view);
  const current = r.turn?.playerId ?? null;
  return (
    <View style={[styles.card, { padding: space(5) * k, borderRadius: radius.xl * k }]}>
      {view.phase === 'results' ? (
        <Txt v="title" center style={{ fontSize: 30 * k, lineHeight: 38 * k }}>{t('reveal.title')}</Txt>
      ) : r.open ? (
        <>
          <Txt v="label" center color={color.secondary} style={{ fontSize: 16 * k }}>{t('game.openTitle')}</Txt>
          <Txt v="title" center style={{ fontSize: 32 * k, lineHeight: 40 * k, marginTop: space(2) * k }}>{t('game.openPlayerHint')}</Txt>
        </>
      ) : current ? (
        <View style={{ alignItems: 'center' }}>
          <Txt v="label" faint style={{ fontSize: 16 * k }}>{t('game.turnOf')}</Txt>
          <Pulse active style={{ marginTop: space(3) * k }}>
            <Avatar name={p.name(current)} tint={p.tint(current)} emoji={p.emoji(current)} size={120 * k} ring={color.gold} />
          </Pulse>
          <Txt v="hero" center style={{ fontSize: 46 * k, lineHeight: 54 * k, marginTop: space(3) * k }}>{p.name(current)}</Txt>
          {secs !== null ? (
            <View style={[styles.timer, { borderColor: timeTint(secs), paddingHorizontal: space(5) * k, marginTop: space(3) * k }]}>
              <Icon name="timer-outline" size={30 * k} color={timeTint(secs)} />
              <Txt v="number" color={timeTint(secs)} style={{ fontSize: 40 * k, lineHeight: 48 * k }}>{secs}</Txt>
            </View>
          ) : null}
          {r.turn?.awaitingStreakDecision ? <Txt dim center style={{ fontSize: 18 * k, marginTop: space(2) * k }}>{t('game.streakInCircle')}</Txt> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(3) * k, marginTop: space(5) * k }}>
        {states.map((s) => {
          const zipped = r.zipped?.includes(s.id);
          const ring = s.status === 'current' ? color.gold : s.status === 'scored' ? color.good : s.status === 'missed' ? color.bad : undefined;
          return (
            <View key={s.id} style={{ alignItems: 'center', width: 76 * k, opacity: zipped ? 0.4 : 1 }}>
              <Avatar name={p.name(s.id)} tint={p.tint(s.id)} emoji={p.emoji(s.id)} size={48 * k} ring={ring} />
              <Txt v="small" numberOfLines={1} style={{ fontSize: 14 * k, marginTop: 4 }}>{zipped ? '🤐 ' : ''}{p.name(s.id)}</Txt>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function TvScores({ view, k }: { view: LiveView; k: number }) {
  const { t } = useApp();
  const p = people(view);
  return (
    <View style={[styles.card, { flex: 1, padding: space(4) * k, borderRadius: radius.xl * k }]}>
      <Txt v="label" faint style={{ fontSize: 16 * k, marginBottom: space(2) * k }}>{t('game.leaderboard')} · {t('tv.target', { n: view.targetScore })}</Txt>
      {view.leaderboard.slice(0, 8).map((r, i) => (
        <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) * k, paddingVertical: space(1.5) * k }}>
          <Txt v="number" faint style={{ width: 28 * k, fontSize: 20 * k }}>{i + 1}</Txt>
          <Avatar name={r.name} tint={p.tint(r.id)} emoji={p.emoji(r.id)} size={36 * k} />
          <Txt numberOfLines={1} style={{ flex: 1, fontSize: 22 * k, lineHeight: 28 * k }}>{r.name}</Txt>
          <Txt v="number" color={i === 0 ? color.gold : color.text} style={{ fontSize: 26 * k, lineHeight: 32 * k }}>{r.score}</Txt>
        </View>
      ))}
    </View>
  );
}

function TvLobby({ view, k }: { view: LiveView; k: number }) {
  const { t } = useApp();
  const p = people(view);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(6) * k }}>
      <Txt v="hero" center style={{ fontSize: 56 * k, lineHeight: 66 * k }}>{t('tv.getReady')}</Txt>
      {view.code && !view.hostOnly ? (
        <View style={{ alignItems: 'center', marginTop: space(5) * k }}>
          <Txt dim style={{ fontSize: 22 * k }}>{t('tv.joinWith')}</Txt>
          <Txt v="hero" style={{ fontSize: 72 * k, lineHeight: 84 * k, letterSpacing: 12 }}>{ltr(view.code)}</Txt>
          <View style={{ marginTop: space(3) * k, padding: space(3) * k, backgroundColor: '#FFFFFF', borderRadius: radius.lg }}><QR value={joinLink(view.code)} size={200 * k} /></View>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(4) * k, marginTop: space(6) * k, maxWidth: 1100 * k }}>
        {view.players.map((pl) => (
          <View key={pl.id} style={{ alignItems: 'center', width: 110 * k }}>
            <Avatar name={pl.name} tint={p.tint(pl.id)} emoji={p.emoji(pl.id)} size={84 * k} />
            <Txt numberOfLines={1} style={{ fontSize: 20 * k, marginTop: space(2) * k }}>{pl.name}</Txt>
          </View>
        ))}
      </View>
      <Txt dim style={{ fontSize: 20 * k, marginTop: space(6) * k }}>{t('tv.waitingStart')}</Txt>
    </View>
  );
}

function TvFinal({ view, k }: { view: LiveView; k: number }) {
  const { t } = useApp();
  const p = people(view);
  const s = view.summary;
  const winners = s?.players.filter((x) => x.won) ?? [];
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(6) * k }}>
      <Txt v="label" color={color.gold} style={{ fontSize: 22 * k }}>{winners.length > 1 ? t('final.sharedWin') : t('final.winner')}</Txt>
      <View style={{ flexDirection: 'row', gap: space(5) * k, marginTop: space(4) * k }}>
        {winners.map((w) => (
          <View key={w.id} style={{ alignItems: 'center' }}>
            <Avatar name={w.name} tint={p.tint(w.id)} emoji={p.emoji(w.id)} size={160 * k} ring={color.gold} />
            <Txt v="hero" style={{ fontSize: 56 * k, lineHeight: 66 * k, marginTop: space(3) * k }}>{w.name}</Txt>
            <Txt v="title" color={color.gold} style={{ fontSize: 40 * k, lineHeight: 48 * k }}>{w.score}</Txt>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space(5) * k, marginTop: space(6) * k }}>
        {(s?.players ?? []).filter((x) => !x.won).slice(0, 8).map((pl) => (
          <View key={pl.id} style={{ alignItems: 'center' }}>
            <Txt v="number" faint style={{ fontSize: 20 * k }}>{pl.position}</Txt>
            <Avatar name={pl.name} tint={p.tint(pl.id)} emoji={p.emoji(pl.id)} size={64 * k} />
            <Txt style={{ fontSize: 20 * k, marginTop: 4 }}>{pl.name}</Txt>
            <Txt v="number" style={{ fontSize: 22 * k }}>{pl.score}</Txt>
          </View>
        ))}
      </View>
      {winners.length ? <Confetti count={90} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flexDirection: 'row', alignItems: 'center', gap: space(3), backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line },
  rank: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.pill, backgroundColor: color.surface2 },
  card: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  timer: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: 3 },
  mute: { position: 'absolute', bottom: space(3), right: space(3), width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
});
