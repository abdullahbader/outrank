import { Icon as Feather } from '@/icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

interface PublicRoom { gameId: string; code: string; hostName: string; hostColor: string | null; hostEmoji: string | null; players: number; maxPlayers: number; categories: string[]; targetScore: number }
import { Dimensions, Image, Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { api, type ActiveGame, type Category, type Stats } from '@/api';
import { STORE_BUILD } from '@/config';
import { useApp, useLocalized } from '@/app-context';
import { has3D, Icon3D, type Icon3DName } from '@/icons3d';
import { CategoryCard } from '@/photos';
import { Intro } from '@/Intro';
import { dayKey, liveStreak, loadDaily, questionFor, runScore, type DailyStore } from '@/daily';
import { discardLocalGame, isLocalGame, loadCategories, savedLocalGame } from '@/offline';
import { color, lipOf, radius, space } from '@/theme';
import { Avatar, Banner, Button, FadeIn, Gap, IconButton, Ladder, ltr, Row, Screen, SectionTitle, Txt } from '@/ui';

const LOGO = require('../assets/brand/logo-mark.png');

const HOW: { key: string; emoji: Icon3DName; tint: string }[] = [
  { key: 's1', emoji: 'glowstar', tint: color.accent },
  { key: 's2', emoji: 'mic', tint: color.streak },
  { key: 's3', emoji: 'sparkles', tint: color.gold },
  { key: 's4', emoji: 'joker', tint: color.wild },
  { key: 's5', emoji: 'trophy', tint: color.good },
];

/** Home (design 2.0): hero with Host / Join, the daily question, your games, categories, how to play, stats. */
export default function Home() {
  const { t, profile, online, retry, rtl } = useApp();
  const L = useLocalized();
  const router = useRouter();
  const [active, setActive] = useState<ActiveGame[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [daily, setDaily] = useState<DailyStore | null>(null);
  const [page, setPage] = useState(0);
  const [devTools, setDevTools] = useState(false);
  const [practising, setPractising] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null);
  // Public rooms: refreshed while Home is open.
  useFocusEffect(useCallback(() => {
    let live = true;
    const load = () => api<PublicRoom[]>('GET', '/games/public').then((r) => { if (live) setRooms(r); }).catch(() => {});
    load();
    const id = setInterval(load, 15_000);
    return () => { live = false; clearInterval(id); };
  }, []));
  const [deleting, setDeleting] = useState(false);
  const cardW = Math.min(Dimensions.get('window').width, 560) - space(10);

  useFocusEffect(useCallback(() => {
    // Games on the server, plus an unfinished one-phone game saved on this phone.
    Promise.all([
      api<ActiveGame[]>('GET', '/devices/me/active-games').catch(() => [] as ActiveGame[]),
      savedLocalGame(),
    ]).then(([server, local]) => setActive(local ? [{ gameId: local.gameId, code: '', status: local.status, role: 'host' }, ...server] : server));
    loadCategories().then(setCats);
    loadDaily().then(setDaily);
    api<Stats>('GET', '/devices/me/stats').then(setStats).catch(() => {});
    api<{ devTools: boolean }>('GET', '/health').then((h) => setDevTools(!!h.devTools && !STORE_BUILD)).catch(() => {});
  }, []));

  const practise = async () => {
    setPractising(true);
    try {
      const g = await api<{ gameId: string }>('POST', '/dev/practice');
      router.push(`/game/${g.gameId}`);
    } catch {} finally { setPractising(false); }
  };

  // Delete a game from the list: a one-phone game is thrown away; an online game is ended for
  // everyone (host) or left (player).
  const remove = async (g: ActiveGame) => {
    setDeleting(true);
    try {
      if (isLocalGame(g.gameId)) await discardLocalGame();
      else await api('DELETE', `/devices/me/games/${g.gameId}`);
      setActive((list) => list.filter((x) => x.gameId !== g.gameId));
      setAsking(null);
    } catch {} finally { setDeleting(false); }
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / (cardW + space(3))));
  const dailyDone = daily?.run?.date === dayKey() && daily.run.done;
  const streak = daily ? liveStreak(daily) : 0;
  const today = questionFor(dayKey());

  return (
    <Screen>
      {/* header: logo + wordmark, stats, your picture */}
      <FadeIn>
        <Row style={{ justifyContent: 'space-between', height: 52 }}>
          <Row gap={2}>
            <Image source={LOGO} resizeMode="contain" style={{ width: 58, height: 34 }} accessibilityLabel="Outrank" />
            <Txt v="h2" color={color.accentDeep} style={{ fontSize: 22, lineHeight: 28, fontFamily: 'Rubik_900Black' }}>{t('home3.brand')}</Txt>
          </Row>
          <Row gap={2}>
            <IconButton icon="bar-chart-2" label={t('nav.stats')} onPress={() => router.push('/stats')} />
            <Pressable onPress={() => router.push('/profile')} accessibilityRole="button" accessibilityLabel={t('nav.profile')} hitSlop={6}
              style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
              <Avatar name={profile.name || '?'} tint={profile.color} emoji={profile.emoji} size={40} />
            </Pressable>
          </Row>
        </Row>
      </FadeIn>

      {/* mint hero with the two main actions */}
      <FadeIn index={1}>
        <View style={styles.hero}>
          <Image source={LOGO} resizeMode="contain" style={[styles.heroLogo, rtl ? { left: 14 } : { right: 14 }]} />
          <Row gap={1.5}>
            <Icon3D name="wave" size={24} />
            <Txt v="small" color={color.accentDeep} style={{ fontWeight: '700', fontSize: 13.5 }}>{profile.name ? t('home2.hi', { name: profile.name }) : t('home2.welcome')}</Txt>
          </Row>
          <Txt v="title" style={{ fontSize: 30, lineHeight: 38, marginTop: space(1), maxWidth: 220 }}>{t('home3.heroTitle')}</Txt>
          <Txt v="small" dim style={{ marginTop: space(2), maxWidth: 300, fontSize: 13.5, lineHeight: 21 }}>{t('home3.heroSub')}</Txt>
          <Row gap={2.5} style={{ marginTop: space(4) }}>
            <BigTile title={t('home2.host')} hint={t('home.createHint')} emoji="mic" bg={color.accent} ink="#FFFFFF" onPress={() => router.push('/create')} />
            <BigTile title={t('home.join')} hint={t('home3.joinHint')} emoji="ticket" bg={color.surface} ink={color.text} onPress={() => router.push('/join')}
              corner={<Pressable onPress={() => router.push('/scan')} accessibilityRole="button" accessibilityLabel={t('home2.scan')} hitSlop={6} style={[styles.scan, rtl ? { left: 12 } : { right: 12 }]}><Feather name="maximize" size={18} color={color.accent} /></Pressable>} />
          </Row>
        </View>
      </FadeIn>

      {/* daily question: one a day, played alone */}
      <FadeIn index={2}>
        <Pressable onPress={() => router.push('/daily')} accessibilityRole="button" style={({ pressed }) => [styles.daily, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          <View style={styles.dailyIcon}><Icon3D name="calendar" size={36} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={1.5}>
              <Txt v="label" color={color.goldInk}>{t('daily.title')}</Txt>
              {streak ? <View style={styles.streakChip}><Icon3D name="fire" size={15} /><Txt v="small" color={color.wildDeep} style={{ fontSize: 11, fontWeight: '700' }}>{t('home3.streakDays', { n: streak })}</Txt></View> : null}
            </Row>
            <Txt numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', marginTop: 4 }}>
              {dailyDone && daily?.run ? t('daily.homeDone', { n: runScore(daily.run), streak }) : L(today.title)}
            </Txt>
          </View>
          <View style={styles.dailyBtn}><Txt v="small" color={color.goldInk} style={{ fontWeight: '700', fontSize: 15 }}>{dailyDone ? t('daily.see') : t('daily.play')}</Txt></View>
        </Pressable>
      </FadeIn>

      {!online ? (
        <FadeIn index={2}>
          <Gap h={4} />
          <Banner tone="warn" text={t('home2.offlineBanner')} />
          <Gap h={2} />
          <Button label={t('common.retry')} icon="refresh-cw" kind="ghost" onPress={retry} />
        </FadeIn>
      ) : null}

      {/* every game this phone is in, and (test servers) practice */}
      {active.length || devTools ? (
        <>
          <Gap h={7} />
          <SectionTitle title={t('home2.activeTitle')} />
          {active.map((g, i) => (
            <FadeIn key={g.gameId} index={i + 2}>
              <View style={styles.gameRow}>
                <View style={styles.gameIcon}><Icon3D name={g.role === 'host' ? 'mic' : 'ticket'} size={28} /></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '700' }}>{g.code ? ltr(g.code) : t('create.modeOne')}</Txt>
                  <Row gap={1.5}>
                    <View style={[styles.liveDot, g.status !== 'lobby' ? null : { backgroundColor: color.gold }]} />
                    <Txt v="small" dim style={{ fontSize: 12, fontWeight: '600' }}>{g.role === 'host' ? t('common.host') : t('common.you')} · {g.status === 'lobby' ? t('home2.lobby') : t('home2.playing')}</Txt>
                  </Row>
                </View>
                {asking === g.gameId ? (
                  <Button label={t('home2.deleteYes')} kind="danger" size="sm" busy={deleting} onPress={() => remove(g)} />
                ) : (
                  <Button label={t('home3.resume')} size="sm" onPress={() => router.push(`/game/${g.gameId}`)} />
                )}
                <IconButton icon={asking === g.gameId ? 'x' : 'trash-2'} tint={asking === g.gameId ? color.text : color.bad}
                  label={asking === g.gameId ? t('common.cancel') : t('home2.deleteGame')} onPress={() => setAsking(asking === g.gameId ? null : g.gameId)} />
              </View>
              {asking === g.gameId ? (
                <Txt v="small" color={color.bad} style={{ marginTop: -4, marginBottom: 10, paddingHorizontal: 6 }}>
                  {isLocalGame(g.gameId) ? t('home2.deleteLocal') : g.role === 'host' ? t('home2.deleteHost') : t('home2.deletePlayer')}
                </Txt>
              ) : null}
            </FadeIn>
          ))}
          {devTools ? (
            <View style={[styles.gameRow, styles.practice]}>
              <View style={[styles.gameIcon, { backgroundColor: color.streakSoft }]}><Icon3D name="dice" size={30} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '700' }}>{t('practice.title')}</Txt>
                <Txt v="small" dim numberOfLines={1} style={{ fontSize: 12 }}>{t('practice.hint')}</Txt>
              </View>
              <Button label={t('practice.go')} kind="streak" size="sm" busy={practising} onPress={practise} />
            </View>
          ) : null}
        </>
      ) : null}

      {/* public rooms anyone can join */}
      {rooms ? (
        <>
          <Gap h={7} />
          <SectionTitle title={t('home2.publicTitle')} />
          {rooms.filter((r) => !active.some((g) => g.gameId === r.gameId)).length ? rooms.filter((r) => !active.some((g) => g.gameId === r.gameId)).map((r, i) => (
            <FadeIn key={r.gameId} index={i}>
              <View style={styles.gameRow}>
                <Avatar name={r.hostName} tint={r.hostColor ?? color.accent} emoji={r.hostEmoji} size={44} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Txt numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '700' }}>{t('home2.roomOf', { name: r.hostName })}</Txt>
                  <Row gap={1.5}>
                    <Feather name="users" size={13} color={color.textDim} />
                    <Txt v="small" dim style={{ fontSize: 12, fontWeight: '600' }}>{t('home2.roomPlayers', { n: r.players, max: r.maxPlayers })} · {t('home2.roomTarget', { n: r.targetScore })}</Txt>
                  </Row>
                  {r.categories.length ? (
                    <Row gap={1} style={{ marginTop: 2 }}>
                      {r.categories.filter((c) => has3D(c)).slice(0, 6).map((c) => <Icon3D key={c} name={c as Icon3DName} size={16} />)}
                    </Row>
                  ) : null}
                </View>
                <Button label={t('home2.joinRoom')} size="sm" onPress={() => router.push({ pathname: '/join', params: { code: r.code } })} />
              </View>
            </FadeIn>
          )) : (
            <View style={[styles.gameRow, { justifyContent: 'center' }]}>
              <Icon3D name="handshake" size={28} />
              <Txt v="small" dim style={{ flex: 1, fontSize: 13 }}>{t('home2.noRooms')}</Txt>
            </View>
          )}
        </>
      ) : null}

      {/* category photo cards */}
      <Gap h={7} />
      <SectionTitle title={t('home2.categories')} action={t('home3.all')} onAction={() => router.push('/create')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: space(5), paddingBottom: space(2) }} style={{ marginHorizontal: -space(5) }}>
        {cats.filter((c) => c.ready > 0).map((c, i) => (
          <FadeIn key={c.id} index={i}>
            <Pressable onPress={() => router.push({ pathname: '/create', params: { category: c.id } })} accessibilityRole="button" accessibilityLabel={L(c.name)}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}>
              <CategoryCard category={c.id} name={L(c.name)} count={t('home2.questionsN', { n: c.ready })} width={132} height={164} />
            </Pressable>
          </FadeIn>
        ))}
      </ScrollView>

      {/* how to play */}
      <Gap h={6} />
      <SectionTitle title={t('home2.howTitle')} action={ltr(`${page + 1} / ${HOW.length}`)} onAction={() => router.push('/rules')} />
      <ScrollView horizontal snapToInterval={cardW + space(3)} decelerationRate="fast" showsHorizontalScrollIndicator={false}
        onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={{ gap: space(3) }}>
        {HOW.map((h, i) => (
          <View key={h.key} style={[styles.howCard, { width: cardW }]}>
            {i === 0 ? (
              <>
                <Row gap={4} style={{ alignItems: 'center' }}>
                  <Ladder found={[1, 2, 4, 5, 7, 8, 10, 11, 12]} height={64} barWidth={9} />
                  <View style={{ flex: 1 }}>
                    <Txt v="h2" style={{ fontSize: 17, lineHeight: 22 }}>{t(`how.${h.key}t`)}</Txt>
                    <Txt v="small" dim style={{ marginTop: 4 }}>{t(`how.${h.key}b`)}</Txt>
                  </View>
                </Row>
                <Row gap={2} style={{ marginTop: space(3.5) }}>
                  <HowChip emoji="check" n="1–9" text={t('home3.chip1')} bg={color.tint} ink={color.accentDeep} />
                  <HowChip emoji="glowstar" n="#10" text={t('home3.chip2')} bg={color.goldSoft} ink={color.goldInk} />
                  <HowChip emoji="trap" n="#11–12" text={t('home3.chip3')} bg={color.badSoft} ink={color.badInk} />
                </Row>
              </>
            ) : (
              <Row gap={3} style={{ alignItems: 'flex-start' }}>
                <View style={[styles.howIcon, { backgroundColor: h.tint + '1F' }]}><Icon3D name={h.emoji} size={36} /></View>
                <View style={{ flex: 1 }}>
                  <Txt v="h2" style={{ fontSize: 17, lineHeight: 22 }}>{t(`how.${h.key}t`)}</Txt>
                  <Txt v="small" dim style={{ marginTop: 4 }}>{t(`how.${h.key}b`)}</Txt>
                </View>
              </Row>
            )}
          </View>
        ))}
      </ScrollView>
      <Row gap={1.5} style={{ justifyContent: 'center', marginTop: space(3) }}>
        {HOW.map((h, i) => <View key={h.key} style={{ width: i === page ? 22 : 7, height: 7, borderRadius: 4, backgroundColor: i === page ? color.accent : color.line }} />)}
      </Row>

      {/* your stats */}
      <Gap h={7} />
      <SectionTitle title={t('home2.statsTitle')} action={t('home2.seeStats')} onAction={() => router.push('/stats')} />
      <Row gap={2.5}>
        {([
          ['home2.games', stats?.gamesPlayed ?? 0, 'dice'],
          ['home2.wins', stats?.gamesWon ?? 0, 'trophy'],
          ['home2.best', stats?.highestScore ?? 0, 'target'],
        ] as [string, number, Icon3DName][]).map(([k, n, emoji]) => (
          <View key={k} style={styles.stat}>
            <Icon3D name={emoji} size={38} />
            <Txt v="number" style={{ fontSize: 26, lineHeight: 30 }}>{n}</Txt>
            <Txt v="small" dim style={{ fontSize: 12, fontWeight: '600' }}>{t(k)}</Txt>
          </View>
        ))}
      </Row>
      <Txt v="small" dim center style={{ marginTop: space(7), fontSize: 12 }}>{t('home3.footer')}</Txt>
      <Intro />
    </Screen>
  );
}

/** Host / Join: a tall tile with an emoji plate, the title and a hint, and the lip underneath. */
function BigTile({ title, hint, emoji, bg, ink, onPress, corner }: { title: string; hint: string; emoji: Icon3DName; bg: string; ink: string; onPress: () => void; corner?: React.ReactNode }) {
  const white = bg === color.surface;
  return (
    <View style={{ flex: 1 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>
        {({ pressed }) => (
          <View style={{ borderRadius: radius.lg, backgroundColor: lipOf(bg), paddingBottom: pressed ? 1 : 5, marginTop: pressed ? 4 : 0 }}>
            <View style={[styles.tile, { backgroundColor: bg }, white ? { borderWidth: 1.5, borderColor: color.line } : null]}>
              <View style={[styles.tilePlate, { backgroundColor: white ? color.tint : 'rgba(255,255,255,0.92)' }]}><Icon3D name={emoji} size={34} /></View>
              <View>
                <Txt v="h2" color={ink} numberOfLines={2} style={{ fontSize: 17, lineHeight: 22 }}>{title}</Txt>
                <Txt v="small" color={white ? color.textDim : 'rgba(255,255,255,0.85)'} numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15, marginTop: 2 }}>{hint}</Txt>
              </View>
            </View>
          </View>
        )}
      </Pressable>
      {corner}
    </View>
  );
}

function HowChip({ emoji, n, text, bg, ink }: { emoji: Icon3DName; n: string; text: string; bg: string; ink: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: bg }}>
      <Row gap={1}><Icon3D name={emoji} size={18} /><Txt v="number" color={ink} numberOfLines={1} style={{ fontSize: 14, flexShrink: 1 }}>{ltr(n)}</Txt></Row>
      <Txt v="small" color={ink} numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15, fontWeight: '600', marginTop: 3 }}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: space(2.5), padding: 18, paddingTop: 20, borderRadius: 28, backgroundColor: color.tint, borderWidth: 1.5, borderColor: color.surface2, overflow: 'hidden' },
  heroLogo: { position: 'absolute', top: 14, width: 80, height: 44, opacity: 0.9 },
  tile: { minHeight: 140, padding: 14, gap: 10, borderRadius: radius.lg, justifyContent: 'space-between' },
  tilePlate: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  scan: { position: 'absolute', top: 12, width: 36, height: 36, borderRadius: 12, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  daily: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14, padding: 16, borderRadius: 22, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.gold, borderBottomWidth: 5, borderBottomColor: color.goldSoft },
  dailyIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: color.goldSoft, borderBottomWidth: 3, borderBottomColor: color.gold, alignItems: 'center', justifyContent: 'center' },
  dailyBtn: { height: 44, paddingHorizontal: 18, borderRadius: 16, backgroundColor: color.gold, borderBottomWidth: 4, borderBottomColor: color.goldDeep, alignItems: 'center', justifyContent: 'center' },
  streakChip: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 22, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: color.wildSoft },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10, borderRadius: 20, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  practice: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: color.line },
  gameIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.secondary },
  howCard: { padding: 18, borderRadius: 22, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft, minHeight: 150 },
  howIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, gap: 8, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 20, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
});
