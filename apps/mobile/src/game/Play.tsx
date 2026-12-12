import { Icon as Feather } from '../icons';
import * as Haptics from 'expo-haptics';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DirectionRoot, useApp, useLocalized } from '../app-context';
import { catStyle, color, inkOn, lipOf, radius, rankColor as rankColorOf, shadow, space } from '../theme';
import { api, ApiError } from '../api';
import { joinLink } from '../config';
import { Avatar, Banner, Button, Card, Gap, IconButton, Ladder, ltr, Pulse, QR, Row, Txt, useReducedMotion, CountUp } from '../ui';
import type { ActResult, ActionInput, LiveView } from '../useGame';
import { Board } from './Board';
import { LeaderModal } from './Leaderboard';
import { CountdownPill, timeTint, useSecondsLeft } from './Countdown';
import { useCountdownSound, useSoundSetting } from './sound';
import { useTv } from '../tv';
import { TvButton } from './TvButton';
import { MicPermissionPill, useSpeaking, VoiceButton } from './Voice';
import { ChatButton, FunButton } from './Social';
import { has3D, Icon3D, type Icon3DName } from '../icons3d';
import Svg, { Circle, Defs, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { people, turnStates } from './helpers';
import { RemovePlayerDialog } from './RemovePlayer';
import { useRouter } from 'expo-router';
import { addLocalPlayer, isLocalGame } from '../offline';
import { storage } from '../storage';
import { leaveVoice } from '../voice';

type Act = (a: ActionInput) => Promise<ActResult>;

export const buzz = (kind: 'turn' | 'good' | 'bad') => {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'turn') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    else Haptics.notificationAsync(kind === 'good' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
  } catch {}
};

/** The main gameplay screen (brief §10E). Same information for everyone; controls by role. */
export function Play({ view, act, onError, categoryName }: { view: LiveView; act: Act; onError: (c: string) => void; categoryName: string }) {
  const insets = useSafeAreaInsets();
  const { t } = useApp();
  const host = view.role === 'host';
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  // Zip It: choosing who to silence. Open question (host): who said the answer first.
  const [zipping, setZipping] = useState(false);
  const [openRank, setOpenRank] = useState<number | null>(null); // open question: the answer the host picked
  const [removing, setRemoving] = useState<string | null>(null); // host: "Remove this player?"
  const isOpen = !!view.round?.open;
  useEffect(() => { setZipping(false); }, [view.turnSerial]);
  useEffect(() => { if (!isOpen) setOpenRank(null); }, [isOpen]);
  const sound = useSoundSetting();
  const tv = useTv();
  // With the TV on, the TV ticks for the room; the host's phone stays quiet.
  useCountdownSound(view, sound.on && !(view.role === 'host' && tv.code));

  // Hand hosting to a player; then sit in their seat (stay) or leave the game.
  const router = useRouter();
  const canHandOver = host && !view.practice && !view.hostOnly && !isLocalGame(view.gameId) && view.players.length > 0;
  const handOver = async (playerId: string, stay: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await api('POST', `/games/${view.gameId}/host/hand-over`, { playerId, stay });
      setMenu(false);
      leaveVoice(); // the voice room knows this phone as the host: join again from the new seat
      if (!stay) router.replace('/');
    } catch (e) {
      onError((e as { code?: string }).code ?? 'NETWORK');
    } finally {
      setBusy(false);
    }
  };
  // A player who has just been made the host: say so for a few seconds.
  const wasRole = useRef(view.role);
  const [promoted, setPromoted] = useState(false);
  useEffect(() => {
    if (wasRole.current === 'player' && view.role === 'host') {
      setPromoted(true);
      const id = setTimeout(() => setPromoted(false), 6000);
      wasRole.current = view.role;
      return () => clearTimeout(id);
    }
    wasRole.current = view.role;
  }, [view.role]);

  const run = async (a: ActionInput) => {
    if (busy) return;
    setBusy(true);
    const r = await act(a);
    setBusy(false);
    if (!r.ok) onError(r.error);
  };

  // A buzz and the answer pop-up when it becomes this phone's turn (again for a Streak extra answer).
  const myTurn = !!view.me?.isMyTurn;
  const answering = myTurn && !view.round?.turn?.awaitingStreakDecision;
  const attemptKey = answering ? `${view.turnSerial}` : '';
  const [popup, setPopup] = useState(false);
  const lastKey = useRef('');
  useEffect(() => {
    if (attemptKey && attemptKey !== lastKey.current) {
      if (!lastKey.current || view.round?.turn?.attemptNo === 1) buzz('turn');
      setPopup(true);
    }
    if (!attemptKey) setPopup(false);
    lastKey.current = attemptKey;
  }, [attemptKey]);

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {myTurn ? <MyTurnBar view={view} top={insets.top} onType={answering && !popup && !view.round?.turn?.typed ? () => setPopup(true) : undefined} /> : null}
      <ScrollView contentContainerStyle={{ paddingHorizontal: space(4), paddingTop: myTurn ? space(3) : insets.top + space(2), paddingBottom: host ? 150 : space(12) }}>
        <View style={styles.max}>
          {promoted ? <><Banner tone="good" icon="crown" text={`${t('handover.youAreHost')} — ${t('handover.youAreHostSub')}`} /><Gap h={2} /></> : null}
          <QuestionHeader view={view} categoryName={categoryName} onMenu={host ? () => setMenu(true) : undefined} sound={sound} compact />
          <Gap h={1} />
          <TurnCircle view={view} run={run} busy={busy} zipping={zipping} setZipping={setZipping} openRank={openRank} setOpenRank={setOpenRank} onRemove={host && !view.practice ? setRemoving : undefined} compact />
          {host && view.hostOnly ? <CardTip /> : null}
          <Gap h={2} />
          {host ? (view.round?.turn?.typed && !view.round.finished ? <TypedCard view={view} run={run} busy={busy} /> : null) : <PlayerPanel view={view} run={run} busy={busy} onZip={() => setZipping(true)} part="turn" />}
          <BoardHeader view={view} run={run} busy={busy} compact />
          <Board
            dense
            view={view}
            onPick={host ? (rank) => (isOpen
              ? setOpenRank(openRank === rank ? null : rank)
              : run({ type: 'confirm', rank, turnSerial: view.turnSerial })) : undefined}
            disabled={busy || !view.round?.turn || view.round.turn.awaitingStreakDecision || view.paused}
            selectedRank={isOpen ? openRank : null}
          />
          {host ? null : <PlayerPanel view={view} run={run} busy={busy} onZip={() => setZipping(true)} part="hand" />}
          <Gap h={5} />
          <AnswerFeed view={view} run={run} />
        </View>
      </ScrollView>
      {host ? <HostDock view={view} run={run} busy={busy} openRank={openRank} bottom={insets.bottom} /> : null}
      <MicPermissionPill view={view} bottom={host ? insets.bottom + 92 : insets.bottom + space(4)} />
      {host ? <UndoToast view={view} run={run} top={insets.top} /> : null}
      {host ? <HostMenu view={view} open={menu} onClose={() => setMenu(false)} run={run} sound={sound} onRemove={view.practice ? undefined : (id) => { setMenu(false); setRemoving(id); }} onHandOver={canHandOver ? handOver : undefined} busy={busy} /> : null}
      {host ? <RemovePlayerDialog view={view} playerId={removing} busy={busy} onCancel={() => setRemoving(null)} onConfirm={(id) => { setRemoving(null); run({ type: 'remove_player', playerId: id }); }} /> : null}
      {popup && answering ? <AnswerPopup view={view} act={act} onError={onError} onHide={() => setPopup(false)} /> : null}
    </View>
  );
}

/** Pinned to the top for as long as it is your turn: impossible to miss. */
function MyTurnBar({ view, top, onType }: { view: LiveView; top: number; onType?: () => void }) {
  const { t } = useApp();
  const turn = view.round?.turn;
  const sent = !!turn?.typed && !turn.awaitingStreakDecision; // answer sent: waiting for the host only
  const title = sent ? t('answer.sentTitle') : turn?.awaitingStreakDecision ? t('game.streakOfferedMe') : turn?.attemptNo === 2 ? t('game.secondAttempt') : t('game.yourTurnBig');
  const sub = sent ? `“${turn!.typed}” · ${t('answer.sentSub')}` : turn?.awaitingStreakDecision ? '' : turn?.attemptNo === 2 ? t('game.secondAttemptMe') : t('game.yourTurnSub');
  return (
    <Pulse active={!turn?.awaitingStreakDecision && !sent}>
      <View style={[styles.turnBar, { paddingTop: top + space(3) }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
        <View style={styles.turnBarIcon}><Icon3D name="microphone" size={38} /></View>
        <View style={{ flex: 1 }}>
          <Txt v="title" color="#FFFFFF" style={{ fontSize: 24 }}>{title}</Txt>
          {sub ? <Txt v="small" color="#FFFFFFE6">{sub}</Txt> : null}
          {onType ? (
            <Pressable onPress={onType} accessibilityRole="button" style={styles.typeAgain}>
              <Feather name="pencil" size={14} color={color.accent} />
              <Txt v="small" color={color.accent}>{view.round?.turn?.typed ? t('answer.edit') : t('answer.open')}</Txt>
            </Pressable>
          ) : null}
        </View>
        <CountdownPill view={view} big light />
      </View>
    </Pulse>
  );
}

/**
 * Opens by itself when your turn starts: type the answer you are giving (and say it out loud).
 * The host sees it with the likely match and rules on it. You can change it until the host does.
 */
function AnswerPopup({ view, act, onError, onHide }: { view: LiveView; act: Act; onError: (c: string) => void; onHide: () => void }) {
  const { t, locale } = useApp();
  const reduced = useReducedMotion();
  const turn = view.round!.turn!;
  const [text, setText] = useState(turn.typed ?? '');
  const [busy, setBusy] = useState(false);
  const sent = !!turn.typed && turn.typed === text.trim();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (!reduced) Animated.spring(v, { toValue: 1, friction: 7, tension: 80, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [v, reduced]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const me = view.players.find((p) => p.id === view.me?.playerId);

  const send = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const r = await act({ type: 'submit_answer', text: value, turnSerial: view.turnSerial });
    setBusy(false);
    if (!r.ok) onError(r.error);
    else onHide(); // sent: the turn is done for this player, the host rules on it
  };

  return (
    <View style={styles.popupBack}>
      <Animated.View style={[styles.popupCard, { opacity: v, transform: [{ scale }] }]}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Row gap={3} style={{ flex: 1 }}>
            <Avatar name={me?.name ?? ''} tint={me?.color ?? color.accent} emoji={me?.emoji ?? undefined} size={52} ring={color.gold} />
            <View style={{ flex: 1 }}>
              <Txt v="title" color={color.accent}>{turn.attemptNo === 2 ? t('game.secondAttempt') : t('game.yourTurnBig')}</Txt>
              <Txt v="small" dim>{t('answer.hint')}</Txt>
            </View>
          </Row>
          <CountdownPill view={view} />
        </Row>
        <Gap h={4} />
        <TextInput
          value={text} onChangeText={(x) => setText(x.slice(0, 80))} autoFocus maxLength={80}
          placeholder={t('answer.placeholder')} placeholderTextColor={color.textFaint}
          onSubmitEditing={send} returnKeyType="send" accessibilityLabel={t('answer.placeholder')}
          style={[styles.answerInput, { textAlign: locale === 'ar' ? 'right' : 'left' }]}
        />
        <Gap h={3} />
        {sent ? (
          <Banner tone="good" icon="check-circle" text={t('answer.sent', { text: turn.typed ?? '' })} />
        ) : (
          <Button label={t('answer.send')} icon="send" size="lg" busy={busy} disabled={!text.trim()} onPress={send} />
        )}
        <Gap h={2} />
        <Button label={t('answer.hide')} kind="ghost" size="sm" onPress={onHide} />
      </Animated.View>
    </View>
  );
}

export function QuestionHeader({ view, categoryName, onMenu, sound, compact }: { view: LiveView; categoryName: string; onMenu?: () => void; sound?: { on: boolean; toggle: () => void }; compact?: boolean }) {
  const { t, locale, setLocale } = useApp();
  const L = useLocalized();
  const p = people(view);
  const r = view.round!;
  const st = catStyle(r.categoryId);
  const me = view.me ? view.leaderboard.find((x) => x.id === view.me!.playerId) : null;
  const [board, setBoard] = useState(false);
  const [more, setMore] = useState(false); // compact: the ranking basis shows on tap
  const found = r.slots.filter((s) => s.claimedBy).map((s) => s.rank);
  const basis = r.rankingBasis ? `${L(r.rankingBasis)}${r.asOf ? ` · ${t('game.asOf', { date: r.asOf })}` : ''}` : '';
  return (
    <>
      {/* top bar: where we are, the target, then TV / trophy / sound / menu */}
      <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
        <Row gap={2} style={{ flexShrink: 1, flexWrap: 'wrap' }}>
          <View style={[styles.chip, r.isTiebreak ? { backgroundColor: color.gold, borderColor: color.gold } : null]}>
            <Txt v="small" color={r.isTiebreak ? color.goldInk : color.text} style={styles.chipText}>{r.isTiebreak ? t('game.tiebreak') : t('game.question', { n: r.number })}{compact && !r.isTiebreak ? ` · ${t('game.lap', { n: r.lap })}` : ''}</Txt>
          </View>
          {compact ? null : (
            <View style={[styles.chip, { backgroundColor: color.tint, borderColor: color.tint }]}>
              <Icon3D name="target" size={18} />
              <Txt v="small" color={color.accentDeep} style={styles.chipText}>{t('game.firstTo', { n: view.targetScore })}</Txt>
            </View>
          )}
          {me ? (
            <View style={[styles.chip, { backgroundColor: color.accent, borderColor: color.accent }]}>
              <Txt v="small" color="#FFFFFF" style={styles.chipText}>{t('common.you')} {ltr(String(me.score))}</Txt>
            </View>
          ) : null}
        </Row>
        <Row gap={2}>
          <VoiceButton view={view} />
          <TvButton view={view} />
          <FunButton />
          <ChatButton />
          <IconButton icon="e:trophy" label={t('game.leaderboard')} onPress={() => setBoard(true)} />
          {sound && !onMenu ? <IconButton icon={sound.on ? 'volume-high' : 'volume-off'} label={sound.on ? t('game.soundOff') : t('game.soundOn')} onPress={sound.toggle} tint={sound.on ? color.text : color.textFaint} /> : null}
          {/* Players have no menu: the language switch sits here (the host's is in the menu). */}
          {!onMenu ? <IconButton icon="translate" label={t('common.language')} onPress={() => setLocale(locale === 'ar' ? 'en' : 'ar')} /> : null}
          {onMenu ? <IconButton icon="more-vertical" label={t('game.menu')} onPress={onMenu} /> : null}
        </Row>
      </Row>
      <Gap h={compact ? 2 : 3} />
      {/* the question, framed in its category's colour so it stands out */}
      <Card style={[{ padding: compact ? space(3) : space(4), borderWidth: 2, borderColor: st.tint }, shadow.glow(st.tint)]}>
        <Row gap={2} style={{ flexWrap: 'wrap' }}>
          <View style={[styles.catTag, { backgroundColor: st.tint }, compact ? { height: 24 } : null]}>
            {has3D(r.categoryId) ? <Icon3D name={r.categoryId as Icon3DName} size={compact ? 15 : 18} /> : <Feather name={st.icon} size={14} color="#FFFFFF" />}
            <Txt v="small" color="#FFFFFF" style={styles.chipText}>{categoryName}</Txt>
          </View>
          {view.endgame.triggered && !r.isTiebreak ? <View style={[styles.catTag, { backgroundColor: color.wild }, compact ? { height: 24 } : null]}><Txt v="small" color="#FFFFFF" style={styles.chipText}>{t('game.finalQuestion')}</Txt></View> : null}
          {compact && basis ? (
            <Pressable onPress={() => setMore((m) => !m)} hitSlop={10} accessibilityRole="button" accessibilityLabel={basis} style={{ marginStart: 'auto' }}>
              <Feather name={more ? 'chevron-up' : 'info'} size={18} color={st.tint} />
            </Pressable>
          ) : null}
        </Row>
        <Txt v="h2" style={compact ? { fontSize: 18, lineHeight: 23, marginTop: space(1.5) } : { fontSize: 22, lineHeight: 28, marginTop: space(2.5) }}>{L(r.title)}</Txt>
        {basis && (!compact || more) ? <Txt v="small" dim style={{ marginTop: space(1), fontSize: 12, lineHeight: 17 }}>{basis}</Txt> : null}
        {r.isTiebreak ? <Txt v="small" color={color.goldInk} style={{ marginTop: space(1) }}>{t('game.tiebreakPlayers', { names: p.list(r.participants) })}</Txt> : null}
        <View style={[styles.ladderRow, compact ? { marginTop: space(2), paddingTop: space(2) } : null]}>
          <Row gap={2}>
            <Ladder found={found} height={compact ? 16 : 22} label={t('game.foundOf', { n: found.length })} />
            <Txt v="small" color={color.accentDeep} style={{ fontWeight: '700', fontSize: 12.5 }}>{t('game.foundOf', { n: found.length })}</Txt>
          </Row>
          <Txt v="small" dim style={{ fontWeight: '600', fontSize: 12.5 }}>{t('game.leftN', { n: 12 - found.length })}</Txt>
        </View>
      </Card>
      <LeaderModal view={view} open={board} onClose={() => setBoard(false)} />
    </>
  );
}

/** One player on the circle: picture, then a pill with name and score (green for the player on turn). */
function Seat({ view, id, size, w = 72, status, current, zipped, pickable, picked, onPress }: {
  view: LiveView; id: string; size: number; w?: number; status: string; current: boolean; zipped: boolean; pickable: boolean; picked: boolean; onPress?: () => void;
}) {
  const p = people(view);
  const reduced = useReducedMotion();
  const score = view.leaderboard.find((r) => r.id === id)?.score ?? 0;
  const prev = useRef(score);
  const [delta, setDelta] = useState<{ key: number; n: number } | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const d = score - prev.current;
    prev.current = score;
    if (!d) return;
    setDelta((old) => ({ key: (old?.key ?? 0) + 1, n: d }));
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(() => setDelta(null));
  }, [score, v]);
  const y = v.interpolate({ inputRange: [0, 1], outputRange: [0, reduced ? 0 : -30] });
  const o = v.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] });
  const talking = useSpeaking(id);
  const ring = picked ? color.gold : current ? color.accent : pickable ? color.secondary : talking ? color.secondary : undefined;
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${p.name(id)} ${score}`}
      style={({ pressed }) => [{ alignItems: 'center', width: w, opacity: pressed ? 0.7 : 1 }, pickable ? { transform: [{ scale: 1.06 }] } : null]}>
      <View>
        <Avatar name={p.name(id)} tint={p.tint(id)} emoji={p.emoji(id)} size={size} ring={ring} dim={zipped} />
        {talking ? <View style={[styles.talk]}><Feather name="volume-high" size={11} color="#FFFFFF" /></View> : null}
        {zipped ? (
          <View style={[styles.badge, { backgroundColor: color.zip }]}><Feather name="microphone-off" size={12} color="#FFFFFF" /></View>
        ) : !current && (status === 'scored' || status === 'missed') ? (
          <View style={[styles.badge, { backgroundColor: status === 'scored' ? color.good : color.bad }]}>
            <Feather name={status === 'scored' ? 'check' : 'x'} size={11} color="#FFFFFF" />
          </View>
        ) : null}
        {view.online[id] === false && !view.hostOnly ? <View style={[styles.badge, { backgroundColor: color.textFaint, top: -2, bottom: undefined }]}><Feather name="wifi-off" size={10} color="#FFFFFF" /></View> : null}
      </View>
      {/* Name on its own line (the score sits under it), sized down for long names so the whole
          name shows instead of "Abd…". */}
      <View style={[styles.namePill, { width: Math.max(w - 2, 44) }, current ? { backgroundColor: color.accent, borderColor: color.accent } : null]}>
        <Txt v="small" numberOfLines={1} color={current ? '#FFFFFF' : color.text}
          style={{ fontSize: nameSize(p.name(id), Math.max(w - 2, 44) - 8), lineHeight: 13, fontWeight: '700', textAlign: 'center' }}>{p.name(id)}</Txt>
        <CountUp value={score} style={{ fontSize: 10, lineHeight: 11, fontWeight: '700', color: current ? '#FFFFFF' : score < 0 ? color.bad : color.textDim }} />
      </View>
      {delta ? (
        <Animated.View pointerEvents="none" style={[styles.deltaFloat, { opacity: o, transform: [{ translateY: y }] }]}>
          <Txt v="number" color={delta.n > 0 ? color.good : color.bad} style={{ fontSize: 16, lineHeight: 20 }}>{ltr(delta.n > 0 ? `+${delta.n}` : `${delta.n}`)}</Txt>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

/** Font size that lets a name fit the width under a circle: 12 for short names, down to 9 for long ones. */
function nameSize(name: string, width: number): number {
  const chars = Math.max(1, [...name].length);
  return Math.max(9, Math.min(12, Math.floor((width / (chars * 0.6)) * 2) / 2));
}

/** Lighter (amt > 0) or darker (amt < 0) version of a #RRGGBB colour. */
function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** A power card tile in the circle: emoji, a count badge, the name under it. Lip in the card colour. */
const CARD_W = 48, CARD_H = 66;
const CARD_W_SM = 40, CARD_H_SM = 54; // host's compact strip

/**
 * A card (Wild, Streak, Zip It) drawn as a playing card. It lies face down; the first tap turns it
 * over, the second tap plays it (it turns back by itself after a few seconds).
 */
function PowerCard({ emoji, label, tint, soft, badge, onPress, busy, state, small }: {
  emoji: Icon3DName; label: string; tint: string; soft: string; badge: string; onPress?: () => void; busy?: boolean; state: 'available' | 'armed' | 'used'; small?: boolean;
}) {
  const cw = small ? CARD_W_SM : CARD_W, ch = small ? CARD_H_SM : CARD_H;
  const { t } = useApp();
  const reduced = useReducedMotion();
  const used = state === 'used';
  const live = !!onPress && !busy;
  const [flipped, setFlipped] = useState(false);
  useEffect(() => { if (!onPress) setFlipped(false); }, [onPress]);
  useEffect(() => {
    if (!flipped) return;
    const id = setTimeout(() => setFlipped(false), 4000);
    return () => clearTimeout(id);
  }, [flipped]);
  // Face up while turned over, or while a Wild is on for this answer.
  const want = flipped || (state === 'armed' && !onPress);
  const [shown, setShown] = useState(want);
  const sx = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (want === shown) return;
    if (reduced) { setShown(want); return; }
    const nd = Platform.OS !== 'web';
    Animated.timing(sx, { toValue: 0, duration: 110, easing: Easing.in(Easing.quad), useNativeDriver: nd }).start(() => {
      setShown(want);
      Animated.timing(sx, { toValue: 1, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: nd }).start();
    });
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps

  const press = () => {
    if (!live) return;
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    if (!flipped) setFlipped(true);
    else { setFlipped(false); onPress!(); }
  };

  const face = (
    <View style={[styles.cardFace, { borderColor: tint }]}>
      <View style={[styles.cardFrame, { borderColor: soft }]} />
      <Txt v="number" color={tint} style={[styles.cardIndex, { top: 3, start: 4 }]}>{badge}</Txt>
      <Txt v="number" color={tint} style={[styles.cardIndex, { bottom: 3, end: 4, transform: [{ rotate: '180deg' }] }]}>{badge}</Txt>
      <Icon3D name={emoji} size={small ? 20 : 24} />
    </View>
  );
  const back = (
    <View style={[styles.cardBack, { backgroundColor: used ? color.line : tint }]}>
      <Svg width={cw} height={ch} style={StyleSheet.absoluteFill}>
        {Array.from({ length: 14 }, (_, i) => (
          <Line key={i} x1={i * 9 - ch} y1={ch} x2={i * 9} y2={0} stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={3} />
        ))}
      </Svg>
      <View style={styles.cardBackFrame} />
      <View style={[styles.cardBackSeal, { backgroundColor: used ? color.sunk : '#FFFFFF' }, small ? { width: 24, height: 24, borderRadius: 12 } : null]}>
        <Icon3D name={emoji} size={small ? 17 : 20} style={used ? { opacity: 0.4 } : null} />
      </View>
    </View>
  );

  return (
    <Pressable disabled={!live} onPress={press} accessibilityRole={live ? 'button' : 'text'} accessibilityLabel={label}
      accessibilityHint={flipped ? t('cards.tapAgain') : undefined} style={{ alignItems: 'center', gap: small ? 3 : 5 }}>
      {({ pressed }) => (
        <>
          <View style={[styles.cardGlow, { borderColor: live || state === 'armed' ? tint : 'transparent' }]}>
            <Animated.View style={[styles.card, { width: cw, height: ch, opacity: used ? 0.5 : 1, transform: [{ scaleX: sx }, { translateY: pressed ? 2 : 0 }, { rotate: flipped ? '-4deg' : '0deg' }] }]}>
              {shown ? face : back}
            </Animated.View>
          </View>
          <Txt v="small" color={used ? color.textFaint : tint} numberOfLines={1} style={{ fontSize: 10.5, lineHeight: 13, fontWeight: '800', maxWidth: cw + 22, textAlign: 'center' }}>
            {flipped ? t('cards.tapAgain') : used ? t('cards.used') : label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

/**
 * The turn strip: everyone in a row of circles in seating order. The player on turn has a big circle
 * in the game colour with a soft pulsing glow and the countdown ring round it; three lines run from
 * it down to their three cards (Wild, Streak, Zip It). When the turn changes the big circle moves on.
 * Taps on the circles pick who to silence (Zip It), who said the answer first (open question, host),
 * or (host, otherwise) open "Remove this player?".
 */
function TurnCircle({ view, run, busy, zipping, setZipping, openRank, setOpenRank, onRemove, compact }: {
  view: LiveView; run: (a: ActionInput) => void; busy: boolean;
  zipping: boolean; setZipping: (v: boolean) => void; openRank: number | null; setOpenRank: (rank: number | null) => void;
  onRemove?: (id: string) => void;
  /** Host: a shorter strip (smaller circles and cards, the countdown in the ring) so the board fits without scrolling. */
  compact?: boolean;
}) {
  const { t, rtl } = useApp();
  const L = useLocalized();
  const p = people(view);
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const r = view.round!;
  const host = view.role === 'host';
  const one = !!view.hostOnly;
  const turn = r.finished ? null : r.turn;
  const current = turn && !r.open ? turn.playerId : null;
  const states = new Map(turnStates(view).map((x) => [x.id, x.status]));
  const zipped = new Set(r.zipped ?? []);
  const silencedEver = new Set(view.leaderboard.filter((x) => x.zipped).map((x) => x.id));
  const seats = view.players.map((x) => x.id).filter((id) => r.participants.includes(id)); // seating order

  // Who plays the cards: the player on turn on their own phone, or the host in a one-phone game.
  const playing = !!turn && !r.open && !view.paused && (host ? one : !!view.me?.isMyTurn);
  const cards = current ? view.leaderboard.find((x) => x.id === current) : null;
  const zipTargets = seats.filter((id) => id !== current && !silencedEver.has(id));
  const canWild = playing && cards?.wild === 'available' && !turn!.awaitingStreakDecision;
  const canStreak = playing && cards?.streak === 'available' && turn!.awaitingStreakDecision;
  const canZip = playing && cards?.zip === 'available' && zipTargets.length > 0 && !turn!.awaitingStreakDecision;
  const picking = (zipping && canZip) || (host && r.open && !r.finished && openRank !== null);

  const secs = useSecondsLeft(view);
  const total = view.timer ? Math.max(1, Math.ceil(view.timer.totalMs / 1000)) : 1;
  const frac = secs === null || !turn ? (turn ? 1 : 0) : Math.max(0, Math.min(1, secs / total));
  const arc = turn?.awaitingStreakDecision ? color.streak : secs !== null && secs <= 5 ? color.bad : color.accent;

  // ── layout: everyone fits in one row when there is room; with many players the strip slides so
  // the player on turn stays in the middle (the ones before and after fade out at the edges).
  const W = Math.min(width - space(10), 460);
  const n = Math.max(seats.length, 1);
  const BIG = compact ? (n > 5 ? 74 : 80) : n > 5 ? 92 : 100, RING = compact ? 66 : 88, AV_BIG = compact ? 50 : 70;
  const fitW = n > 1 ? (W - BIG) / (n - 1) : 0;
  const fits = n === 1 || fitW >= 44;
  const SW = fits ? Math.min(68, fitW) : 58; // width of a small seat
  // While someone is on turn, the others shrink and fade so nobody wonders whose turn it is.
  const avSmall = Math.max(current ? 26 : 30, Math.min(current ? (compact ? 30 : 36) : compact ? 36 : 44, SW - 14));
  const curIdx = current ? Math.max(0, seats.indexOf(current)) : -1;
  const startOf = (i: number): number => {
    if (fits) {
      const totalW = (current ? BIG : SW) + (n - 1) * SW;
      const x0 = (W - totalW) / 2;
      return x0 + i * SW + (current && i > curIdx ? BIG - SW : 0);
    }
    // carousel: the player on turn in the middle, the next players after them, the earlier ones before
    const c = curIdx < 0 ? 0 : curIdx;
    let k = (i - c + n) % n; // seats after the current one
    if (k > n / 2) k -= n;   // ...or before it
    if (k === 0) return W / 2 - BIG / 2;
    return k > 0 ? W / 2 + BIG / 2 + (k - 1) * SW : W / 2 - BIG / 2 + k * SW;
  };

  // Seats glide to their new place when the turn moves on.
  const pos = useRef(new Map<string, Animated.Value>()).current;
  // Positions are worked out in reading order, then mirrored for Arabic (the strip itself is laid out left to right).
  const xs = seats.map((id, i) => { const w = id === current ? BIG : SW; const x = startOf(i); return { id, x: rtl ? W - x - w : x }; });
  for (const { id, x } of xs) if (!pos.has(id)) pos.set(id, new Animated.Value(x));
  const key = xs.map((s) => `${s.id}:${Math.round(s.x)}`).join('|');
  useEffect(() => {
    const anims = xs.map(({ id, x }) => Animated.timing(pos.get(id)!, { toValue: x, duration: reduced ? 0 : 380, easing: Easing.out(Easing.cubic), useNativeDriver: false }));
    Animated.parallel(anims).start();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Soft glow round the big circle.
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || !current) { glow.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [current, reduced, glow]);
  // The connector lines draw in after the circle has moved.
  const lines = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    lines.setValue(0);
    Animated.timing(lines, { toValue: 1, duration: reduced ? 0 : 420, delay: reduced ? 0 : 260, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [current, lines, reduced]);

  const onSeat = (id: string) => {
    if (zipping && canZip && zipTargets.includes(id)) { run({ type: 'zip_it', targetId: id, turnSerial: view.turnSerial }); setZipping(false); }
    else if (host && r.open && openRank !== null && !zipped.has(id)) { run({ type: 'claim_open', playerId: id, rank: openRank }); setOpenRank(null); }
    else if (onRemove) onRemove(id);
  };

  // ── the three cards of the player on turn, joined to their circle by three lines
  const CW = compact ? CARD_W_SM : CARD_W, CGAP = compact ? space(4) : space(5);
  const cardList = cards ? [
    { key: 'wild', tint: color.wild, el: (
      <PowerCard small={compact} emoji="joker" label={cards.wild === 'armed' ? t('cards.armed') : t('cards.wild')} tint={color.wild} soft={color.wildSoft} badge={ltr(`×${view.wildMultiplier}`)}
        state={cards.wild} busy={busy} onPress={canWild ? () => run({ type: 'activate_wild', turnSerial: view.turnSerial }) : undefined} />
    ), used: cards.wild === 'used' },
    { key: 'streak', tint: color.streak, el: (
      <PowerCard small={compact} emoji="fire" label={turn?.awaitingStreakDecision && canStreak ? t('cards.streakReady') : t('cards.streak')} tint={color.streak} soft={color.streakSoft} badge="1"
        state={cards.streak === 'used' ? 'used' : canStreak ? 'armed' : 'available'} busy={busy} onPress={canStreak ? () => run({ type: 'activate_streak', turnSerial: view.turnSerial }) : undefined} />
    ), used: cards.streak === 'used' },
    { key: 'zip', tint: color.zip, el: (
      <PowerCard small={compact} emoji="zip" label={t('cards.zip')} tint={color.zip} soft={color.zipSoft} badge="1"
        state={cards.zip === 'used' ? 'used' : 'available'} busy={busy} onPress={canZip ? () => setZipping(true) : undefined} />
    ), used: cards.zip === 'used' },
  ] : [];
  const LH = compact ? 20 : 34; // height of the connector area
  const fromX = (() => {
    if (curIdx < 0) return W / 2;
    const x = startOf(curIdx) + BIG / 2;
    return rtl ? W - x : x;
  })();
  const cardX = (i: number) => {
    const x = W / 2 + (i - 1) * (CW + 22 + CGAP);
    return rtl ? W - x : x;
  };

  let status: React.ReactNode = null;
  if (r.finished) {
    status = <Txt v="h2" center>{t('game.done')}</Txt>;
  } else if (r.open) {
    status = (
      <Row gap={3}>
        <Icon3D name="handshake" size={36} />
        <View style={{ flex: 1 }}>
          <Txt v="h2" color={color.accent}>{t('game.openTitle')}</Txt>
          <Txt v="small" dim>{host ? (openRank !== null ? t('game.openPicked', { rank: openRank }) : t('game.openPickHint')) : t('game.openPlayerHint')}</Txt>
        </View>
      </Row>
    );
  } else if (zipping && canZip) {
    status = (
      <Row gap={3}>
        <Icon3D name="zip" size={36} />
        <Txt v="h2" style={{ flex: 1 }}>{t('cards.zipWho')}</Txt>
        <Pressable onPress={() => setZipping(false)} accessibilityRole="button" style={styles.cancelChip}><Txt v="small" style={{ fontWeight: '700' }}>{t('common.cancel')}</Txt></Pressable>
      </Row>
    );
  } else if (turn?.awaitingStreakDecision) {
    const last = [...r.attempts].reverse().find((a) => !a.voided && a.playerId === current && a.outcome === 'correct');
    status = (
      <Row gap={3} style={{ justifyContent: 'center' }}>
        <Icon3D name="check" size={36} />
        {last ? <Txt v="hero" color={last.points < 0 ? color.bad : color.accent} style={{ fontSize: 36, lineHeight: 42 }}>{ltr(last.points > 0 ? `+${last.points}` : `${last.points}`)}</Txt> : null}
        {last ? <Txt numberOfLines={2} style={{ fontWeight: '700', flexShrink: 1 }}>{ltr(`#${last.rank}`)} {last.text ? L(last.text) : ''}</Txt> : null}
      </Row>
    );
  } else if (turn) {
    const mine = current === view.me?.playerId;
    status = (
      <Row gap={3} style={{ justifyContent: 'center' }}>
        <View style={{ flexShrink: 1, alignItems: 'center' }}>
          <Txt v="small" dim center style={{ fontWeight: '600' }}>{turn.attemptNo === 2 ? t('game.secondAttempt') : mine ? t('game.yourTurn') : t('game.turnOf')}</Txt>
          <Txt v="h2" center numberOfLines={1} style={{ fontSize: 22, lineHeight: 28 }}>{mine ? t('common.you') : p.name(current)}</Txt>
        </View>
        {secs !== null ? (
          <Row gap={1} style={{ alignItems: 'baseline', direction: 'ltr' }}>
            <Txt v="number" color={timeTint(secs)} style={{ fontSize: 32, lineHeight: 36 }}>{secs}</Txt>
            <Txt v="number" color={color.textDim} style={{ fontSize: 15, lineHeight: 19 }}>{t('game.sec')}</Txt>
          </Row>
        ) : null}
      </Row>
    );
  }

  // Host: the turn card is not needed. The countdown sits on the ring, and the bar at the bottom says the rest.
  if (compact && turn && !r.open && !(zipping && canZip)) status = null;

  const STRIP_H = RING + 34;
  const C = 2 * Math.PI * (RING / 2 - 4);
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: W, height: STRIP_H, overflow: 'hidden', direction: 'ltr' }}>
        {seats.map((id, i) => {
          const big = id === current;
          const w = big ? BIG : SW;
          const isZipped = zipped.has(id);
          const pickable = picking && (zipping ? zipTargets.includes(id) : !isZipped);
          const tappable = pickable || (!picking && !!onRemove);
          const dim = !!current && !big && !pickable;
          return (
            <Animated.View key={id} style={{ position: 'absolute', bottom: 0, left: pos.get(id)!, width: w, alignItems: 'center', zIndex: big ? 2 : 1 }}>
              {big ? (
                <View pointerEvents="none" style={{ position: 'absolute', top: (STRIP_H - 34 - RING) / 2 - 2, width: RING, height: RING, alignItems: 'center', justifyContent: 'center' }}>
                  <Animated.View style={[styles.halo, { width: RING, height: RING, borderRadius: RING / 2,
                    opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                    transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.25] }) }] }]} />
                  <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
                    <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 4} fill={color.tint} stroke={color.sunk} strokeWidth={6} />
                    {turn ? (
                      <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 4} fill="none" stroke={arc} strokeWidth={6} strokeLinecap="round"
                        strokeDasharray={`${Math.max(0.01, frac * C)} ${C}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
                    ) : null}
                  </Svg>
                  {compact && turn && secs !== null ? (
                    <View style={[styles.ringTimer, { borderColor: arc }]}>
                      <Txt v="number" color={turn.awaitingStreakDecision ? color.streak : timeTint(secs)} style={{ fontSize: 13, lineHeight: 16 }}>{ltr(`${secs}`)}</Txt>
                    </View>
                  ) : null}
                </View>
              ) : null}
              <View style={big ? { marginTop: (STRIP_H - 34 - RING) / 2 - 2 + (RING - AV_BIG) / 2 } : dim ? styles.seatDim : null}>
                <Seat view={view} id={id} size={big ? AV_BIG : avSmall} w={w} status={states.get(id) ?? 'waiting'} current={big}
                  zipped={isZipped} pickable={pickable} picked={false} onPress={tappable ? () => onSeat(id) : undefined} />
              </View>
            </Animated.View>
          );
        })}
        {!fits ? (
          <Svg width={W} height={STRIP_H} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <LinearGradient id="fadeL" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={color.bg} stopOpacity={1} /><Stop offset="1" stopColor={color.bg} stopOpacity={0} /></LinearGradient>
              <LinearGradient id="fadeR" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={color.bg} stopOpacity={0} /><Stop offset="1" stopColor={color.bg} stopOpacity={1} /></LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={36} height={STRIP_H} fill="url(#fadeL)" />
            <Rect x={W - 36} y={0} width={36} height={STRIP_H} fill="url(#fadeR)" />
          </Svg>
        ) : null}
      </View>
      {cardList.length ? (
        <>
          <Animated.View pointerEvents="none" style={{ width: W, height: LH, opacity: lines }}>
            <Svg width={W} height={LH}>
              {cardList.map((c, i) => {
                const x2 = cardX(i);
                const d = `M ${fromX} 0 C ${fromX} ${LH * 0.55}, ${x2} ${LH * 0.45}, ${x2} ${LH}`;
                return (
                  <Fragment key={c.key}>
                    <Path d={d} stroke={c.used ? color.line : c.tint} strokeWidth={c.used ? 2 : 3} strokeLinecap="round" fill="none" strokeDasharray={c.used ? '3 5' : undefined} />
                    <Circle cx={x2} cy={LH - 2} r={3.5} fill={c.used ? color.line : c.tint} />
                  </Fragment>
                );
              })}
              <Circle cx={fromX} cy={2} r={4.5} fill={color.accent} />
            </Svg>
          </Animated.View>
          <Row gap={0} style={{ justifyContent: 'center', gap: CGAP }}>
            {cardList.map((c) => <View key={c.key} style={{ width: CW + 22, alignItems: 'center' }}>{c.el}</View>)}
          </Row>
        </>
      ) : null}
      {status ? <View style={[styles.statusCard, view.me?.isMyTurn ? { backgroundColor: color.tint, borderColor: color.accent } : null]}>{status}</View> : null}
      {zipping && canZip ? (
        // Zip It: a page of its own over the whole screen, so the host sees only this choice,
        // with every player who can be silenced (no scrolling along the row).
        <Modal visible transparent animationType="fade" onRequestClose={() => setZipping(false)}>
          <DirectionRoot>
            <View style={styles.zipPage}>
              <View style={{ width: '100%', maxWidth: 560, alignItems: 'center' }}>
                <Icon3D name="zip" size={64} />
                <Gap h={3} />
                <Txt v="hero" center style={{ fontSize: 30, lineHeight: 38 }}>{t('cards.zipWho')}</Txt>
                <Gap h={1} />
                <Txt v="small" dim center>{t('cards.zipEffect')}</Txt>
                <Gap h={5} />
                <ScrollView style={{ flexGrow: 0, maxHeight: height * 0.6, width: '100%' }} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.pickGrid, { rowGap: space(4), columnGap: space(2), paddingVertical: space(2) }]}>
                  {zipTargets.map((id) => (
                    <Seat key={id} view={view} id={id} size={60} w={88} status="waiting" current={false}
                      zipped={false} pickable picked={false} onPress={() => onSeat(id)} />
                  ))}
                </ScrollView>
                <Gap h={5} />
                <Button label={t('common.cancel')} icon="x" kind="secondary" onPress={() => setZipping(false)} />
              </View>
            </View>
          </DirectionRoot>
        </Modal>
      ) : null}
      {picking && !zipping && !fits ? (
        // Too many players for one row (the strip only shows those near the player on turn): while
        // choosing who said an open answer first, everyone who can be chosen is laid out here.
        <View style={[styles.pickGrid, { width: W }]}>
          {seats.filter((id) => !zipped.has(id)).map((id) => (
            <Seat key={id} view={view} id={id} size={42} w={70} status={states.get(id) ?? 'waiting'} current={false}
              zipped={zipped.has(id)} pickable picked={false} onPress={() => onSeat(id)} />
          ))}
        </View>
      ) : null}
      {!compact || zipped.size ? (
        <Row gap={3} style={{ justifyContent: 'center', flexWrap: 'wrap', marginTop: space(2) }}>
          {compact ? null : <Txt v="small" dim style={{ fontWeight: '600' }}>{t('game.lap', { n: r.lap })}</Txt>}
          {[...zipped].map((id) => <Txt key={id} v="small" color={color.zip} style={{ fontWeight: '600' }}>{compact ? '' : '· '}{t('game.zippedNote', { name: p.name(id) })}</Txt>)}
        </Row>
      ) : null}
      {host && onRemove && !picking && !compact ? <Txt v="small" faint center style={{ fontSize: 11, marginTop: 2 }}>{t('remove.seatHint')}</Txt> : null}
      {view.me && zipped.has(view.me.playerId) ? <><Gap h={2} /><Banner tone="warn" icon="e:zip" text={t('cards.zippedMe')} /></> : null}
    </View>
  );
}

/** "Answer board · Tap what the player said", the +20 / trap key, and (host) "already said". */
function BoardHeader({ view, run, busy, compact }: { view: LiveView; run: (a: ActionInput) => void; busy: boolean; compact?: boolean }) {
  const { t } = useApp();
  const host = view.role === 'host';
  const r = view.round!;
  const canClaimed = host && !!r.turn && !r.turn.awaitingStreakDecision && !r.open && !r.finished && r.claimedCount > 0;
  const claimed = canClaimed ? (
    <Pressable disabled={busy} onPress={() => run({ type: 'reject', reason: 'already_claimed', turnSerial: view.turnSerial })} accessibilityRole="button" hitSlop={8}
      style={({ pressed }) => [styles.claimedLink, compact ? { marginTop: 0, height: 28 } : null, { opacity: pressed ? 0.6 : 1 }]}>
      <Feather name="copy" size={14} color={color.accentDeep} />
      <Txt v="small" color={color.accentDeep} style={styles.chipText}>{t('game.alreadyClaimed')}</Txt>
    </Pressable>
  ) : null;
  if (compact) {
    // Host: one short row (no title, no hint) so the board sits right under the players.
    return (
      <Row style={{ justifyContent: 'space-between', marginBottom: space(2), minHeight: 28 }}>
        {claimed ?? <View />}
        <Row gap={1.5}>
          <View style={[styles.keyChip, { backgroundColor: color.goldSoft }]}><Icon3D name="glowstar" size={15} /><Txt v="small" color={color.goldInk} style={styles.chipText}>+20</Txt></View>
          <View style={[styles.keyChip, { backgroundColor: color.badSoft }]}><Icon3D name="trap" size={15} /><Txt v="small" color={color.badInk} style={styles.chipText}>{t('game.trap')}</Txt></View>
        </Row>
      </Row>
    );
  }
  return (
    <View style={{ marginTop: space(2), marginBottom: space(2.5) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2" numberOfLines={1} style={{ fontSize: 16, lineHeight: 22, flexShrink: 1 }}>{t('game.boardTitle')}</Txt>
        <Row gap={1.5}>
          <View style={[styles.keyChip, { backgroundColor: color.goldSoft }]}><Icon3D name="glowstar" size={15} /><Txt v="small" color={color.goldInk} style={styles.chipText}>+20</Txt></View>
          <View style={[styles.keyChip, { backgroundColor: color.badSoft }]}><Icon3D name="trap" size={15} /><Txt v="small" color={color.badInk} style={styles.chipText}>{t('game.trap')}</Txt></View>
        </Row>
      </Row>
      {host ? <Txt v="small" dim numberOfLines={2} style={{ fontSize: 12, marginTop: 2 }}>{t('game.boardHint')}</Txt> : null}
      {claimed}
    </View>
  );
}

/**
 * The host's buttons, fixed at the bottom: Wrong | Pass, Open to all | End question. After a correct
 * answer it becomes the Streak decision: "{name} got it! Another answer?", with the countdown.
 */
function HostDock({ view, run, busy, openRank, bottom }: { view: LiveView; run: (a: ActionInput) => void; busy: boolean; openRank: number | null; bottom: number }) {
  const { t } = useApp();
  const p = people(view);
  const r = view.round;
  const turn = r?.turn;
  const [more, setMore] = useState(false); // the ⋯ button: Open to everyone, End question
  useEffect(() => { setMore(false); }, [view.turnSerial]);
  if (!r || r.finished || (!turn && !r.open)) return null;
  const one = !!view.hostOnly; // one-phone game: the host plays the cards for whoever is on turn
  let body: React.ReactNode;
  if (r.open) {
    body = (
      <>
        <Banner tone="info" icon="e:handshake" text={openRank !== null ? t('game.openPicked', { rank: openRank }) : t('game.openPickHint')} />
        <EndQuestion run={run} busy={busy} />
      </>
    );
  } else if (turn!.awaitingStreakDecision) {
    const name = p.name(turn!.playerId);
    const card = view.leaderboard.find((x) => x.id === turn!.playerId);
    body = (
      <>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Txt v="h2" style={{ fontSize: 18, lineHeight: 24 }}>{t('game.gotIt', { name })}</Txt>
            <Txt v="small" dim>{one ? t('game.streakGives') : t('game.streakOffered', { name })}</Txt>
          </View>
          <CountdownPill view={view} kind="streak" />
        </Row>
        {one && card?.streak === 'available' ? (
          <Button label={t('game.useStreakMore')} icon="e:fire" kind="streak" busy={busy} onPress={() => run({ type: 'activate_streak', turnSerial: view.turnSerial })} />
        ) : null}
        <Row gap={2.5}>
          <Button label={t('game.nextPlayer')} icon="skip-forward" style={{ flex: 1 }} busy={busy} onPress={() => run({ type: 'end_turn', turnSerial: view.turnSerial })} />
          <View style={{ flex: 1 }}><EndQuestion run={run} busy={busy} /></View>
        </Row>
      </>
    );
  } else {
    // The first pass in a question is free; after that each pass costs a point.
    const passedBefore = r.attempts.some((a) => a.playerId === turn!.playerId && a.outcome === 'passed' && !a.voided);
    body = (
      <>
        {more ? (
          <Row gap={2.5}>
            <Button label={t('game.openToAll')} icon="account-group" kind="secondary" size="sm" style={{ flex: 1 }} disabled={busy} onPress={() => run({ type: 'open_floor', turnSerial: view.turnSerial })} />
            <View style={{ flex: 1 }}><EndQuestion run={run} busy={busy} /></View>
          </Row>
        ) : null}
        <Row gap={2.5}>
          <Button label={t('game.wrong')} icon="x" kind="danger" style={{ flex: 1.25 }} busy={busy} onPress={() => run({ type: 'reject', reason: 'incorrect', turnSerial: view.turnSerial })} />
          <Button label={passedBefore ? t('game.passCost') : t('game.passFree')} icon="skip-forward" kind="ghost" style={{ flex: 1 }} disabled={busy} onPress={() => run({ type: 'reject', reason: 'pass', turnSerial: view.turnSerial })} />
          <Pressable onPress={() => setMore((m) => !m)} accessibilityRole="button" accessibilityLabel={t('game.moreActions')} accessibilityState={{ expanded: more }}
            style={({ pressed }) => [styles.moreBtn, more ? { backgroundColor: color.tint, borderColor: color.accent } : null, { opacity: pressed ? 0.7 : 1 }]}>
            <Feather name={more ? 'x' : 'more-horizontal'} size={22} color={color.text} />
          </Pressable>
        </Row>
        {!one && view.online[turn!.playerId] === false ? (
          <Button label={`${t('game.skip')} · ${p.name(turn!.playerId)}`} icon="user-x" kind="ghost" size="sm" disabled={busy} onPress={() => run({ type: 'skip_turn', turnSerial: view.turnSerial })} />
        ) : null}
      </>
    );
  }
  return (
    <View style={[styles.dock, { paddingTop: space(3), paddingBottom: bottom + space(3) }]}>
      <View style={[styles.max, { gap: space(2.5) }]}>{body}</View>
    </View>
  );
}

/**
 * After a correct answer, a dark bar at the top for 5 seconds: who, which answer, the points, and
 * Undo (gives the turn back, as the undo in the answer list does).
 */
function UndoToast({ view, run, top }: { view: LiveView; run: (a: ActionInput) => void; top: number }) {
  const { t } = useApp();
  const L = useLocalized();
  const p = people(view);
  const r = view.round;
  const last = r ? [...r.attempts].reverse().find((a) => !a.voided) : undefined;
  const [shown, setShown] = useState<string | null>(null);
  const seen = useRef<string | null>(last?.id ?? null);
  useEffect(() => {
    if (!last || last.id === seen.current) return;
    seen.current = last.id;
    if (last.outcome !== 'correct') return;
    setShown(last.id);
    const id = setTimeout(() => setShown((s) => (s === last.id ? null : s)), 5000);
    return () => clearTimeout(id);
  }, [last?.id]);
  if (!last || shown !== last.id || last.outcome !== 'correct') return null;
  return (
    <View style={[styles.undoToast, { top: top + space(3) }]}>
      <Avatar name={p.name(last.playerId)} tint={p.tint(last.playerId)} emoji={p.emoji(last.playerId)} size={30} />
      <View style={{ flex: 1 }}>
        <Txt v="small" color="#FFFFFF" numberOfLines={1} style={{ fontWeight: '700' }}>{p.name(last.playerId)} · {ltr(`#${last.rank}`)} {last.text ? L(last.text) : ''}</Txt>
        <Txt v="small" color="#7CD3A0" style={{ fontSize: 11.5, lineHeight: 15 }}>{t('game.addedToScore')}</Txt>
      </View>
      <Txt v="number" color={last.points < 0 ? '#F2A79C' : '#7CD3A0'}>{ltr(last.points > 0 ? `+${last.points}` : `${last.points}`)}</Txt>
      <Pressable onPress={() => { run({ type: 'void_attempt', attemptId: last.id, replayTurn: true }); setShown(null); }} accessibilityRole="button" style={styles.undoBtn}>
        <Feather name="rotate-ccw" size={15} color="#FFFFFF" />
        <Txt v="small" color="#FFFFFF" style={styles.chipText}>{t('game.undo')}</Txt>
      </Pressable>
    </View>
  );
}

/** The host can end (skip) the question at any time. Two taps, so it is never hit by accident. */
function EndQuestion({ run, busy }: { run: (a: ActionInput) => void; busy: boolean }) {
  const { t } = useApp();
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const id = setTimeout(() => setSure(false), 4000); return () => clearTimeout(id); }, [sure]);
  return (
    <Button
      label={sure ? t('game.endQuestionSure') : t('game.endQuestion')}
      icon="flag" kind={sure ? 'gold' : 'ghost'} size="sm" disabled={busy}
      onPress={() => { if (sure) { setSure(false); run({ type: 'end_question' }); } else setSure(true); }}
    />
  );
}

/** Host: the answer the player typed, and a one-tap confirm when it matches one on the list. */
function TypedCard({ view, run, busy }: { view: LiveView; run: (a: ActionInput) => void; busy: boolean }) {
  const { t } = useApp();
  const L = useLocalized();
  const p = people(view);
  const r = view.round!;
  const turn = r.turn!;
  const slot = r.suggestedRank ? r.slots.find((x) => x.rank === r.suggestedRank) : null;
  return (
    <Card style={{ marginBottom: space(3), borderColor: color.gold, borderWidth: 2 }}>
      <Row gap={2}>
        <Feather name="pencil" size={18} color={color.gold} />
        <Txt v="small" dim>{t('answer.typedBy', { name: p.name(turn.playerId) })}</Txt>
      </Row>
      <Txt v="title" auto style={{ marginTop: space(1) }}>“{turn.typed}”</Txt>
      {slot ? (
        <>
          <Gap h={3} />
          {slot.claimedBy ? (
            <Button label={t('answer.matchClaimed', { rank: slot.rank })} icon="copy" kind="secondary" disabled={busy}
              onPress={() => run({ type: 'reject', reason: 'already_claimed', turnSerial: view.turnSerial })} />
          ) : (
            <Button label={t('answer.confirmMatch', { rank: slot.rank, answer: L(slot.text) })} icon="check" size="lg" busy={busy}
              onPress={() => run({ type: 'confirm', rank: slot.rank, turnSerial: view.turnSerial })} />
          )}
        </>
      ) : <Txt v="small" faint style={{ marginTop: space(1) }}>{t('answer.noMatch')}</Txt>}
    </Card>
  );
}

/** The first game on this phone: a one-time tip on how the cards work (closed with ✕, never shown again). */
function CardTip() {
  const { t } = useApp();
  const [show, setShow] = useState(false);
  useEffect(() => { storage.get('outrank.cardTipSeen').then((v) => setShow(!v)); }, []);
  if (!show) return null;
  const close = () => { setShow(false); storage.set('outrank.cardTipSeen', '1'); };
  return (
    <View style={styles.tip}>
      <Icon3D name="joker" size={26} />
      <Txt v="small" style={{ flex: 1, fontWeight: '600', lineHeight: 19 }}>{t('intro.cardTip')}</Txt>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10}>
        <Feather name="x" size={18} color={color.textDim} />
      </Pressable>
    </View>
  );
}

/** A player's own phone. `turn`: the open-question note and "Your turn" box (above the board). `hand`: their three cards (under it). */
function PlayerPanel({ view, run, busy, onZip, part }: { view: LiveView; run: (a: ActionInput) => void; busy: boolean; onZip: () => void; part: 'turn' | 'hand' }) {
  const { t } = useApp();
  const { width } = useWindowDimensions();
  const me = view.me;
  if (!me) return null;
  const turn = view.round?.turn;
  const mine = me.isMyTurn && !!turn;
  const cardW = Math.min(104, Math.floor((width - space(8) - space(6)) / 3));
  if (part === 'hand') {
    return (
      <View style={{ marginTop: space(4) }}>
        <CardTip />
        <Txt v="label" faint style={{ marginBottom: space(2) }}>{t('cards.yourCards')}</Txt>
        <Row style={{ justifyContent: 'center', gap: space(3) }}>
          <HandCard
            title={t('cards.wild')} effect={t('cards.wildEffect', { n: view.wildMultiplier })} tint={color.wild} soft={color.wildSoft} emoji="joker"
            badge={ltr(`×${view.wildMultiplier}`)} state={me.wild} w={cardW}
            canUse={me.canActivateWild} busy={busy} onUse={() => run({ type: 'activate_wild', turnSerial: view.turnSerial })}
          />
          <HandCard
            title={t('cards.streak')} effect={t('cards.streakEffect')} tint={color.streak} soft={color.streakSoft} emoji="fire"
            badge="1" state={me.streak} w={cardW}
            canUse={me.canActivateStreak} busy={busy} onUse={() => run({ type: 'activate_streak', turnSerial: view.turnSerial })}
          />
          <HandCard
            title={t('cards.zip')} effect={t('cards.zipEffect')} tint={color.zip} soft={color.zipSoft} emoji="zip"
            badge="1" state={me.zip} w={cardW}
            canUse={me.canZip} busy={busy} onUse={onZip}
          />
        </Row>
      </View>
    );
  }
  return (
    <View style={{ marginBottom: space(2) }}>
      {view.round?.open && !view.round.finished ? <><Banner tone="info" icon="account-group" text={t('game.openPlayerHint')} /><Gap h={2} /></> : null}
      {/* "Your turn" itself is in the bar pinned at the top; here only the Streak choice needs buttons. */}
      {mine && turn!.awaitingStreakDecision ? (
        <Pulse active={!turn!.awaitingStreakDecision}>
          <Card glow={color.accent}>
            <Txt v="h2" color={color.accent}>
              {turn!.awaitingStreakDecision ? t('game.streakOfferedMe') : turn!.attemptNo === 2 ? t('game.secondAttemptMe') : t('game.yourTurn')}
            </Txt>
            {turn!.awaitingStreakDecision ? (
              <>
                <Gap h={3} />
                <Row gap={2}>
                  <Button label={t('game.useStreak')} icon="repeat" kind="streak" style={{ flex: 1 }} busy={busy} disabled={!me.canActivateStreak} onPress={() => run({ type: 'activate_streak', turnSerial: view.turnSerial })} />
                  <Button label={t('game.finishTurn')} kind="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => run({ type: 'end_turn', turnSerial: view.turnSerial })} />
                </Row>
              </>
            ) : null}
          </Card>
        </Pulse>
      ) : null}
      {mine && view.practice && !turn!.awaitingStreakDecision ? <PracticeHost view={view} /> : null}
    </View>
  );
}

/** Practice games only: you rule on your own answer, as the host would. */
function PracticeHost({ view }: { view: LiveView }) {
  const { t, errorText } = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const r = view.round!;
  const send = async (action: ActionInput) => {
    setBusy(true);
    setMsg(null);
    try { const res = await api<{ ok: boolean; error?: string }>('POST', `/dev/games/${view.gameId}/host-act`, action); if (!res.ok && res.error) setMsg(errorText(res.error)); }
    catch (e) { setMsg(errorText(e)); }
    setBusy(false);
  };
  return (
    <Card style={{ marginTop: space(3), borderStyle: 'dashed', borderColor: color.streak }}>
      <Txt v="label" color={color.streak}>{t('practice.panel')}</Txt>
      <Txt v="small" dim>{t('practice.panelHint')}</Txt>
      <Gap h={3} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        {r.slots.map((s) => {
          const taken = !!s.claimedBy;
          return (
            <Pressable key={s.rank} disabled={taken || busy} onPress={() => send({ type: 'confirm', rank: s.rank, turnSerial: view.turnSerial })}
              accessibilityRole="button" accessibilityLabel={`#${s.rank}`}
              style={({ pressed }) => ({ width: 46, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: taken ? color.surface2 : rankColorOf(s.rank) + '22', borderWidth: 1, borderColor: taken ? color.line : rankColorOf(s.rank), opacity: taken ? 0.4 : pressed ? 0.7 : 1 })}>
              <Txt v="number" style={{ fontSize: 15 }} color={taken ? color.textFaint : rankColorOf(s.rank)}>{s.rank}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Gap h={3} />
      <Row gap={2}>
        <Button label={t('game.wrong')} icon="x" kind="danger" size="sm" style={{ flex: 1 }} disabled={busy} onPress={() => send({ type: 'reject', reason: 'incorrect', turnSerial: view.turnSerial })} />
        <Button label={t('game.pass')} icon="skip-forward" kind="streak" size="sm" style={{ flex: 1 }} disabled={busy} onPress={() => send({ type: 'reject', reason: 'pass', turnSerial: view.turnSerial })} />
      </Row>
      {msg ? <Txt v="small" color={color.bad} style={{ marginTop: space(2) }}>{msg}</Txt> : null}
    </Card>
  );
}

/**
 * A card in your hand (your own phone), drawn as a trading card: name bar, picture window, effect
 * text. It lies face down; the first tap turns it over so you can read it, the second tap plays it
 * (on your turn). It turns back by itself after a few seconds.
 */
function HandCard({ title, effect, tint, soft, emoji, badge, state, canUse, onUse, busy, w }: {
  title: string; effect: string; tint: string; soft: string; emoji: Icon3DName; badge: string;
  state: 'available' | 'armed' | 'used'; canUse: boolean; onUse: () => void; busy: boolean; w: number;
}) {
  const { t } = useApp();
  const reduced = useReducedMotion();
  const used = state === 'used';
  const armed = state === 'armed';
  const h = Math.round(w * 1.4);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => { if (used) setFlipped(false); }, [used]);
  useEffect(() => {
    if (!flipped) return;
    const id = setTimeout(() => setFlipped(false), 5000);
    return () => clearTimeout(id);
  }, [flipped]);
  const want = flipped || armed;
  const [shown, setShown] = useState(want);
  const sx = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (want === shown) return;
    if (reduced) { setShown(want); return; }
    const nd = Platform.OS !== 'web';
    Animated.timing(sx, { toValue: 0, duration: 120, easing: Easing.in(Easing.quad), useNativeDriver: nd }).start(() => {
      setShown(want);
      Animated.timing(sx, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: nd }).start();
    });
  }, [want]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = !used && !armed && !busy;
  const press = () => {
    if (!live) return;
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    if (!flipped) { setFlipped(true); return; }
    setFlipped(false);
    if (canUse) onUse();
  };
  const caption = used ? t('cards.used') : armed ? t('cards.armed') : flipped ? (canUse ? t('cards.tapAgain') : t('cards.onlyYourTurn')) : title;

  const dark = shade(tint, -0.35);
  const light = shade(tint, 0.35);
  const gid = `hc${title.length}${tint.slice(1)}`; // gradient ids, unique per card colour
  const nameH = Math.round(h * 0.13);
  const artH = Math.round(h * 0.4);
  const face = (
    <View style={{ flex: 1 }}>
      {/* metal frame and parchment */}
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${gid}f`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={light} /><Stop offset="0.5" stopColor={tint} /><Stop offset="1" stopColor={dark} />
          </LinearGradient>
          <LinearGradient id={`${gid}g`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFF3C4" /><Stop offset="0.5" stopColor="#E3B54A" /><Stop offset="1" stopColor="#B8862A" />
          </LinearGradient>
        </Defs>
        <Rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} rx={10} fill={`url(#${gid}f)`} stroke={`url(#${gid}g)`} strokeWidth={1.5} />
        <Rect x={4.5} y={4.5} width={w - 9} height={h - 9} rx={6.5} fill="#FFF8E6" stroke={`url(#${gid}g)`} strokeWidth={1.2} />
      </Svg>
      {/* art window: glow, light rays and the card's picture */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 8, right: 8, top: 8 + nameH + 3, height: artH, borderRadius: 4, borderWidth: 1.2, borderColor: dark, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={w - 16} height={artH} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id={`${gid}a`} cx="0.5" cy="0.5" r="0.75">
              <Stop offset="0" stopColor="#FFFFFF" /><Stop offset="0.5" stopColor={soft} /><Stop offset="1" stopColor={tint} stopOpacity={0.6} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w - 16} height={artH} fill={`url(#${gid}a)`} />
          {Array.from({ length: 12 }, (_, i) => {
            const cx = (w - 16) / 2, cy = artH / 2, ang = (i / 12) * Math.PI * 2;
            return <Line key={i} x1={cx} y1={cy} x2={cx + Math.cos(ang) * w} y2={cy + Math.sin(ang) * w} stroke="#FFFFFF" strokeOpacity={0.4} strokeWidth={3} />;
          })}
        </Svg>
        <Icon3D name={emoji} size={Math.round(w * 0.44)} />
      </View>
      {/* name bar */}
      <View style={[styles.hcName, { position: 'absolute', top: 8, left: 8, right: 8, height: nameH, backgroundColor: dark }]}>
        <Txt numberOfLines={1} color="#FFFFFF" style={{ flex: 1, fontSize: Math.max(10, w * 0.12), lineHeight: nameH, fontWeight: '900' }}>{title}</Txt>
        <View style={[styles.hcBadge, { borderColor: '#E3B54A' }]}><Txt v="number" color={dark} style={{ fontSize: 9, lineHeight: 11 }}>{badge}</Txt></View>
      </View>
      {/* type line and effect text */}
      <View style={{ position: 'absolute', left: 8, right: 8, top: 8 + nameH + 3 + artH + 3, bottom: 8 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 2 }}>
          <Txt color={dark} style={{ fontSize: 7.5, lineHeight: 9, fontWeight: '800' }}>{t('cards.powerType')}</Txt>
          <Txt color="#C8962E" style={{ fontSize: 7.5, lineHeight: 9 }}>★★★</Txt>
        </Row>
        <View style={[styles.hcText, { borderColor: shade(tint, 0.2) }]}>
          <Txt numberOfLines={4} center color={color.text} style={{ fontSize: 8.5, lineHeight: 10.5 }}>{effect}</Txt>
        </View>
      </View>
    </View>
  );
  const backFill = used ? color.line : tint;
  const back = (
    <View style={{ flex: 1 }}>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${gid}b`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={used ? color.line : shade(backFill, 0.15)} /><Stop offset="1" stopColor={used ? color.textFaint : shade(backFill, -0.45)} />
          </LinearGradient>
          <LinearGradient id={`${gid}k`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFF3C4" /><Stop offset="0.5" stopColor="#E3B54A" /><Stop offset="1" stopColor="#B8862A" />
          </LinearGradient>
        </Defs>
        <Rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} rx={10} fill={`url(#${gid}b)`} stroke={used ? color.line : `url(#${gid}k)`} strokeWidth={1.5} />
        {/* diamond lattice */}
        {Array.from({ length: 16 }, (_, i) => (
          <Line key={`a${i}`} x1={i * 14 - h} y1={h} x2={i * 14} y2={0} stroke="#FFFFFF" strokeOpacity={0.1} strokeWidth={1.2} />
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <Line key={`b${i}`} x1={i * 14 - h} y1={0} x2={i * 14} y2={h} stroke="#FFFFFF" strokeOpacity={0.1} strokeWidth={1.2} />
        ))}
        <Rect x={5} y={5} width={w - 10} height={h - 10} rx={7} fill="none" stroke={used ? '#FFFFFF66' : `url(#${gid}k)`} strokeWidth={1.4} />
        <Circle cx={w / 2} cy={h / 2 - 6} r={w * 0.3} fill={used ? color.sunk : '#FFF8E6'} stroke={used ? color.line : `url(#${gid}k)`} strokeWidth={3} />
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: h / 2 - 6 - w * 0.3, height: w * 0.6, alignItems: 'center', justifyContent: 'center' }}>
        <Icon3D name={emoji} size={Math.round(w * 0.36)} style={used ? { opacity: 0.4 } : null} />
      </View>
      <Txt center color={used ? color.textFaint : '#FFE9A8'} style={{ position: 'absolute', left: 0, right: 0, bottom: 10, fontSize: 8, lineHeight: 10, letterSpacing: 2, fontWeight: '900' }}>OUTRANK</Txt>
      {used ? (
        <View pointerEvents="none" style={styles.hcUsed}><Feather name="close-thick" size={16} color="#FFFFFF" /></View>
      ) : null}
    </View>
  );

  return (
    <Pressable disabled={!live} onPress={press} accessibilityRole={live ? 'button' : 'text'}
      accessibilityLabel={`${title}: ${effect}`} accessibilityHint={flipped && canUse ? t('cards.tapAgain') : undefined}
      style={{ alignItems: 'center', gap: 6 }}>
      {({ pressed }) => (
        <>
          <View style={[styles.hcGlow, { borderColor: armed || (flipped && canUse) ? tint : 'transparent' }]}>
            <Animated.View style={{ width: w, height: h, borderRadius: 10, opacity: used ? 0.55 : 1, ...shadow.card,
              transform: [{ scaleX: sx }, { translateY: pressed ? 2 : flipped ? -6 : 0 }, { rotate: flipped ? '-3deg' : '0deg' }] }}>
              {shown ? face : back}
            </Animated.View>
          </View>
          <Txt v="small" numberOfLines={1} color={used ? color.textFaint : tint} style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', maxWidth: w + 12, textAlign: 'center' }}>
            {caption}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

/** Every answer of this question, newest first. The host can undo from here. */
export function AnswerFeed({ view, run }: { view: LiveView; run: (a: ActionInput) => void }) {
  const { t } = useApp();
  const L = useLocalized();
  const p = people(view);
  const [undo, setUndo] = useState<string | null>(null);
  const [open, setOpen] = useState(false); // the moves list starts folded so it does not crowd the screen
  const r = view.round!;
  const list = [...r.attempts].reverse();
  const latestValid = [...r.attempts].reverse().find((a) => !a.voided)?.id;
  if (!list.length) return null;
  const target = list.find((a) => a.id === undo);
  return (
    <View>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.feedToggle, { opacity: pressed ? 0.7 : 1 }]}>
        <Feather name="format-list-bulleted" size={18} color={color.textDim} />
        <Txt v="small" style={{ flex: 1, fontWeight: '700' }}>{t('feed.toggle', { n: list.length })}</Txt>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={color.textDim} />
      </Pressable>
      {open ? list.map((a) => {
        const tone = a.voided ? color.textFaint : a.outcome === 'correct' ? (a.cancelledByStreak ? color.bad : a.points < 0 ? color.bad : color.good) : color.bad;
        const label = a.outcome === 'correct'
          ? t('feed.correct', { name: p.name(a.playerId), rank: a.rank ?? '?', answer: a.text ? L(a.text) : '' })
          : a.outcome === 'skipped' ? t('feed.skipped', { name: p.name(a.playerId) })
          : a.outcome === 'passed' ? t('feed.passed', { name: p.name(a.playerId) })
          : a.outcome === 'timed_out' ? t('feed.timeUp', { name: p.name(a.playerId) })
          : a.outcome === 'already_claimed' ? t('feed.claimed', { name: p.name(a.playerId) })
          : t('feed.wrong', { name: p.name(a.playerId) });
        return (
          <Row key={a.id} gap={3} style={[styles.feedRow, a.voided ? { opacity: 0.45 } : null]}>
            <Avatar name={p.name(a.playerId)} tint={p.tint(a.playerId)} emoji={p.emoji(a.playerId)} size={28} />
            <View style={{ flex: 1 }}>
              <Txt v="small" style={a.voided || a.cancelledByStreak ? { textDecorationLine: 'line-through' } : null} numberOfLines={2}>{label}</Txt>
              {a.usedWild || a.usedStreak || a.combo || a.open ? (
                <Row gap={2}>
                  {a.usedWild ? <Txt v="small" color={color.wild}>{t('cards.wild')} {ltr(`×${a.multiplier}`)}</Txt> : null}
                  {a.usedStreak ? <Txt v="small" color={color.streak}>{t('cards.streak')}</Txt> : null}
                  {a.combo ? <Txt v="small" color={color.gold}>{t('feed.comboTag')}</Txt> : null}
                  {a.open ? <Txt v="small" color={color.secondary}>{t('feed.openTag')}</Txt> : null}
                </Row>
              ) : null}
            </View>
            {a.outcome === 'correct' || a.points < 0 ? <Txt v="number" color={a.points < 0 ? color.bad : tone} style={{ fontSize: 15 }}>{ltr(a.points > 0 ? `+${a.points}` : a.points)}</Txt> : <Feather name="x" size={16} color={tone} />}
            {view.role === 'host' && !a.voided ? (
              <Pressable onPress={() => setUndo(a.id)} accessibilityRole="button" accessibilityLabel={t('game.undo')} hitSlop={8} style={styles.undo}>
                <Feather name="rotate-ccw" size={14} color={color.textDim} />
              </Pressable>
            ) : null}
          </Row>
        );
      }) : null}
      <Modal visible={!!target} transparent animationType="fade" onRequestClose={() => setUndo(null)}>
        <DirectionRoot>
          <Pressable style={styles.backdrop} onPress={() => setUndo(null)}>
            <Pressable style={styles.dialog} onPress={() => {}}>
              <Txt v="h2">{t('game.undoTitle', { name: target ? p.name(target.playerId) : '' })}</Txt>
              <Gap h={4} />
              {target && target.id === latestValid ? (
                <><Button label={t('game.undoReplay')} icon="rotate-ccw" onPress={() => { run({ type: 'void_attempt', attemptId: target.id, replayTurn: true }); setUndo(null); }} /><Gap h={2} /></>
              ) : null}
              <Button label={t('game.undoKeep')} kind="secondary" onPress={() => { if (target) run({ type: 'void_attempt', attemptId: target.id, replayTurn: false }); setUndo(null); }} />
              <Gap h={2} />
              <Button label={t('common.cancel')} kind="ghost" onPress={() => setUndo(null)} />
            </Pressable>
          </Pressable>
        </DirectionRoot>
      </Modal>
    </View>
  );
}

function HostMenu({ view, open, onClose, run, sound, onRemove, onHandOver, busy }: {
  view: LiveView; open: boolean; onClose: () => void; run: (a: ActionInput) => void; sound?: { on: boolean; toggle: () => void }; onRemove?: (id: string) => void;
  /** Hand hosting to a player, then sit in their seat (stay) or leave. */
  onHandOver?: (playerId: string, stay: boolean) => void; busy?: boolean;
}) {
  const { t, locale, setLocale, errorText } = useApp();
  const p = people(view);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [pickRemove, setPickRemove] = useState(false);
  // Add a player during the game: phones join with the code; in a one-phone game the host types the name.
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const full = view.players.length >= 16;
  const addOne = async () => {
    const name = newName.trim();
    if (!name || addBusy) return;
    setAddBusy(true);
    setAddMsg(null);
    try {
      if (isLocalGame(view.gameId)) {
        const r = addLocalPlayer(view.gameId, name);
        if (!r.ok) throw new ApiError(r.error, 400);
      } else {
        await api('POST', `/games/${view.gameId}/players`, { name });
      }
      setNewName('');
      setAddMsg({ ok: true, text: t('addLate.added', { name }) });
    } catch (e) {
      setAddMsg({ ok: false, text: errorText(e) });
    }
    setAddBusy(false);
  };
  // Hand over hosting: 'pick' = choose the new host; a player id = choose stay or leave.
  const [hand, setHand] = useState<string | null>(null);
  useEffect(() => { if (!open) { setPickRemove(false); setHand(null); setAdding(false); setAddMsg(null); setNewName(''); } }, [open]);
  const scoreOf = (id: string) => view.leaderboard.find((x) => x.id === id)?.score ?? 0;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <DirectionRoot>
        <Pressable style={styles.backdrop} onPress={() => { setConfirmEnd(false); onClose(); }}>
          <Pressable style={styles.dialog} onPress={() => {}}>
            {adding ? (
              <>
                <Txt v="h2">{t('addLate.title')}</Txt>
                <Txt v="small" dim style={{ marginTop: 2 }}>{view.hostOnly ? t('addLate.hintOne') : t('addLate.hintPhones')}</Txt>
                <Gap h={3} />
                {full ? <Banner tone="warn" text={t('errors.GAME_FULL')} /> : view.hostOnly ? (
                  <Row gap={2}>
                    <TextInput value={newName} onChangeText={(s) => { setNewName(s.slice(0, 20)); setAddMsg(null); }} placeholder={t('lobby.namePlaceholder')} placeholderTextColor={color.textFaint}
                      onSubmitEditing={addOne} returnKeyType="done" blurOnSubmit={false} accessibilityLabel={t('lobby.namePlaceholder')} style={styles.addInput} />
                    <Button label={t('lobby.add')} icon="plus" busy={addBusy} disabled={!newName.trim()} onPress={addOne} />
                  </Row>
                ) : (
                  <View style={{ alignItems: 'center' }}>
                    <QR value={joinLink(view.code)} size={150} />
                    <Gap h={2} />
                    <Txt v="small" dim>{t('lobby.code')}</Txt>
                    <Txt v="hero" style={{ fontSize: 34, lineHeight: 40, letterSpacing: 6, writingDirection: 'ltr' }}>{view.code}</Txt>
                    <Gap h={2} />
                    <Button label={t('lobby.shareBtn')} icon="share-2" kind="secondary"
                      onPress={() => Share.share({ message: t('lobby.shareText', { code: view.code, link: joinLink(view.code) }) }).catch(() => {})} />
                  </View>
                )}
                {addMsg ? <Txt v="small" color={addMsg.ok ? color.accent : color.bad} style={{ marginTop: 6, fontWeight: '700' }}>{addMsg.text}</Txt> : null}
                <Txt v="small" faint style={{ marginTop: 8 }}>{t('addLate.when')}</Txt>
                <Gap h={3} />
                <Button label={t('common.back')} kind="ghost" onPress={() => { setAdding(false); setAddMsg(null); }} />
              </>
            ) : hand === 'pick' && onHandOver ? (
              <>
                <Txt v="h2">{t('handover.pickTitle')}</Txt>
                <Txt v="small" dim style={{ marginTop: 2 }}>{t('handover.pickHint')}</Txt>
                <Gap h={3} />
                <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 6 }}>
                  {view.players.map((pl) => (
                    <Pressable key={pl.id} onPress={() => setHand(pl.id)} accessibilityRole="button" accessibilityLabel={pl.name}
                      style={({ pressed }) => [styles.removeRow, { opacity: pressed ? 0.7 : 1 }]}>
                      <Avatar name={pl.name} tint={p.tint(pl.id)} emoji={p.emoji(pl.id)} size={34} />
                      <Txt numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>{pl.name}</Txt>
                      <Feather name="crown" size={20} color={color.gold} />
                    </Pressable>
                  ))}
                </ScrollView>
                <Gap h={3} />
                <Button label={t('common.back')} kind="ghost" onPress={() => setHand(null)} />
              </>
            ) : hand && onHandOver ? (
              <>
                <Row gap={3}>
                  <Avatar name={p.name(hand)} tint={p.tint(hand)} emoji={p.emoji(hand)} size={44} />
                  <Txt v="h2" style={{ flex: 1 }}>{t('handover.whatNow', { name: p.name(hand) })}</Txt>
                </Row>
                <Gap h={4} />
                <Button label={t('handover.stay', { name: p.name(hand) })} icon="account-switch" busy={busy} onPress={() => onHandOver(hand, true)} />
                <Txt v="small" dim center style={{ marginTop: 4 }}>{t('handover.stayHint', { n: scoreOf(hand) })}</Txt>
                <Gap h={3} />
                <Button label={t('handover.leave')} icon="logout" kind="secondary" disabled={busy || (view.phase !== 'lobby' && view.players.length <= 1)} onPress={() => onHandOver(hand, false)} />
                <Txt v="small" dim center style={{ marginTop: 4 }}>{t('handover.leaveHint', { name: p.name(hand) })}</Txt>
                <Gap h={3} />
                <Button label={t('common.back')} kind="ghost" disabled={busy} onPress={() => setHand('pick')} />
              </>
            ) : pickRemove && onRemove ? (
              <>
                <Txt v="h2">{t('remove.menu')}</Txt>
                <Txt v="small" dim style={{ marginTop: 2 }}>{t('remove.menuHint')}</Txt>
                <Gap h={3} />
                <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 6 }}>
                  {view.players.map((pl) => (
                    <Pressable key={pl.id} onPress={() => onRemove(pl.id)} accessibilityRole="button" accessibilityLabel={`${t('lobby.remove')} ${pl.name}`}
                      style={({ pressed }) => [styles.removeRow, { opacity: pressed ? 0.7 : 1 }]}>
                      <Avatar name={pl.name} tint={p.tint(pl.id)} emoji={p.emoji(pl.id)} size={34} />
                      <Txt numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>{pl.name}</Txt>
                      <Feather name="account-minus" size={20} color={color.bad} />
                    </Pressable>
                  ))}
                </ScrollView>
                <Gap h={3} />
                <Button label={t('common.back')} kind="ghost" onPress={() => setPickRemove(false)} />
              </>
            ) : (<>
            <Txt v="h2">{t('game.menu')}</Txt>
            <Gap h={4} />
            {view.paused
              ? <Button label={t('game.resume')} icon="play" onPress={() => { run({ type: 'resume' }); onClose(); }} />
              : <Button label={t('game.pause')} icon="pause" kind="secondary" onPress={() => { run({ type: 'pause' }); onClose(); }} />}
            <Gap h={2} />
            {sound ? <><Button label={sound.on ? t('game.soundOff') : t('game.soundOn')} icon={sound.on ? 'volume-off' : 'volume-high'} kind="secondary" onPress={sound.toggle} /><Gap h={2} /></> : null}
            {view.round?.turn && !view.round.turn.awaitingStreakDecision ? (
              <><Button label={t('game.skip')} icon="user-x" kind="secondary" onPress={() => { run({ type: 'skip_turn', turnSerial: view.turnSerial }); onClose(); }} /><Gap h={2} /></>
            ) : null}
            {view.practice ? null : <><Button label={t('addLate.menu')} icon="account-plus" kind="secondary" onPress={() => setAdding(true)} /><Gap h={2} /></>}
            <Button label={t('common.language')} icon="translate" kind="secondary" onPress={() => setLocale(locale === 'ar' ? 'en' : 'ar')} />
            <Gap h={2} />
            {onHandOver ? <><Button label={t('handover.menu')} icon="crown" kind="secondary" onPress={() => setHand('pick')} /><Gap h={2} /></> : null}
            {onRemove && view.players.length > 1 ? <><Button label={t('remove.menu')} icon="account-minus" kind="secondary" onPress={() => setPickRemove(true)} /><Gap h={2} /></> : null}
            {confirmEnd ? (
              <>
                <Txt v="small" dim>{t('game.endConfirm')}</Txt>
                <Gap h={2} />
                <Button label={t('game.end')} icon="flag" kind="danger" onPress={() => { run({ type: 'end_game' }); setConfirmEnd(false); onClose(); }} />
              </>
            ) : <Button label={t('game.end')} icon="flag" kind="ghost" onPress={() => setConfirmEnd(true)} />}
            <Gap h={2} />
            <Button label={t('common.close')} kind="ghost" onPress={() => { setConfirmEnd(false); onClose(); }} />
            </>)}
          </Pressable>
        </Pressable>
      </DirectionRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tip: { flexDirection: 'row', alignItems: 'center', gap: space(2.5), padding: space(3), marginBottom: space(3), borderRadius: radius.md, borderWidth: 1.5, borderColor: color.wild + '55', backgroundColor: color.wildSoft },
  zipPage: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center', padding: space(5) },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: space(2), marginTop: space(2) },
  addInput: { flex: 1, height: 48, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(3), fontSize: 16 },
  talk: { position: 'absolute', top: -4, left: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: color.secondary, borderWidth: 2, borderColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  max: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line },
  chipText: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  catTag: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: color.text },
  ladderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space(3.5), paddingTop: space(3), borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: color.line },
  halo: { position: 'absolute', backgroundColor: color.accent },
  feedToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 14, marginBottom: space(2), borderRadius: 14, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  removeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, borderRadius: 14, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  statusCard: { alignSelf: 'stretch', marginTop: space(3), paddingVertical: space(3), paddingHorizontal: space(4), borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  moreBtn: { width: 54, height: 52, borderRadius: radius.btn, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  seatDim: { opacity: 0.65 }, // still readable: the host needs every name
  ringTimer: { position: 'absolute', top: -6, right: -12, minWidth: 30, height: 22, paddingHorizontal: 6, borderRadius: radius.pill, borderWidth: 2, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  namePill: { alignItems: 'center', justifyContent: 'center', height: 28, paddingHorizontal: 3, borderRadius: 9, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line, marginTop: 4 },
  power: { width: 50, height: 48, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  card: { width: CARD_W, height: CARD_H, borderRadius: 9, ...shadow.card },
  cardGlow: { padding: 1.5, borderRadius: 11, borderWidth: 2 },
  cardFace: { flex: 1, borderRadius: 9, borderWidth: 2, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cardFrame: { position: 'absolute', top: 3, bottom: 3, left: 3, right: 3, borderRadius: 6, borderWidth: 1 },
  cardIndex: { position: 'absolute', fontSize: 10, lineHeight: 12 },
  cardBack: { flex: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cardBackFrame: { position: 'absolute', top: 4, bottom: 4, left: 4, right: 4, borderRadius: 6, borderWidth: 1.5, borderColor: '#FFFFFFAA' },
  cardBackSeal: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  powerBadge: { position: 'absolute', top: -8, end: -10, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  keyChip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 8, borderRadius: radius.pill },
  claimedLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: space(2), height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: color.tint },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space(5), paddingTop: space(3.5), backgroundColor: color.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderTopWidth: 1.5, borderColor: color.lineSoft, ...shadow.dock },
  undoToast: { position: 'absolute', left: space(5), right: space(5), maxWidth: 600, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingStart: 14, paddingEnd: 8, borderRadius: 16, backgroundColor: color.text, ...shadow.card, zIndex: 20 },
  undoBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' },
  scoreWrap: { marginTop: -10, alignItems: 'center' },
  scorePill: { minWidth: 34, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', shadowColor: '#193B2A', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  deltaFloat: { position: 'absolute', top: -6 },
  rankBadge: { position: 'absolute', top: -4, start: -4, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  turnBar: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingBottom: space(4), backgroundColor: color.accent, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl, shadowColor: color.accent, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  turnBarIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  popupBack: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#193B2A66', alignItems: 'center', justifyContent: 'center', padding: space(5) },
  popupCard: { width: '100%', maxWidth: 420, padding: space(5), borderRadius: radius.xl, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: color.accent, shadowColor: '#193B2A', shadowOpacity: 0.25, shadowRadius: 30, elevation: 12 },
  answerInput: { height: 60, borderRadius: radius.lg, borderWidth: 2, borderColor: color.accent, backgroundColor: color.bg, color: color.text, paddingHorizontal: space(4), fontSize: 20, fontWeight: '600' },
  typeAgain: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: space(2), paddingHorizontal: 12, height: 32, borderRadius: radius.pill, backgroundColor: '#FFFFFF' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: color.bg + 'AA' },
  myScore: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.md, backgroundColor: color.bg + 'AA', marginEnd: 4 },
  badge: { position: 'absolute', bottom: -4, end: -4, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  hcGlow: { padding: 2, borderRadius: 13, borderWidth: 2 },
  hcName: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2.5 },
  hcBadge: { minWidth: 20, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hcText: { flex: 1, borderRadius: 4, borderWidth: 1, backgroundColor: '#FFFFFF', paddingHorizontal: 3, justifyContent: 'center' },
  hcUsed: { position: 'absolute', top: 6, end: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: color.bad, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  bigCircle: { position: 'absolute', borderWidth: 4, alignItems: 'center', justifyContent: 'center', padding: space(3), gap: 2, shadowColor: '#193B2A', shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  seatCurrent: { padding: 4, backgroundColor: color.accent + '33' },
  zipBadge: { backgroundColor: color.text, width: 20, height: 20, borderRadius: 10 },
  circleCard: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cardDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  cancelChip: { marginTop: space(1), paddingHorizontal: 14, height: 30, borderRadius: radius.pill, backgroundColor: color.surface2, alignItems: 'center', justifyContent: 'center' },
  feedRow: { paddingVertical: space(2), borderBottomWidth: 1, borderBottomColor: color.line },
  undo: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface },
  backdrop: { flex: 1, backgroundColor: '#193B2A66', alignItems: 'center', justifyContent: 'center', padding: space(4) },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: color.bgRaised, borderRadius: radius.xl, padding: space(5), borderWidth: 1, borderColor: color.line },
});
