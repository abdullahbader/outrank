import { Icon as Feather } from '@/icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, StyleSheet, TextInput, View } from 'react-native';
import { basePoints } from '@outrank/shared';
import { useApp, useLocalized } from '@/app-context';
import { dayKey, giveUp, guess, liveStreak, loadDaily, questionFor, runScore, shareText, STRIKES, todayRun, type DailyStore, type GuessOutcome } from '@/daily';
import { color, inkOn, radius, rankColor, space } from '@/theme';
import { Banner, Button, Card, Gap, Loading, ltr, Pop, Row, Screen, TopBar, Txt } from '@/ui';

/** Daily question: one a day, played alone (see src/daily.ts). */
export default function Daily() {
  const { t, locale } = useApp();
  const L = useLocalized();
  const router = useRouter();
  const [store, setStore] = useState<DailyStore | null>(null);
  const [text, setText] = useState('');
  const [last, setLast] = useState<GuessOutcome | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => { loadDaily().then(setStore); }, []);
  if (!store) return <Loading />;

  const today = dayKey();
  const run = todayRun(store, today);
  const q = questionFor(today);
  const streak = liveStreak(store, today);
  const score = runScore(run);

  const submit = async () => {
    const r = await guess(store, text);
    setStore(r.store);
    setLast(r.outcome);
    if (r.outcome.kind !== 'empty') setText('');
    input.current?.focus();
  };

  const message = (() => {
    if (!last) return null;
    if (last.kind === 'found') return { tone: 'good' as const, text: t('daily.found', { rank: last.rank, n: last.points }) };
    if (last.kind === 'trap') return { tone: 'bad' as const, text: t('daily.trap', { rank: last.rank, n: ltr(String(last.points)) }) };
    if (last.kind === 'again') return { tone: 'info' as const, text: t('daily.again', { rank: last.rank }) };
    if (last.kind === 'miss') return { tone: 'warn' as const, text: t('daily.miss') };
    return null;
  })();

  return (
    <Screen footer={run.done ? (
      <View>
        <Button label={t('daily.share')} icon="share-2" size="lg" onPress={() => Share.share({ message: shareText(run, streak, t) }).catch(() => {})} />
        <Gap h={2} />
        <Button label={t('final.home')} icon="home" kind="ghost" onPress={() => router.replace('/')} />
      </View>
    ) : (
      <View>
        <Row gap={2}>
          <TextInput
            ref={input} value={text} onChangeText={setText} onSubmitEditing={submit} placeholder={t('daily.placeholder')} placeholderTextColor={color.textFaint}
            returnKeyType="send" blurOnSubmit={false} autoCorrect={false} maxLength={60}
            style={[styles.input, { flex: 1, textAlign: locale === 'ar' ? 'right' : 'left' }]}
          />
          <Button label={t('daily.guess')} icon="send" onPress={submit} disabled={!text.trim()} />
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: space(2) }}>
          <Row gap={1}>
            {Array.from({ length: STRIKES }, (_, i) => (
              <Feather key={i} name="x-circle" size={20} color={i < run.strikes ? color.bad : color.line} />
            ))}
            <Txt v="small" dim style={{ marginStart: space(1) }}>{t('daily.strikes', { n: STRIKES - run.strikes })}</Txt>
          </Row>
          <Button label={t('daily.giveUp')} kind="ghost" size="sm" onPress={async () => setStore(await giveUp(store))} />
        </Row>
      </View>
    )}>
      <TopBar title={t('daily.title')} onBack={() => router.back()} right={
        <Row gap={1} style={styles.streak}><Txt>🔥</Txt><Txt v="number">{ltr(String(streak))}</Txt></Row>
      } />

      <Card style={{ padding: space(4) }}>
        <Txt v="label" faint>{t('daily.dayN', { n: today })}</Txt>
        <Gap h={1} />
        <Txt v="h2">{L(q.title)}</Txt>
        {q.rankingBasis ? <Txt v="small" dim style={{ marginTop: 4 }}>{L(q.rankingBasis)}</Txt> : null}
        <Gap h={2} />
        <Txt v="small" dim>{t('daily.how')}</Txt>
      </Card>
      <Gap h={3} />

      {run.done ? (
        <Pop trigger={run.done}>
          <Card glow={color.gold} style={{ alignItems: 'center', padding: space(4) }}>
            <Txt v="label" color={color.gold}>{t('daily.todayScore')}</Txt>
            <Txt v="hero">{ltr(String(score))}</Txt>
            <Txt v="small" dim>{t('daily.streakLine', { n: streak, best: store.best })}</Txt>
            <Txt v="small" faint style={{ marginTop: 4 }}>{t('daily.tomorrow')}</Txt>
          </Card>
          <Gap h={3} />
        </Pop>
      ) : message ? <><Banner tone={message.tone} text={message.text} /><Gap h={3} /></> : null}

      <View style={{ gap: space(1.5) }}>
        {q.answers.map((a) => {
          const found = run.found.includes(a.rank);
          const visible = found || run.done;
          const tint = rankColor(a.rank);
          const pts = basePoints(a.rank);
          return (
            <View key={a.rank} style={[styles.slot, found ? { borderColor: tint, backgroundColor: tint + '1A' } : null]}>
              <View style={[styles.rank, { backgroundColor: found ? tint : 'transparent', borderColor: tint }]}>
                <Txt v="number" color={found ? inkOn(tint) : tint} style={{ fontSize: 12, lineHeight: 15 }}>{a.rank}</Txt>
              </View>
              {visible ? (
                <Pop trigger={found} style={{ flex: 1 }}>
                  <Txt numberOfLines={1} color={found ? color.text : color.textDim}>{L(a.text)}</Txt>
                </Pop>
              ) : <Feather name="lock" size={14} color={color.textFaint} style={{ flex: 1 }} />}
              <Txt v="number" color={tint} style={{ fontSize: 13 }}>{ltr(pts > 0 ? `+${pts}` : `${pts}`)}</Txt>
            </View>
          );
        })}
      </View>
      {run.done && q.explanation ? <><Gap h={3} /><Txt v="small" dim>{L(q.explanation)}</Txt></> : null}
      <Gap h={4} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { height: 50, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(4), fontSize: 16 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: space(2.5), minHeight: 42, paddingHorizontal: space(3), borderRadius: radius.sm, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  rank: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  streak: { paddingHorizontal: space(3), height: 36, borderRadius: radius.pill, backgroundColor: color.gold + '33' },
});
