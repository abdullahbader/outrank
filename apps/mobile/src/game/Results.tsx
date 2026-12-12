import { MicPermissionPill, VoiceButton } from './Voice';
import { ChatButton } from './Social';
import { useRouter } from 'expo-router';
import { api, ApiError } from '../api';
import { recoveryKey } from '../app-context';
import { isLocalGame, rematchLocal } from '../offline';
import { storage } from '../storage';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Icon as Feather } from '../icons';
import { has3D, type Icon3DName } from '../icons3d';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useLocalized } from '../app-context';
import { catStyle, color, radius, shadow, space } from '../theme';
import { Avatar, Banner, Button, Card, Confetti, FadeIn, Gap, IconButton, ltr, Pop, Row, Txt } from '../ui';
import type { ActResult, ActionInput, LiveView } from '../useGame';
import { Board } from './Board';
import { CountdownPill } from './Countdown';
import { Icon3D } from '../icons3d';
import { people } from './helpers';
import { LeaderTable } from './Leaderboard';
import { Reveal } from './Reveal';
import { AnswerFeed, QuestionHeader } from './Play';

type Act = (a: ActionInput) => Promise<ActResult>;

/** End of a question: the full ranking, points per player, who starts next (brief §10H). */
export function Results({ view, act, onError, categoryName, categoryNameOf }: { view: LiveView; act: Act; onError: (c: string) => void; categoryName: string; categoryNameOf?: (id: string) => string }) {
  const { t } = useApp();
  const L = useLocalized();
  const insets = useSafeAreaInsets();
  const p = people(view);
  const host = view.role === 'host';
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false); // host: the "choose from the list" page is open
  const r = view.round!;
  const canPick = host && view.nextStep === 'next_question' && !!view.nextChoices?.length;
  const [peek, setPeek] = useState(false); // host tapped the blurred question to look at it
  useEffect(() => { setPicking(false); setPeek(false); }, [view.round?.index]);
  // Host, deciding how the next question is chosen: the finished question fades into the background.
  const blurred = canPick && !peek;
  const hold = (open: boolean) => { act({ type: 'choose_next', open }).then((x) => { if (!x.ok) onError(x.error); }); };
  const openList = () => { setPicking(true); if (!view.choosingNext) hold(true); };
  const closeList = () => { setPicking(false); if (view.choosingNext) hold(false); };

  const deltas = view.players.map((pl) => {
    const mine = r.attempts.filter((a) => a.playerId === pl.id && !a.voided);
    const pts = mine.filter((a) => a.outcome === 'correct' && !a.cancelledByStreak).reduce((n, a) => n + a.points, 0);
    return { id: pl.id, played: mine.length > 0, pts, cards: mine.filter((a) => a.usedWild || a.usedStreak) };
  }).filter((d) => d.played).sort((a, b) => b.pts - a.pts);

  const next = async (questionId?: string) => {
    setBusy(true);
    const res = await act(questionId ? { type: 'next_question', questionId } : { type: 'next_question' });
    setBusy(false);
    if (!res.ok) onError(res.error);
  };

  const label = view.nextStep === 'finished' ? t('results.toFinal') : view.nextStep === 'tiebreak' ? t('results.toTiebreak') : t('results.nextQuestion');

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <View style={{ flex: 1 }}>
      <ScrollView style={blurred ? styles2.blurred : null} scrollEnabled={!blurred} contentContainerStyle={{ padding: space(4), paddingTop: insets.top + space(3), paddingBottom: space(20) }}>
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <QuestionHeader view={view} categoryName={categoryName} />
          <Gap h={4} />
          {view.nextStep === 'tiebreak' ? <Banner tone="warn" icon="users" text={t('results.tieNotice', { names: p.list(view.tiedPlayerIds) })} /> : null}
          {view.nextStep === 'finished' ? <Banner tone="good" icon="flag" text={t('results.gameOver')} /> : null}
          {view.nextStep === 'next_question' && view.nextStarter ? <Banner tone="info" icon="arrow-right-circle" text={t('results.nextStarter', { name: p.name(view.nextStarter) })} /> : null}
          {view.nextStep === 'tiebreak' && view.nextStarter ? <><Gap h={2} /><Banner tone="info" icon="arrow-right-circle" text={t('results.nextStarter', { name: p.name(view.nextStarter) })} /></> : null}
          <Gap h={4} />

          <Txt v="label" faint>{t('results.thisQuestion')}</Txt>
          <Gap h={2} />
          <Card style={{ padding: space(3) }}>
            {deltas.map((d) => (
              <Row key={d.id} gap={3} style={{ paddingVertical: space(1.5) }}>
                <Avatar name={p.name(d.id)} tint={p.tint(d.id)} emoji={p.emoji(d.id)} size={28} />
                <Txt style={{ flex: 1 }} numberOfLines={1}>{p.name(d.id)}</Txt>
                {d.cards.some((a) => a.usedWild) ? <Txt v="small" color={color.wild}>{t('cards.wild')}</Txt> : null}
                {d.cards.some((a) => a.usedStreak) ? <Txt v="small" color={color.streak}>{t('cards.streak')}</Txt> : null}
                <Pop trigger={d.pts}><Txt v="number" color={d.pts > 0 ? color.good : d.pts < 0 ? color.bad : color.textDim}>{ltr(d.pts > 0 ? `+${d.pts}` : d.pts)}</Txt></Pop>
              </Row>
            ))}
          </Card>

          <Gap h={5} />
          <Txt v="label" faint>{t('results.title')}</Txt>
          <Gap h={2} />
          <Board view={view} />
          {r.explanation ? <><Gap h={3} /><Txt v="small" dim>{L(r.explanation)}</Txt></> : null}
          <Gap h={5} />
          {host ? <AnswerFeed view={view} run={(a) => { act(a).then((x) => { if (!x.ok) onError(x.error); }); }} /> : null}
          <Gap h={5} />
          <Txt v="label" faint>{t('game.leaderboard')}</Txt>
          <LeaderTable view={view} />
        </View>
      </ScrollView>
      {blurred ? (
        <Pressable onPress={() => setPeek(true)} accessibilityRole="button" accessibilityLabel={t('results.seeResults')} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={styles2.peekPill}>
            <Feather name="eye" size={16} color={color.text} />
            <Txt style={{ fontWeight: '700', fontSize: 14 }}>{t('results.seeResults')}</Txt>
          </View>
        </Pressable>
      ) : null}
      </View>
      <View style={{ paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: insets.bottom + space(3), backgroundColor: color.bgRaised, borderTopWidth: 1, borderTopColor: color.line }}>
        {view.timer?.kind === 'next' ? (
          <Row gap={2} style={{ justifyContent: 'center', marginBottom: space(2) }}>
            <Txt v="small" dim>{view.nextStep === 'finished' ? t('results.finalIn') : t('results.nextIn')}</Txt>
            <CountdownPill view={view} kind="next" />
          </Row>
        ) : null}
        {canPick ? (
          <>
          <Txt v="h2" center style={{ fontSize: 18, lineHeight: 24, marginBottom: space(2.5) }}>{t('results.whatNext')}</Txt>
          <Row gap={2}>
            <Button label={t('results.randomNext')} icon="shuffle" size="lg" style={{ flex: 1 }} busy={busy} disabled={view.paused} onPress={() => next()} />
            <Button label={t('results.pickFromList')} icon="list" size="lg" kind="secondary" style={{ flex: 1 }} disabled={busy || view.paused} onPress={openList} />
          </Row>
          </>
        ) : host
          ? <Button label={label} icon={view.nextStep === 'finished' ? 'award' : 'arrow-right'} size="lg" kind={view.nextStep === 'finished' ? 'gold' : 'primary'} busy={busy} disabled={view.paused} onPress={() => next()} />
          : <Txt center dim>{t('results.waitHost')}</Txt>}
      </View>
      <MicPermissionPill view={view} bottom={insets.bottom + (canPick ? 150 : 110)} />
      {picking && canPick ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color.bg }]}>
          <Row gap={3} style={{ paddingHorizontal: space(4), paddingTop: insets.top + space(3), paddingBottom: space(3), borderBottomWidth: 1, borderBottomColor: color.line, backgroundColor: color.bgRaised }}>
            <IconButton icon="x" label={t('common.back')} onPress={closeList} />
            <View style={{ flex: 1 }}>
              <Txt v="h2" style={{ fontSize: 18, lineHeight: 23 }}>{t('results.chooseNext')}</Txt>
              {view.choosingNext ? <Txt v="small" dim style={{ fontSize: 12 }}>{t('results.countdownStopped')}</Txt> : null}
            </View>
          </Row>
          <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: insets.bottom + space(8) }}>
            <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
              <NextPicker view={view} busy={busy || view.paused} onPick={(id) => next(id)} onMore={() => { if (!view.choosingNext) hold(true); }} categoryNameOf={categoryNameOf ?? ((id) => id)} />
            </View>
          </ScrollView>
        </View>
      ) : null}
      <Reveal view={view} />
    </View>
  );
}

/**
 * Host, between questions, on its own page ("Choose from list"): every question still to come in the
 * game's categories. Chips at the top filter by category; tap a question to start it.
 */
function NextPicker({ view, busy, onPick, onMore, categoryNameOf }: {
  view: LiveView; busy: boolean; onPick: (id: string) => void; onMore: () => void; categoryNameOf: (id: string) => string;
}) {
  const { t } = useApp();
  const L = useLocalized();
  const [cat, setCat] = useState<string | null>(null); // null = all categories
  const all = view.nextChoices ?? [];
  // Categories in the order their next question comes, with how many questions each has left.
  const cats = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of all) m.set(c.categoryId, (m.get(c.categoryId) ?? 0) + 1);
    return [...m.entries()];
  }, [all]);
  const list = cat ? all.filter((c) => c.categoryId === cat) : all;
  const upNext = all[0]?.id;
  useEffect(() => { setCat(null); }, [view.round?.index]);
  const choose = (c: string | null) => { setCat(c); onMore(); };
  const chip = (id: string | null, label: string, n: number) => {
    const on = cat === id;
    const tint = id ? catStyle(id).tint : color.accent;
    return (
      <Pressable key={id ?? 'all'} onPress={() => choose(id)} accessibilityRole="button" accessibilityState={{ selected: on }}
        style={[styles2.chip, { borderColor: on ? tint : color.line, backgroundColor: on ? tint : color.surface }]}>
        <Txt v="small" color={on ? '#FFFFFF' : color.text} style={{ fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>{label}</Txt>
        <Txt v="small" color={on ? '#FFFFFF' : color.textDim} style={{ fontSize: 11.5, fontWeight: '700' }}>{ltr(String(n))}</Txt>
      </Pressable>
    );
  };
  return (
    <View>
      <View style={styles2.chips}>
        {chip(null, t('results.allCategories'), all.length)}
        {cats.map(([id, n]) => chip(id, categoryNameOf(id), n))}
      </View>
      <Gap h={3} />
      <View style={{ gap: space(2) }}>
        {list.map((q) => {
          const st = catStyle(q.categoryId);
          const isNext = q.id === upNext && !view.choosingNext;
          return (
            <Pressable key={q.id} disabled={busy} onPress={() => onPick(q.id)} accessibilityRole="button" accessibilityLabel={`${categoryNameOf(q.categoryId)}: ${L(q.title)}`}
              style={({ pressed }) => [styles2.choice, { borderColor: isNext ? st.tint : color.lineSoft, borderStartColor: st.tint }, { opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }]}>
              <View style={[styles2.choiceIcon, { backgroundColor: st.tint }]}>
                {has3D(q.categoryId) ? <Icon3D name={q.categoryId as Icon3DName} size={18} /> : <Feather name={st.icon} size={15} color="#FFFFFF" />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Row gap={1.5}>
                  <Txt v="small" color={st.tint} style={{ fontSize: 11.5, fontWeight: '800' }} numberOfLines={1}>{categoryNameOf(q.categoryId)}</Txt>
                  {isNext ? <View style={[styles2.upNext, { backgroundColor: st.tint }]}><Txt v="small" color="#FFFFFF" style={{ fontSize: 10, lineHeight: 13, fontWeight: '800' }}>{t('results.upNext')}</Txt></View> : null}
                </Row>
                <Txt style={{ fontSize: 14.5, lineHeight: 19, fontWeight: '700' }} numberOfLines={2}>{L(q.title)}</Txt>
              </View>
              <Feather name="play" size={18} color={st.tint} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles2 = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5) },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space(3), height: 34, borderRadius: radius.pill, borderWidth: 1.5 },
  blurred: { opacity: 0.3, filter: 'blur(4px)' },
  peekPill: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingHorizontal: space(4), paddingVertical: space(2.5), borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, ...shadow.card },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space(2.5), paddingVertical: space(2.5), paddingHorizontal: space(3), borderRadius: radius.md, borderWidth: 1.5, borderStartWidth: 5, backgroundColor: color.surface },
  choiceIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  upNext: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill },
});

/** Final Results (brief §10I, design 2.0): crown, the winner, a podium, the ranking, Play again. */
export function Final({ view }: { view: LiveView }) {
  const { t, errorText } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const p = people(view);
  const [again, setAgain] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  /**
   * Rematch with the same settings and players. `start`: straight into the first question; otherwise
   * the new game opens in the lobby so the host can add or remove players first.
   */
  const rematch = async (start = true) => {
    if (isLocalGame(view.gameId)) {
      const r = rematchLocal(view.gameId, start);
      if (r.ok) router.replace(`/game/${r.gameId}`); else setAgain({ busy: false, error: errorText(r.error) });
      return;
    }
    setAgain({ busy: true, error: null });
    try {
      const g = await api<{ gameId: string; hostRecoveryCode: string }>('POST', `/games/${view.gameId}/rematch`, { start });
      if (g.hostRecoveryCode) await storage.set(recoveryKey(g.gameId), g.hostRecoveryCode);
      router.replace(`/game/${g.gameId}`);
    } catch (e) {
      setAgain({ busy: false, error: errorText(e instanceof ApiError ? e.code : e) });
    }
  };
  const s = view.summary;
  if (!s) return null;
  const winners = s.players.filter((x) => x.won);
  const host = view.role === 'host';
  const title = winners.length > 1 ? t('final.sharedWins', { names: winners.map((w) => w.name).join(' · ') }) : winners.length ? t('final.wins', { name: winners[0].name }) : t('final.title');
  // "Share result": the final table as a message for WhatsApp etc., with a link to get the game.
  const share = () => {
    const medal = (n: number) => (n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : `${n}.`);
    const mine = s.players.find((x) => x.id === view.me?.playerId);
    const lines = [
      `🏆 Outrank · ${title}`,
      '',
      ...s.players.map((x) => `${medal(x.position)} ${x.name} · ${x.score}`),
      '',
      mine ? t('share.mine', { n: mine.position, score: mine.score }) : t('share.ours'),
      t('share.get'),
      'https://play.google.com/store/apps/details?id=com.outrank.app',
    ];
    Share.share({ message: lines.join('\n') }).catch(() => {});
  };
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {winners.length ? <Confetti /> : null}
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingTop: insets.top + space(3), paddingBottom: host ? 230 : 160 }}>
        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <IconButton icon="home" label={t('final.home')} onPress={() => router.replace('/')} />
            <Row gap={2}><IconButton icon="share-2" label={t('share.button')} onPress={share} /><ChatButton /><VoiceButton view={view} /></Row>
          </Row>
          <View style={{ alignItems: 'center', marginTop: space(1) }}>
            <Pop trigger={title}><Icon3D name="crown" size={72} /></Pop>
            <Txt v="small" dim style={{ fontWeight: '700', marginTop: space(1) }}>{t('final.over', { n: view.targetScore })}</Txt>
            <Txt v="hero" center style={{ fontSize: 36, lineHeight: 44, marginTop: space(1) }}>{title}</Txt>
          </View>
          {s.players.length >= 2 ? <Podium players={s.players.slice(0, 3)} tint={p.tint} emoji={p.emoji} /> : null}
          <View style={{ gap: 8, marginTop: space(5) }}>
            {s.players.map((pl) => (
              <View key={pl.id} style={[styles.rankRow, pl.won ? { backgroundColor: color.goldSoft, borderColor: color.gold } : null]}>
                <Txt v="number" color={pl.won ? color.goldInk : color.textDim} style={{ width: 18, fontSize: 16 }}>{pl.position}</Txt>
                <Avatar name={pl.name} tint={p.tint(pl.id)} emoji={p.emoji(pl.id)} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt numberOfLines={1} style={{ fontSize: 15, fontWeight: '700' }}>{pl.name}{pl.id === view.me?.playerId ? ` · ${t('common.you')}` : ''}</Txt>
                  <Txt v="small" dim numberOfLines={1} style={{ fontSize: 12 }}>
                    {[t('final.claimedN', { n: pl.answersClaimed }), pl.pointsLost ? t('final.lost', { n: ltr(`−${pl.pointsLost}`) }) : null].filter(Boolean).join(' · ')}
                  </Txt>
                </View>
                <Txt v="number" color={pl.won ? color.goldInk : color.text} style={{ fontSize: 22, lineHeight: 26 }}>{pl.score}</Txt>
              </View>
            ))}
          </View>
          <Txt v="small" dim center style={{ marginTop: space(4) }}>{t('final.questions', { n: s.questionsPlayed })}</Txt>
          {s.reason && s.reason !== 'winner' ? <Txt v="small" faint center>{t(`final.reason_${s.reason}`)}</Txt> : null}
          <Gap h={3} />
          <Button label={t('share.button')} icon="share-2" kind="secondary" onPress={share} />
        </View>
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: insets.bottom + space(4) }]}>
        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', gap: space(3) }}>
          {host ? (
            <>
              <Button label={t('final.playAgain')} icon="e:popper" size="lg" kind="gold" busy={again.busy} onPress={() => rematch(true)} />
              <Txt v="small" dim center style={{ marginTop: -space(1) }}>{t('final.playAgainHint')}</Txt>
              <Button label={t('final.changePlayers')} icon="account-multiple-plus" kind="secondary" disabled={again.busy} onPress={() => rematch(false)} />
              {again.error ? <Banner tone="bad" text={again.error} /> : null}
              <Row gap={2.5}>
                <Button label={t('final.newGame')} icon="plus" kind="ghost" style={{ flex: 1 }} onPress={() => router.replace('/create')} />
                <Button label={t('final.home')} icon="home" kind="ghost" style={{ flex: 1 }} onPress={() => router.replace('/')} />
              </Row>
            </>
          ) : (
            <>
              <Txt v="small" dim center>{t('final.waitRematch')}</Txt>
              <Button label={t('final.home')} icon="home" kind="ghost" onPress={() => router.replace('/')} />
            </>
          )}
        </View>
      </View>
    </View>
  );
}

/** Top three on rounded bars (2nd, 1st, 3rd): gold for the winner, with medals. */
function Podium({ players, tint, emoji }: { players: { id: string; name: string; score: number; position: number }[]; tint: (id: string) => string; emoji: (id: string) => string | null }) {
  const order = [players[1], players[0], players[2]].filter(Boolean);
  const look: Record<number, { h: number; bg: string; lip: string; ink: string; medal: 'medal1' | 'medal2' | 'medal3' }> = {
    1: { h: 150, bg: color.gold, lip: color.goldDeep, ink: color.goldInk, medal: 'medal1' },
    2: { h: 112, bg: color.secondary, lip: color.accent, ink: '#FFFFFF', medal: 'medal2' },
    3: { h: 84, bg: color.surface2, lip: '#9FD3B3', ink: color.accentDeep, medal: 'medal3' },
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, marginTop: space(5), direction: 'ltr' }}>
      {order.map((pl, i) => {
        const pos = Math.min(pl.position, 3);
        const l = look[pos];
        return (
          <FadeIn key={pl.id} index={i} style={{ alignItems: 'center' }}>
            <Avatar name={pl.name} tint={tint(pl.id)} emoji={emoji(pl.id)} size={pos === 1 ? 54 : 44} ring={pos === 1 ? color.gold : undefined} />
            <View style={[styles.step, { height: l.h, backgroundColor: l.bg, borderBottomColor: l.lip }]}>
              <Icon3D name={l.medal} size={44} />
              <Txt v="number" color={l.ink} style={{ fontSize: 14, marginTop: 6, opacity: 0.85 }}>{pl.score}</Txt>
            </View>
          </FadeIn>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14, borderRadius: 18, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  step: { width: 92, marginTop: 10, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, borderBottomWidth: 6, alignItems: 'center', paddingTop: 12 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space(5), paddingTop: space(3.5), backgroundColor: color.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1.5, borderColor: color.lineSoft, ...shadow.dock },
});
