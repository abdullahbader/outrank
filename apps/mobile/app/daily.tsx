import { Icon as Feather } from '@/icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { basePoints } from '@outrank/shared';
import { useApp, useLocalized } from '@/app-context';
import { dayKey, giveUp, guess, liveStreak, loadDaily, questionFor, runScore, shareText, STRIKES, todayRun, type DailyStore, type GuessOutcome } from '@/daily';
import { color, rankPalette, space } from '@/theme';
import { Icon3D } from '@/icons3d';
import { Button, Card, Gap, Ladder, Loading, ltr, Pop, Row, Screen, TopBar, Txt } from '@/ui';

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

  const traps = run.found.filter((r) => r >= 11);
  const dateLabel = (() => {
    try { return new Date().toLocaleDateString(locale === 'ar' ? 'ar' : 'en', { weekday: 'long', day: 'numeric', month: 'long' }); } catch { return today; }
  })();
  const tone = message ? { good: color.accentDeep, bad: color.badInk, info: color.textDim, warn: color.badInk }[message.tone] : null;

  return (
    <Screen footer={run.done ? (
      <View style={{ gap: 10 }}>
        <Button label={t('daily.share')} icon="share-2" size="lg" onPress={() => Share.share({ message: shareText(run, streak, t) }).catch(() => {})} />
        <Button label={t('final.home')} icon="home" kind="ghost" onPress={() => router.replace('/')} />
      </View>
    ) : (
      <View>
        {message ? <Txt v="small" color={tone!} style={{ fontWeight: '700', marginBottom: 8 }}>{message.text}</Txt> : <Txt style={{ fontSize: 13, fontWeight: '700', marginBottom: 6 }}>{t('daily.placeholder')}</Txt>}
        <Row gap={2.5}>
          <TextInput
            ref={input} value={text} onChangeText={setText} onSubmitEditing={submit} placeholder={t('daily.placeholder')} placeholderTextColor={color.textFaint}
            returnKeyType="send" blurOnSubmit={false} autoCorrect={false} maxLength={60} accessibilityLabel={t('daily.placeholder')}
            style={[styles.input, { flex: 1, minWidth: 0, textAlign: locale === 'ar' ? 'right' : 'left' }]}
          />
          <Button label={t('daily.guess')} icon="send" onPress={submit} disabled={!text.trim()} />
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
          <Txt v="small" dim style={{ fontSize: 12, flex: 1 }}>{t('daily.endsAfter', { n: STRIKES })}</Txt>
          <Pressable onPress={async () => setStore(await giveUp(store))} accessibilityRole="button" hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt v="small" color={color.accentDeep} style={{ fontWeight: '700', fontSize: 13, textDecorationLine: 'underline' }}>{t('daily.giveUpLong')}</Txt>
          </Pressable>
        </Row>
      </View>
    )}>
      <TopBar title={t('daily.title')} onBack={() => router.back()} right={
        <View style={styles.streak} accessibilityLabel={t('daily.streakN', { n: streak })}>
          <Icon3D name="fire" size={20} />
          <Txt v="number" color={FIRE_INK} style={{ fontSize: 15, lineHeight: 18 }}>{ltr(String(streak))}</Txt>
        </View>
      } />

      {run.done ? (
        <Pop trigger={run.done}>
          <Card style={{ alignItems: 'center', padding: 20 }}>
            <Txt v="small" dim style={{ fontWeight: '700', fontSize: 12 }}>{t('daily.todayScore')}</Txt>
            <Txt v="number" color={color.accentDeep} style={{ fontSize: 64, lineHeight: 70, marginTop: 2 }}>{ltr(String(score))}</Txt>
            <Row gap={1.5} style={{ marginTop: 4 }}>
              <View style={[styles.chip, { backgroundColor: FIRE_SOFT }]}><Icon3D name="fire" size={14} /><Txt v="small" color={FIRE_INK} style={styles.chipText}>{t('daily.streakN', { n: streak })}</Txt></View>
              <View style={[styles.chip, { backgroundColor: color.goldSoft }]}><Icon3D name="trophy" size={14} /><Txt v="small" color={color.goldInk} style={styles.chipText}>{t('daily.bestN', { n: store.best })}</Txt></View>
            </Row>
            <View style={styles.grid} accessibilityRole="image" accessibilityLabel={t('daily.summary', { n: run.found.filter((r) => r <= 10).length, traps: traps.length })}>
              {Array.from({ length: 12 }, (_, k) => {
                const r = k + 1;
                const on = run.found.includes(r);
                return <View key={r} style={[styles.cell, { backgroundColor: on ? (r >= 11 ? color.bad : color.secondary) : color.sunk }]} />;
              })}
            </View>
            <Txt v="small" dim center style={{ fontSize: 12.5, marginTop: 12 }}>
              {[t('daily.summary', { n: run.found.filter((r) => r <= 10).length, traps: traps.length }), t('daily.tomorrow')].join(' · ')}
            </Txt>
          </Card>
          <Txt v="h2" style={{ fontSize: 19, lineHeight: 25, marginTop: space(5), marginBottom: space(3) }}>{L(q.title)}</Txt>
        </Pop>
      ) : (
        <Card style={{ padding: 18 }}>
          <Row gap={2} wrap>
            <View style={[styles.chip, { backgroundColor: color.goldSoft }]}><Icon3D name="calendar" size={14} /><Txt v="small" color={color.goldInk} style={styles.chipText}>{dateLabel}</Txt></View>
            <Txt v="small" dim style={{ fontSize: 12 }}>{t('daily.oneForAll')}</Txt>
          </Row>
          <Txt v="h2" style={{ fontSize: 21, lineHeight: 27, marginTop: 10 }}>{L(q.title)}</Txt>
          <Txt v="small" dim style={{ fontSize: 12.5, lineHeight: 20, marginTop: 6 }}>{q.rankingBasis ? `${L(q.rankingBasis)} ` : ''}{t('daily.how')}</Txt>
          <View style={styles.statsRow}>
            <View>
              <Txt v="small" dim style={{ fontSize: 12 }}>{t('daily.yourScore')}</Txt>
              <Txt v="number" color={color.accentDeep} style={{ fontSize: 26, lineHeight: 30 }}>{ltr(String(score))}</Txt>
            </View>
            <View style={{ width: 1.5, height: 34, backgroundColor: color.line }} />
            <View>
              <Txt v="small" dim style={{ fontSize: 12 }}>{t('daily.strikesLabel')}</Txt>
              <Row gap={1} style={{ marginTop: 2 }}>
                {Array.from({ length: STRIKES }, (_, k) => (
                  <View key={k} style={[styles.strike, k < run.strikes ? { backgroundColor: color.badSoft, borderColor: color.badSoft } : null]}>
                    {k < run.strikes ? <Icon3D name="cross" size={16} /> : null}
                  </View>
                ))}
              </Row>
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Ladder found={run.found} height={26} barWidth={7} label={t('game.foundOf', { n: run.found.length })} />
            </View>
          </View>
        </Card>
      )}

      {!run.done ? <Gap h={4} /> : null}
      <Row gap={2} style={{ alignItems: 'flex-start' }}>
        {[q.answers.slice(0, 6), q.answers.slice(6, 12)].map((col, c) => (
          <View key={c} style={{ flex: 1, minWidth: 0, gap: 6 }}>
            {col.map((a) => {
              const found = run.found.includes(a.rank);
              const visible = found || run.done;
              const pal = rankPalette(a.rank);
              const pts = basePoints(a.rank);
              const solid = found || a.rank >= 10;
              return (
                <View key={a.rank} style={[styles.slot,
                  found ? { backgroundColor: a.rank >= 11 ? color.badSoft : color.tint, borderColor: a.rank >= 11 ? pal.line : color.surface2 }
                    : a.rank >= 10 ? { backgroundColor: pal.wash, borderColor: pal.line } : null,
                  !visible ? { borderStyle: 'dashed' } : null]}>
                  <View style={[styles.rank, solid ? { backgroundColor: pal.base, borderBottomWidth: 3, borderBottomColor: pal.deep } : { backgroundColor: color.tint }]}>
                    <Txt v="number" color={solid ? pal.ink : color.accentDeep} style={{ fontSize: 14, lineHeight: 17 }}>{a.rank}</Txt>
                  </View>
                  {visible ? (
                    <Pop trigger={found} style={{ flex: 1, minWidth: 0 }}>
                      <Txt numberOfLines={2} color={found ? color.text : color.textDim} style={{ fontSize: 13, lineHeight: 16, fontWeight: found ? '700' : '600' }}>{L(a.text)}</Txt>
                    </Pop>
                  ) : <Feather name="lock" size={14} color={color.textFaint} style={{ flex: 1 }} />}
                  <Txt v="number" color={pal.points} style={{ fontSize: 13, lineHeight: 16 }}>{ltr(pts > 0 ? `+${pts}` : `${pts}`.replace('-', '−'))}</Txt>
                </View>
              );
            })}
          </View>
        ))}
      </Row>
      {run.done && q.explanation ? <><Gap h={3} /><Txt v="small" dim>{L(q.explanation)}</Txt></> : null}
      <Gap h={4} />
    </Screen>
  );
}

const FIRE_SOFT = '#FBE7DD';
const FIRE_INK = '#9A3B12';

const styles = StyleSheet.create({
  input: { height: 54, borderRadius: 16, backgroundColor: color.bg, borderWidth: 2, borderColor: color.line, color: color.text, paddingHorizontal: 16, fontSize: 16 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, paddingHorizontal: 8, borderRadius: 14, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  rank: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: FIRE_SOFT },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 10, borderRadius: 999 },
  chipText: { fontWeight: '700', fontSize: 12 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14, paddingTop: 14, borderTopWidth: 1.5, borderColor: color.lineSoft },
  strike: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, width: 228, marginTop: 16, direction: 'ltr' },
  cell: { width: 33, height: 32, borderRadius: 8 },
});
