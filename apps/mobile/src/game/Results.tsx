import { VoiceButton } from './Voice';
import { ChatButton } from './Social';
import { useRouter } from 'expo-router';
import { api, ApiError } from '../api';
import { recoveryKey } from '../app-context';
import { isLocalGame, rematchLocal } from '../offline';
import { storage } from '../storage';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useLocalized } from '../app-context';
import { color, shadow, space } from '../theme';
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
export function Results({ view, act, onError, categoryName }: { view: LiveView; act: Act; onError: (c: string) => void; categoryName: string }) {
  const { t } = useApp();
  const L = useLocalized();
  const insets = useSafeAreaInsets();
  const p = people(view);
  const host = view.role === 'host';
  const [busy, setBusy] = useState(false);
  const r = view.round!;

  const deltas = view.players.map((pl) => {
    const mine = r.attempts.filter((a) => a.playerId === pl.id && !a.voided);
    const pts = mine.filter((a) => a.outcome === 'correct' && !a.cancelledByStreak).reduce((n, a) => n + a.points, 0);
    return { id: pl.id, played: mine.length > 0, pts, cards: mine.filter((a) => a.usedWild || a.usedStreak) };
  }).filter((d) => d.played).sort((a, b) => b.pts - a.pts);

  const next = async () => {
    setBusy(true);
    const res = await act({ type: 'next_question' });
    setBusy(false);
    if (!res.ok) onError(res.error);
  };

  const label = view.nextStep === 'finished' ? t('results.toFinal') : view.nextStep === 'tiebreak' ? t('results.toTiebreak') : t('results.nextQuestion');

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingTop: insets.top + space(3), paddingBottom: space(20) }}>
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
      <View style={{ paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: insets.bottom + space(3), backgroundColor: color.bgRaised, borderTopWidth: 1, borderTopColor: color.line }}>
        {view.timer?.kind === 'next' ? (
          <Row gap={2} style={{ justifyContent: 'center', marginBottom: space(2) }}>
            <Txt v="small" dim>{view.nextStep === 'finished' ? t('results.finalIn') : t('results.nextIn')}</Txt>
            <CountdownPill view={view} kind="next" />
          </Row>
        ) : null}
        {host
          ? <Button label={label} icon={view.nextStep === 'finished' ? 'award' : 'arrow-right'} size="lg" kind={view.nextStep === 'finished' ? 'gold' : 'primary'} busy={busy} disabled={view.paused} onPress={next} />
          : <Txt center dim>{t('results.waitHost')}</Txt>}
      </View>
      <Reveal view={view} />
    </View>
  );
}

/** Final Results (brief §10I, design 2.0): crown, the winner, a podium, the ranking, Play again. */
export function Final({ view }: { view: LiveView }) {
  const { t, errorText } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const p = people(view);
  const [again, setAgain] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  /** Quick rematch: same players and settings, straight into the first question. */
  const rematch = async () => {
    if (isLocalGame(view.gameId)) {
      const r = rematchLocal(view.gameId);
      if (r.ok) router.replace(`/game/${r.gameId}`); else setAgain({ busy: false, error: errorText(r.error) });
      return;
    }
    setAgain({ busy: true, error: null });
    try {
      const g = await api<{ gameId: string; hostRecoveryCode: string }>('POST', `/games/${view.gameId}/rematch`);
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
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {winners.length ? <Confetti /> : null}
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingTop: insets.top + space(3), paddingBottom: host ? 230 : 160 }}>
        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <IconButton icon="home" label={t('final.home')} onPress={() => router.replace('/')} />
            <Row gap={2}><ChatButton /><VoiceButton view={view} /></Row>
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
        </View>
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: insets.bottom + space(4) }]}>
        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', gap: space(3) }}>
          {host ? (
            <>
              <Button label={t('final.playAgain')} icon="e:popper" size="lg" kind="gold" busy={again.busy} onPress={rematch} />
              <Txt v="small" dim center style={{ marginTop: -space(1) }}>{t('final.playAgainHint')}</Txt>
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
