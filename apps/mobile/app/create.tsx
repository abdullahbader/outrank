import { Icon as Feather } from '@/icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { wildForTarget } from '@outrank/shared';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { api, type Category } from '@/api';
import { recoveryKey, useApp, useLocalized } from '@/app-context';
import { createLocalGame, discardLocalGame, localCategories } from '@/offline';
import { CategoryCard } from '@/photos';
import { Icon3D, type Icon3DName } from '@/icons3d';
import { storage } from '@/storage';
import { catStyle, color, radius, space } from '@/theme';
import { Avatar, Banner, Button, Chip, FadeIn, Gap, IconButton, IconPlate, Row, Screen, SectionTitle, TopBar, Txt, type IconName } from '@/ui';

const MIN_QUESTIONS = 15;

/** Game length presets: score to win and seconds per answer in one tap. */
const LENGTHS = [
  { id: 'quick', target: 25, seconds: 15, emoji: 'quick' },
  { id: 'normal', target: 100, seconds: 30, emoji: 'normal' },
  { id: 'long', target: 150, seconds: 45, emoji: 'long' },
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
  const [isPublic, setIsPublic] = useState(false);
  const [target, setTarget] = useState(100);
  const [custom, setCustom] = useState(false);
  const length = custom ? null : LENGTHS.find((l) => l.target === target && l.seconds === seconds)?.id ?? null;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (online) api<Category[]>('GET', '/categories').then(setServerCats).catch(() => setServerCats(localCategories));
  }, [online]);
  // One game at a time: an online game this phone is in ends when a new one is created.
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    if (online) api<{ code: string }[]>('GET', '/devices/me/active-games').then((g) => setCurrent(g[0]?.code ?? null)).catch(() => {});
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
        // One game at a time: leave any online game (skipped quietly when offline).
        api('DELETE', '/devices/me/games').catch(() => {});
        router.replace(`/game/${createLocalGame({ categories: picked, answerSeconds: seconds, targetScore: target })}`);
        return;
      }
      const g = await api<{ gameId: string; code: string; hostRecoveryCode: string }>('POST', '/games', { categories: picked, answerSeconds: seconds, hostOnly, targetScore: target, isPublic: !hostOnly && isPublic });
      await storage.set(recoveryKey(g.gameId), g.hostRecoveryCode);
      await discardLocalGame();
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
          <Txt v="small" color={total >= MIN_QUESTIONS ? color.accentDeep : color.warn} style={{ fontWeight: '700' }}>{t('create.totalReady', { n: total })}</Txt>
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
          <Avatar name={name || '?'} tint={profile.color} emoji={profile.emoji} size={48} />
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
              style={({ pressed }) => [styles.mode, on ? { borderColor: color.accent, backgroundColor: color.tint } : null, { opacity: off ? 0.45 : pressed ? 0.85 : 1 }]}>
              <View style={[styles.modeIcon, { backgroundColor: on ? color.surface : color.sunk }]}>
                <Icon3D name={one ? 'mic' : 'handshake'} size={34} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontSize: 15.5, fontWeight: '700' }}>{one ? t('create.modeOne') : t('create.modePhones')}</Txt>
                <Txt v="small" dim style={{ fontSize: 12.5, marginTop: 3 }}>{one ? t('create.modeOneHint') : off ? t('create.modePhonesOffline') : t('create.modePhonesHint')}</Txt>
                {one ? <Row gap={1.5} style={{ marginTop: 8 }}><Feather name="wifi-off" size={14} color={color.accentDeep} /><Txt v="small" color={color.accentDeep} style={{ fontWeight: '700', fontSize: 12 }}>{t('create.modeOneOffline')}</Txt></Row> : null}
              </View>
              <View style={[styles.check, { borderRadius: 12 }, on ? { backgroundColor: color.accent, borderColor: color.accent } : null]}>
                {on ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* each phone joins: a private room (code only) or a public one (listed on everyone's Home) */}
      {!hostOnly ? (
        <>
          <Gap h={6} />
          <SectionTitle title={t('create.room')} />
          <Row gap={2}>
            {([false, true] as const).map((pub) => {
              const on = isPublic === pub;
              return (
                <Pressable key={String(pub)} onPress={() => setIsPublic(pub)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.length, on ? { borderColor: color.accent, backgroundColor: color.tint } : null, { opacity: pressed ? 0.85 : 1 }]}>
                  <Feather name={pub ? 'globe' : 'lock'} size={28} color={on ? color.accentDeep : color.textDim} />
                  <Txt style={{ marginTop: 6, fontSize: 15, fontWeight: '700' }}>{pub ? t('create.public') : t('create.private')}</Txt>
                  <Txt v="small" dim center style={{ fontSize: 11.5, fontWeight: '600' }}>{pub ? t('create.publicHint') : t('create.privateHint')}</Txt>
                </Pressable>
              );
            })}
          </Row>
        </>
      ) : null}

      <Gap h={6} />
      <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
        <Txt v="h2" style={{ fontSize: 19 }}>{t('create.length')}</Txt>
        {/* settings: custom seconds per turn and points to win */}
        <IconButton icon="cog-outline" label={custom || !length ? t('create.lenCustomOn') : t('create.lenCustom')} onPress={() => setCustom((c) => !c)}
          tint={custom || !length ? '#FFFFFF' : color.text} bg={custom || !length ? color.accent : color.surface} />
      </Row>
      <Row gap={2}>
        {LENGTHS.map((l) => {
          const on = length === l.id;
          return (
            <Pressable key={l.id} onPress={() => { setCustom(false); setTarget(l.target); setSeconds(l.seconds); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.length, on ? { borderColor: color.accent, backgroundColor: color.tint } : null, { opacity: pressed ? 0.85 : 1 }]}>
              <Icon3D name={l.emoji as Icon3DName} size={40} />
              <Txt style={{ marginTop: 6, fontSize: 15, fontWeight: '700' }}>{t(`create.len_${l.id}`)}</Txt>
              <Txt v="small" dim style={{ fontSize: 11.5, fontWeight: '600' }}>{t('create.lenDetail', { target: l.target, n: l.seconds })}</Txt>
            </Pressable>
          );
        })}
      </Row>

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
      <SectionTitle title={t('create.categories')} action={t('create.selectAll')} onAction={() => setPicked(picked.length === all.length ? [] : all)} />
      <Txt v="small" dim style={{ marginTop: -space(2), marginBottom: space(3) }}>{t('create.categoriesHint')}</Txt>
      <View style={styles.grid}>
        {(cats ?? []).map((c, i) => {
          const on = picked.includes(c.id);
          const empty = c.ready === 0;
          return (
            <FadeIn key={c.id} index={i} style={styles.cell}>
              <Pressable disabled={empty} onPress={() => toggle(c.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: empty }} accessibilityLabel={L(c.name)}
                style={({ pressed }) => ({ opacity: empty ? 0.4 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <CategoryCard category={c.id} name={L(c.name)} count={String(c.ready)} height={104} selected={on} compact />
              </Pressable>
            </FadeIn>
          );
        })}
      </View>
      <Gap h={4} />
      {total < MIN_QUESTIONS && cats ? <Banner tone="warn" text={t('create.needMore', { n: MIN_QUESTIONS })} /> : null}
      {current && !hostOnly ? <><Gap h={2} /><Banner tone="warn" text={t('create.endsOther', { code: current })} /></> : null}
      {error ? <><Gap h={3} /><Banner tone="bad" text={error} /></> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { height: 52, borderRadius: 16, backgroundColor: color.surface, borderWidth: 2, borderColor: color.line, color: color.text, paddingHorizontal: space(4), fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '31%', flexGrow: 1 },
  tile: { padding: space(3.5), minHeight: 150 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  mode: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16, borderRadius: 20, borderWidth: 2, borderColor: color.line, backgroundColor: color.surface },
  length: { flex: 1, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 8, borderRadius: 20, borderWidth: 2, borderColor: color.line, backgroundColor: color.surface },
  modeIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: color.surface2, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
