import type { GameEvent } from '@outrank/shared';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { Category } from '../api';
import { useApp, useLocalized } from '../app-context';
import { joinLink } from '../config';
import { Icon } from '../icons';
import { loadCategories } from '../offline';
import { catStyle, color, radius, rankPalette, space } from '../theme';
import { Avatar, Confetti, Ladder, ltr, Pop, QR, Txt } from '../ui';
import type { LiveView } from '../useGame';
import { useSecondsLeft, timeTint } from './Countdown';
import { people } from './helpers';
import { has3D, Icon3D, type Icon3DName } from '../icons3d';
import Svg, { Circle } from 'react-native-svg';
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
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', gap: 36 * k, paddingVertical: 40 * k, paddingHorizontal: 48 * k }}>
      <View style={{ flex: wide ? 1 : undefined, minWidth: 0 }}><TvQuestion view={view} k={k} categoryName={categoryName} /></View>
      <View style={{ width: wide ? 400 * k : undefined, gap: 16 * k }}>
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
  const found = r.slots.filter((x) => x.claimedBy).map((x) => x.rank);
  const column = (slots: typeof r.slots) => (
    <View style={{ flex: 1, minWidth: 0, gap: 10 * k }}>
      {slots.map((s) => {
        const claimed = !!s.claimedBy;
        const pal = rankPalette(s.rank);
        const special = s.rank >= 10;
        const solid = claimed || special || r.finished;
        const text = s.text ? L(s.text) : null;
        return (
          <View key={s.rank} style={[styles.slot, { height: 64 * k, borderRadius: 18 * k, paddingHorizontal: 16 * k, gap: 14 * k },
            claimed ? { backgroundColor: special ? pal.soft : color.tint, borderColor: special ? pal.line : color.surface2 } : special ? { backgroundColor: pal.wash, borderColor: pal.line } : null]}>
            <View>
              <View style={[{ width: 40 * k, height: 40 * k, borderRadius: 12 * k, alignItems: 'center', justifyContent: 'center' },
                solid ? { backgroundColor: pal.base, borderBottomWidth: 3, borderBottomColor: pal.deep } : { backgroundColor: color.tint, borderWidth: 1.5, borderColor: color.surface2 }]}>
                <Txt v="number" color={solid ? pal.ink : color.accentDeep} style={{ fontSize: 18 * k, lineHeight: 22 * k }}>{s.rank}</Txt>
              </View>
              {claimed ? <View style={{ position: 'absolute', bottom: -5, end: -6, borderRadius: 20, borderWidth: 2, borderColor: color.surface }}><Avatar name={p.name(s.claimedBy)} tint={p.tint(s.claimedBy!)} emoji={p.emoji(s.claimedBy)} size={24 * k} /></View> : null}
            </View>
            {text ? (
              <Pop trigger={s.claimedBy} style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1} color={claimed ? color.text : color.textDim} style={{ fontSize: 22 * k, lineHeight: 28 * k, fontWeight: '700' }}>{text}</Txt>
                {s.valueNote && claimed ? <Txt v="small" dim numberOfLines={1} style={{ fontSize: 15 * k, lineHeight: 19 * k }}>{ltr(s.valueNote)}</Txt> : null}
              </Pop>
            ) : <Txt v="number" style={{ flex: 1, fontSize: 28 * k, lineHeight: 34 * k }} color={color.textFaint}>?</Txt>}
            <Txt v="number" color={pal.points} style={{ fontSize: 22 * k, lineHeight: 26 * k }}>{ltr(s.points > 0 ? `+${s.points}` : `${s.points}`.replace('-', '−'))}</Txt>
          </View>
        );
      })}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: 10 * k, alignItems: 'center', flexWrap: 'wrap' }}>
        <View style={[styles.tag, { backgroundColor: color.text, height: 34 * k }]}>
          {has3D(r.categoryId) ? <Icon3D name={r.categoryId as Icon3DName} size={22 * k} /> : <Icon name={st.icon} size={18 * k} color="#FFFFFF" />}
          <Txt v="small" color="#FFFFFF" style={{ fontSize: 16 * k, fontWeight: '700' }}>{categoryName}</Txt>
        </View>
        <View style={[styles.tag, { backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line, height: 34 * k }]}>
          <Txt v="small" style={{ fontSize: 16 * k, fontWeight: '700' }}>{r.isTiebreak ? t('game.tiebreak') : t('game.question', { n: r.number })}</Txt>
        </View>
        {r.open ? <View style={[styles.tag, { backgroundColor: color.secondary, height: 34 * k }]}><Txt v="small" color="#FFFFFF" style={{ fontSize: 16 * k, fontWeight: '700' }}>{t('game.openTitle')}</Txt></View> : null}
        <View style={{ marginStart: 'auto', flexDirection: 'row', alignItems: 'center', gap: 10 * k }}>
          <Ladder found={found} height={30 * k} />
          <Txt v="small" color={color.accentDeep} style={{ fontSize: 18 * k, fontWeight: '700' }}>{t('game.foundOf', { n: found.length })}</Txt>
        </View>
      </View>
      <Txt v="hero" numberOfLines={2} style={{ fontSize: 50 * k, lineHeight: 60 * k, marginTop: 16 * k, marginBottom: 22 * k }}>{L(r.title)}</Txt>
      <View style={{ flexDirection: 'row', gap: 14 * k }}>
        {column(r.slots.slice(0, 6))}
        {column(r.slots.slice(6))}
      </View>
    </View>
  );
}

/** Whose turn it is, big, inside a countdown ring; who is next. */
function TvTurn({ view, k }: { view: LiveView; k: number }) {
  const { t } = useApp();
  const p = people(view);
  const r = view.round!;
  const secs = useSecondsLeft(view);
  const current = r.finished ? null : r.turn?.playerId ?? null;
  const total = view.timer ? Math.max(1, Math.ceil(view.timer.totalMs / 1000)) : 1;
  const frac = secs === null ? 1 : Math.max(0, Math.min(1, secs / total));
  const D = 150 * k, R = 62 * k, C = 2 * Math.PI * R;
  const arc = r.turn?.awaitingStreakDecision ? color.streak : secs !== null && secs <= 5 ? color.bad : color.accent;
  return (
    <View style={[styles.card, { padding: 24 * k, borderRadius: radius.lg * k }]}>
      {view.phase === 'results' ? (
        <Txt v="title" center style={{ fontSize: 30 * k, lineHeight: 38 * k }}>{t('reveal.title')}</Txt>
      ) : r.open ? (
        <>
          <Icon3D name="handshake" size={56 * k} style={{ alignSelf: 'center' }} />
          <Txt v="title" center style={{ fontSize: 30 * k, lineHeight: 38 * k, marginTop: 8 * k }}>{t('game.openPlayerHint')}</Txt>
        </>
      ) : current ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 * k }}>
          <View style={{ width: D, height: D, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={D} height={D} style={StyleSheet.absoluteFill}>
              <Circle cx={D / 2} cy={D / 2} r={R} fill="none" stroke={color.sunk} strokeWidth={12 * k} />
              <Circle cx={D / 2} cy={D / 2} r={R} fill="none" stroke={arc} strokeWidth={12 * k} strokeLinecap="round" strokeDasharray={`${Math.max(0.01, frac * C)} ${C}`} transform={`rotate(-90 ${D / 2} ${D / 2})`} />
            </Svg>
            <Txt v="number" color={secs !== null && secs <= 5 ? color.bad : color.accent} style={{ fontSize: 60 * k, lineHeight: 66 * k }}>{secs ?? '–'}</Txt>
            <Txt v="small" dim style={{ fontSize: 15 * k, fontWeight: '600' }}>{t('tv.seconds')}</Txt>
          </View>
          <View style={{ flex: 1, gap: 6 * k }}>
            <Txt dim style={{ fontSize: 18 * k, fontWeight: '600' }}>{t('game.turnOf')}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * k }}>
              <Avatar name={p.name(current)} tint={p.tint(current)} emoji={p.emoji(current)} size={52 * k} ring={color.accent} />
              <Txt v="hero" numberOfLines={1} style={{ flexShrink: 1, fontSize: 48 * k, lineHeight: 58 * k }}>{p.name(current)}</Txt>
            </View>
            {r.nextPlayerId ? <Txt dim style={{ fontSize: 16 * k, fontWeight: '600' }}>{t('game.next', { name: p.name(r.nextPlayerId) })}</Txt> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** The race to the target: a bar per player, a crown for the leader. */
function TvScores({ view, k }: { view: LiveView; k: number }) {
  const { t } = useApp();
  const p = people(view);
  const target = Math.max(1, view.targetScore);
  return (
    <View style={[styles.card, { flex: 1, padding: 24 * k, borderRadius: radius.lg * k }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 * k }}>
        <Txt v="h2" style={{ fontSize: 22 * k, lineHeight: 28 * k }}>{t('tv.ranking')}</Txt>
        <View style={[styles.tag, { backgroundColor: color.tint, height: 30 * k }]}><Txt v="small" color={color.accentDeep} style={{ fontSize: 14 * k, fontWeight: '700' }}>{t('game.firstTo', { n: view.targetScore })}</Txt></View>
      </View>
      <View style={{ gap: 16 * k }}>
        {view.leaderboard.slice(0, 8).map((r, i) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * k }}>
            <Txt v="number" color={color.textDim} style={{ width: 18 * k, fontSize: 18 * k }}>{i + 1}</Txt>
            <Avatar name={r.name} tint={p.tint(r.id)} emoji={p.emoji(r.id)} size={34 * k} />
            <View style={{ flex: 1, gap: 5 * k }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * k, flexShrink: 1 }}>
                  <Txt numberOfLines={1} style={{ fontSize: 18 * k, lineHeight: 24 * k, fontWeight: '700', flexShrink: 1 }}>{r.name}</Txt>
                  {i === 0 && r.score > 0 ? <Icon3D name="crown" size={22 * k} /> : null}
                </View>
                <Txt v="number" style={{ fontSize: 20 * k, lineHeight: 24 * k }}>{r.score}</Txt>
              </View>
              <View style={{ height: 8 * k, borderRadius: 4 * k, backgroundColor: color.sunk, overflow: 'hidden', direction: 'ltr' }}>
                <View style={{ width: `${Math.max(0, Math.min(100, (r.score / target) * 100))}%`, height: '100%', borderRadius: 4 * k, backgroundColor: i === 0 ? color.gold : color.secondary }} />
              </View>
            </View>
          </View>
        ))}
      </View>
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
  slot: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  rank: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: color.surface2 },
  card: { backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft, shadowColor: '#11301F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  timer: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: 3 },
  mute: { position: 'absolute', bottom: space(3), right: space(3), width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
});
