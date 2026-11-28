import { Icon as Feather } from '@/icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { wildForTarget } from '@outrank/shared';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { api, type Category } from '@/api';
import { recoveryKey, useApp, useLocalized } from '@/app-context';
import { createLocalGame, localCategories } from '@/offline';
import { CategoryPhoto } from '@/photos';
import { storage } from '@/storage';
import { catStyle, color, radius, space } from '@/theme';
import { Avatar, Banner, Button, Chip, FadeIn, Gap, IconPlate, Row, Screen, SectionTitle, TopBar, Txt, type IconName } from '@/ui';

const MIN_QUESTIONS = 15;

/** Game length presets: score to win and seconds per answer in one tap. */
const LENGTHS = [
  { id: 'quick', target: 25, seconds: 15, icon: 'lightning-bolt' },
  { id: 'normal', target: 100, seconds: 30, icon: 'timer-outline' },
  { id: 'long', target: 150, seconds: 45, icon: 'trophy' },
] as const;

export default function CreateGame() {
  const { t, profile, saveProfile, errorText, locale, online } = useApp();
  const L = useLocalized();
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [serverCats, setServerCats] = useState<Category[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState(profile.name);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(30);
  // No internet: only a one-phone game is possible (it runs on this phone).
  const [hostOnly, setHostOnly] = useState(!online);
  const [target, setTarget] = useState(100);
  const [custom, setCustom] = useState(false);
  const length = custom ? null : LENGTHS.find((l) => l.target === target && l.seconds === seconds)?.id ?? null;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (online) api<Category[]>('GET', '/categories').then(setServerCats).catch(() => setServerCats(localCategories));
  }, [online]);
  // A one-phone game uses the questions built into the app; a game with phones uses the server's.
  const cats = hostOnly || !online ? localCategories : serverCats;

  useEffect(() => {
    if (!cats) return;
    const ready = cats.filter((x) => x.ready > 0).map((x) => x.id);
    // Coming from a category tile: start with that one, the host adds more if needed.
    setPicked((old) => (old.length ? old.filter((id) => ready.includes(id)) : params.category && ready.includes(params.category) ? [params.category] : ready));
  }, [cats, params.category]);

  const total = useMemo(() => (cats ?? []).filter((c) => picked.includes(c.id)).reduce((n, c) => n + c.ready, 0), [cats, picked]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const all = (cats ?? []).filter((c) => c.ready > 0).map((c) => c.id);
  const pct = Math.min(1, total / MIN_QUESTIONS);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      if (name.trim() && name.trim() !== profile.name) await saveProfile({ name: name.trim() });
      if (hostOnly) {
        router.replace(`/game/${createLocalGame({ categories: picked, answerSeconds: seconds, targetScore: target })}`);
        return;
      }
      const g = await api<{ gameId: string; code: string; hostRecoveryCode: string }>('POST', '/games', { categories: picked, answerSeconds: seconds, hostOnly, targetScore: target });
      await storage.set(recoveryKey(g.gameId), g.hostRecoveryCode);
      router.replace(`/game/${g.gameId}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Screen footer={
      <View>
        <Row style={{ justifyContent: 'space-between', marginBottom: space(2) }}>
          <Txt v="small" color={total >= MIN_QUESTIONS ? color.good : color.warn}>{t('create.totalReady', { n: total })}</Txt>
          <Txt v="small" faint>{t('create.rules', { target, wild: wildForTarget(target) })}</Txt>
        </Row>
        <View style={styles.track}><View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: total >= MIN_QUESTIONS ? color.good : color.warn }]} /></View>
        <Gap h={3} />
        <Button label={t('create.create')} icon="zap" size="lg" onPress={create} busy={busy} disabled={total < MIN_QUESTIONS || !picked.length} />
      </View>
    }>
      <TopBar title={t('create.title')} onBack={() => router.back()} />

      <FadeIn>
        <Row gap={3}>
          <Avatar name={name || '?'} tint={profile.color} emoji={profile.emoji} size={52} />
          <View style={{ flex: 1 }}>
            <Txt v="label" faint>{t('create.yourName')}</Txt>
            <Gap h={1} />
            <TextInput
              value={name} onChangeText={setName} maxLength={20} placeholder={t('create.yourName')} placeholderTextColor={color.textFaint}
              style={[styles.input, { textAlign: locale === 'ar' ? 'right' : 'left' }]}
            />
          </View>
        </Row>
      </FadeIn>

      <Gap h={6} />
      <SectionTitle title={t('create.mode')} />
      <View style={{ gap: space(2) }}>
        {([false, true] as const).map((one) => {
          const on = hostOnly === one;
          const off = !one && !online; // phones need the internet
          return (
            <Pressable key={String(one)} disabled={off} onPress={() => setHostOnly(one)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: off }}
              style={({ pressed }) => [styles.mode, on ? { borderColor: color.accent, backgroundColor: color.accent + '12' } : null, { opacity: off ? 0.45 : pressed ? 0.85 : 1 }]}>
              <View style={[styles.modeIcon, { backgroundColor: on ? color.accent : color.surface2 }]}>
                <Feather name={one ? 'cellphone' : 'account-group'} size={22} color={on ? '#FFFFFF' : color.textDim} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt>{one ? t('create.modeOne') : t('create.modePhones')}</Txt>
                <Txt v="small" dim>{one ? t('create.modeOneHint') : off ? t('create.modePhonesOffline') : t('create.modePhonesHint')}</Txt>
                {one ? <Row gap={1} style={{ marginTop: 2 }}><Feather name="wifi-off" size={12} color={color.secondary} /><Txt v="small" color={color.secondary}>{t('create.modeOneOffline')}</Txt></Row> : null}
              </View>
              <View style={[styles.check, { borderRadius: 12 }, on ? { backgroundColor: color.accent, borderColor: color.accent } : null]}>
                {on ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Gap h={6} />
      <SectionTitle title={t('create.length')} />
      <Row gap={2}>
        {LENGTHS.map((l) => {
          const on = length === l.id;
          return (
            <Pressable key={l.id} onPress={() => { setCustom(false); setTarget(l.target); setSeconds(l.seconds); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.length, on ? { borderColor: color.accent, backgroundColor: color.accent + '12' } : null, { opacity: pressed ? 0.85 : 1 }]}>
              <Feather name={l.icon} size={20} color={on ? color.accent : color.textDim} />
              <Txt style={{ marginTop: 4 }} color={on ? color.accent : color.text}>{t(`create.len_${l.id}`)}</Txt>
              <Txt v="small" dim>{t('create.lenDetail', { target: l.target, n: l.seconds })}</Txt>
            </Pressable>
          );
        })}
      </Row>
      <Pressable onPress={() => setCustom((c) => !c)} accessibilityRole="button" hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: space(2.5) }}>
        <Row gap={1}>
          <Feather name={custom || !length ? 'chevron-up' : 'tune-variant'} size={16} color={color.accent} />
          <Txt v="small" color={color.accent}>{custom || !length ? t('create.lenCustomOn') : t('create.lenCustom')}</Txt>
        </Row>
      </Pressable>

      {custom || !length ? (<>
      <Gap h={6} />
      <SectionTitle title={t('create.timer')} />
      <Txt v="small" dim style={{ marginTop: -space(2), marginBottom: space(3) }}>{t('create.timerHint')}</Txt>
      <Row gap={2} wrap>
        {[0, 15, 30, 45, 60].map((n) => (
          <Chip key={n} label={n ? t('create.seconds', { n }) : t('create.noTimer')} icon={n ? 'timer-outline' : 'timer-off-outline'} selected={seconds === n} onPress={() => setSeconds(n)} />
        ))}
      </Row>

      <Gap h={6} />
      <SectionTitle title={t('create.target')} />
      <Txt v="small" dim style={{ marginTop: -space(2), marginBottom: space(3) }}>{t('create.targetHint', { n: wildForTarget(target) })}</Txt>
      <Row gap={2} wrap>
        {[25, 50, 75, 100, 150].map((n) => (
          <Chip key={n} label={t('create.points', { n })} icon="flag-checkered" selected={target === n} onPress={() => setTarget(n)} />
        ))}
      </Row>
      </>) : null}

      <Gap h={6} />
      <SectionTitle title={t('create.categories')} />
      <Row style={{ justifyContent: 'space-between', marginTop: -space(2), marginBottom: space(3) }}>
        <Txt v="small" dim style={{ flex: 1 }}>{t('create.categoriesHint')}</Txt>
        <Chip label={t('create.selectAll')} selected={picked.length === all.length && all.length > 0} onPress={() => setPicked(picked.length === all.length ? [] : all)} />
      </Row>
      <View style={styles.grid}>
        {(cats ?? []).map((c, i) => {
          const st = catStyle(c.id);
          const on = picked.includes(c.id);
          const empty = c.ready === 0;
          return (
            <FadeIn key={c.id} index={i} style={styles.cell}>
              <Pressable disabled={empty} onPress={() => toggle(c.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: empty }} accessibilityLabel={L(c.name)}
                style={({ pressed }) => [{ borderRadius: radius.lg, borderWidth: 3, borderColor: on ? st.tint : 'transparent', opacity: empty ? 0.4 : on ? 1 : 0.75, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                <CategoryPhoto category={c.id} radius={radius.lg - 3} shade={on ? 0.35 : 0.6} style={styles.tile}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <IconPlate icon={st.icon as IconName} img={c.id} tint="#FFFFFF" size={48} solid={on} />
                    <View style={[styles.check, { borderColor: '#FFFFFF' }, on ? { backgroundColor: st.tint, borderColor: st.tint } : null]}>
                      {on ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
                    </View>
                  </Row>
                  <Gap h={3} />
                  <Txt color="#FFFFFF" numberOfLines={2} style={{ fontSize: 16 }}>{L(c.name)}</Txt>
                  <Txt v="small" color="#FFFFFFDD">{t('home2.questionsN', { n: c.ready })}</Txt>
                </CategoryPhoto>
              </Pressable>
            </FadeIn>
          );
        })}
      </View>
      <Gap h={4} />
      {total < MIN_QUESTIONS && cats ? <Banner tone="warn" text={t('create.needMore', { n: MIN_QUESTIONS })} /> : null}
      {error ? <><Gap h={3} /><Banner tone="bad" text={error} /></> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { height: 50, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(4), fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  cell: { width: '47%', flexGrow: 1 },
  tile: { padding: space(3.5), minHeight: 150 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  mode: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.surface },
  length: { flex: 1, alignItems: 'center', paddingVertical: space(3), paddingHorizontal: space(1), borderRadius: radius.md, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.surface },
  modeIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: color.surface2, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
