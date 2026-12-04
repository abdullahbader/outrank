import { Icon as Feather } from '../icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { api, ApiError, type Category } from '../api';
import { STORE_BUILD } from '../config';
import { recoveryKey, useApp, useLocalized } from '../app-context';
import { joinLink } from '../config';
import { addLocalPlayer, isLocalGame, loadCategories } from '../offline';
import { storage } from '../storage';
import { catStyle, color, font, radius, space } from '../theme';
import { Avatar, Banner, Button, Card, Chip, FadeIn, Gap, ltr, Pop, QR, Row, Screen, TopBar, Txt } from '../ui';
import { Icon3D } from '../icons3d';
import type { ActResult, ActionInput, LiveView } from '../useGame';
import { people } from './helpers';
import { TvButton } from './TvButton';
import { useSpeaking, VoiceCard } from './Voice';
import { ChatButton } from './Social';
import { DragList } from './DragList';
import { RemovePlayerDialog } from './RemovePlayer';

export function Lobby({ view, act, onError }: { view: LiveView; act: (a: ActionInput) => Promise<ActResult>; onError: (code: string) => void }) {
  const { t, errorText, locale } = useApp();
  const L = useLocalized();
  const router = useRouter();
  const host = view.role === 'host';
  const p = people(view);
  const [cats, setCats] = useState<Category[]>([]);
  const [editing, setEditing] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [devTools, setDevTools] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const one = !!view.hostOnly; // one-phone game: the host adds names, nobody joins with a code

  useEffect(() => {
    loadCategories().then(setCats);
    if (host && !isLocalGame(view.gameId)) {
      storage.get(recoveryKey(view.gameId)).then(setRecovery);
      api<{ devTools: boolean }>('GET', '/health').then((h) => setDevTools(!!h.devTools && !STORE_BUILD)).catch(() => {});
    }
  }, [host, view.gameId]);

  const run = async (a: ActionInput) => {
    setBusy(true);
    const r = await act(a);
    setBusy(false);
    if (!r.ok) onError(r.error);
  };

  const toggleCat = (id: string) => {
    const next = view.categories.includes(id) ? view.categories.filter((c) => c !== id) : [...view.categories, id];
    if (next.length) run({ type: 'set_categories', categories: next });
  };

  const addPlayer = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    if (isLocalGame(view.gameId)) {
      const r = addLocalPlayer(view.gameId, name);
      if (r.ok) setNewName(''); else onError(r.error);
      setBusy(false);
      return;
    }
    try {
      await api('POST', `/games/${view.gameId}/players`, { name });
      setNewName('');
    } catch (e) {
      onError(e instanceof ApiError ? e.code : 'ERROR');
    }
    setBusy(false);
  };

  const catName = (id: string) => L(cats.find((c) => c.id === id)?.name) || id;
  const enough = view.players.length >= 2;
  const ids = view.players.map((x) => x.id);
  // Seating order: turns go round the table in this order (the starter of each question is random).
  // The host holds a player and drags them up or down. The new order shows at once (before the server answers).
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => { setOrder(null); }, [ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (order ?? ids).map((id) => view.players.find((x) => x.id === id)).filter((x): x is LiveView['players'][number] => !!x);
  const move = (from: number, to: number) => {
    const next = shown.map((x) => x.id);
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    setOrder(next);
    run({ type: 'reorder_players', playerIds: next });
  };
  const [dragging, setDragging] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const shuffleSeats = () => {
    const next = [...ids];
    for (let i = next.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [next[i], next[j]] = [next[j], next[i]]; }
    run({ type: 'reorder_players', playerIds: next });
  };

  const me = view.me?.playerId;
  const playersSection = (
    <>
      <Gap h={3} />
      <Card style={{ padding: 16 }}>
        <Row gap={2}>
          <Txt v="h2" style={{ fontSize: 18 }}>{host && ids.length > 1 ? t('lobby.seatsTitle') : t('lobby.playersTitle')}</Txt>
          <View style={styles.countChip}><Txt v="small" color={color.accentDeep} style={{ fontWeight: '700', fontSize: 12 }}>{t('lobby.playersN', { n: view.players.length })}</Txt></View>
          <View style={{ flex: 1 }} />
          {host && devTools ? <Pressable onPress={() => api('POST', `/dev/games/${view.gameId}/bots`, { count: 9 }).catch((e) => onError(errorText(e)))} accessibilityRole="button" hitSlop={6}><Txt v="small" color={color.streak}>{t('lobby.addBots')}</Txt></Pressable> : null}
          {host && ids.length > 1 ? <Button label={t('lobby.shuffle')} icon="e:dice" kind="secondary" size="sm" disabled={busy} onPress={shuffleSeats} /> : null}
        </Row>
        {view.players.length ? (
          <Row gap={3} style={{ marginTop: 10, alignItems: 'center' }}>
            <SeatTable players={view.players.map((pl) => ({ id: pl.id, name: pl.name }))} tint={p.tint} emoji={p.emoji} />
            <Txt v="small" dim style={{ flex: 1, fontSize: 13, lineHeight: 20 }}>{host && ids.length > 1 ? t('lobby.seatsHint') : one ? t('lobby.noPlayersYet') : t('lobby.waiting')}</Txt>
          </Row>
        ) : <Txt dim center style={{ marginTop: space(3) }}>{one ? t('lobby.noPlayersYet') : t('lobby.waiting')}</Txt>}
      </Card>
      <View style={{ marginTop: 12 }}>
        <DragList
          items={shown}
          keyOf={(pl) => pl.id}
          enabled={host && ids.length > 1 && !busy}
          onMove={move}
          onDragging={setDragging}
          a11y={{ earlier: t('lobby.moveEarlier'), later: t('lobby.moveLater') }}
          render={(pl, i, lifted) => (
            <View style={[styles.playerRow, pl.id === me ? { borderColor: color.accent, backgroundColor: color.tint } : null, lifted ? { borderColor: color.accent, backgroundColor: color.bgRaised } : null]}>
              <Txt v="number" color={color.textDim} style={{ width: 18, fontSize: 15, textAlign: 'center' }}>{i + 1}</Txt>
              <View>
                <Pop trigger={pl.id}><Avatar name={pl.name} tint={p.tint(pl.id)} emoji={p.emoji(pl.id)} size={38} /></Pop>
                {one ? null : <View style={[styles.dot, { backgroundColor: view.online[pl.id] ? color.good : color.textFaint }]} />}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1} style={{ fontSize: 16, fontWeight: '700' }}>{pl.name}</Txt>
                {pl.id === me ? <Txt v="small" color={color.accentDeep} style={{ fontSize: 11, fontWeight: '700' }}>{t('common.you')}</Txt> : null}
              </View>
              <Talking id={pl.id} />
              {host && ids.length > 1 ? <View style={styles.grip} accessibilityElementsHidden importantForAccessibility="no"><Feather name="drag" size={22} color={lifted ? color.accent : color.textFaint} /></View> : null}
              {host ? (
                <Pressable onPress={() => setRemoving(pl.id)} accessibilityRole="button" accessibilityLabel={`${t('lobby.remove')} ${pl.name}`}
                  style={({ pressed }) => [styles.rowBtn, { backgroundColor: color.badSoft, opacity: pressed ? 0.6 : 1 }]}>
                  <Feather name="x" size={18} color={color.badInk} />
                </Pressable>
              ) : null}
            </View>
          )}
        />
      </View>
      <RemovePlayerDialog view={view} playerId={removing} busy={busy} onCancel={() => setRemoving(null)}
        onConfirm={(id) => { setRemoving(null); run({ type: 'remove_player', playerId: id }); }} />
    </>
  );

  return (
    <Screen scrollEnabled={!dragging} footer={host ? (
      <View style={{ gap: 12 }}>
        <Row gap={1.5} wrap>
          {one ? <InfoChip icon="cellphone" label={t('lobby.oneChip')} /> : null}
          <InfoChip icon={view.answerSeconds ? 'timer-outline' : 'timer-off-outline'} label={view.answerSeconds ? t('lobby.timerChip', { n: view.answerSeconds }) : t('lobby.noTimer')} />
          <InfoChip icon="bullseye-arrow" label={t('lobby.targetChip', { n: view.targetScore })} />
        </Row>
        {!enough ? <Txt v="small" dim center style={{ marginTop: -4 }}>{t('lobby.needPlayers', { n: 2 })}</Txt> : null}
        <Button label={t('lobby.start')} icon="play" size="lg" busy={busy} disabled={!enough} onPress={() => run({ type: 'start' })} />
      </View>
    ) : (
      <Button label={t('lobby.leave')} kind="ghost" icon="log-out" onPress={async () => { const r = await act({ type: 'leave' }); if (r.ok) router.replace('/'); else onError(r.error); }} />
    )}>
      <TopBar title={t('lobby.title')} onBack={() => router.replace('/')} right={<Row gap={2}><ChatButton />{host ? <TvButton view={view} /> : null}</Row>} />

      {one ? (
        <Card style={{ padding: 18 }}>
          <View>
            <Txt v="h2">{t('lobby.addTitle')}</Txt>
            <Txt v="small" dim style={{ marginTop: 4, fontSize: 13, lineHeight: 20 }}>{t('lobby.addHint')}</Txt>
            <Txt style={{ fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 6 }}>{t('lobby.namePlaceholder')}</Txt>
            <Row gap={2.5}>
              <TextInput
                value={newName} onChangeText={setNewName} maxLength={20} placeholder={t('lobby.namePlaceholder')} placeholderTextColor={color.textFaint}
                onSubmitEditing={addPlayer} returnKeyType="done" blurOnSubmit={false} accessibilityLabel={t('lobby.namePlaceholder')}
                style={{ flex: 1, minWidth: 0, height: 52, borderRadius: 16, backgroundColor: color.surface, borderWidth: 2, borderColor: newName ? color.accent : color.line, color: color.text, paddingHorizontal: 16, fontSize: 16, textAlign: locale === 'ar' ? 'right' : 'left' }}
              />
              <Button label={t('lobby.add')} icon="plus" busy={busy} disabled={!newName.trim() || view.players.length >= 16} onPress={addPlayer} />
            </Row>
          </View>
        </Card>
      ) : (
      <Card style={{ padding: 0 }}>
        <View style={{ alignItems: 'center', padding: space(5) }}>
          <Txt v="label" faint>{t('lobby.code')}</Txt>
          <Txt v="hero" color={color.accentDeep} style={{ letterSpacing: 6, fontFamily: font.displayBlack, fontSize: 44, lineHeight: 52 }}>{ltr(view.code)}</Txt>
          <Gap h={3} />
          <QR value={joinLink(view.code)} size={host ? 180 : 120} />
          <Gap h={3} />
          <Txt v="small" dim center>{t('lobby.share')}</Txt>
          <Gap h={3} />
          <Button label={t('lobby.shareBtn')} icon="share-2" kind="secondary" size="sm"
            onPress={() => Share.share({ message: t('lobby.shareText', { code: view.code, link: joinLink(view.code) }) }).catch(() => {})} />
        </View>
        {/* public rooms are listed on everyone's Home; the host can switch it here */}
        <View style={{ borderTopWidth: 1, borderColor: color.lineSoft, padding: space(4), gap: space(2) }}>
          <Row gap={2}>
            <Feather name={view.isPublic ? 'globe' : 'lock'} size={18} color={view.isPublic ? color.accentDeep : color.textDim} />
            <Txt style={{ flex: 1, fontWeight: '700' }}>{view.isPublic ? t('create.public') : t('create.private')}</Txt>
            {host ? (
              <Button label={view.isPublic ? t('lobby.makePrivate') : t('lobby.makePublic')} kind="ghost" size="sm" disabled={busy}
                onPress={() => api('PATCH', `/games/${view.gameId}/visibility`, { isPublic: !view.isPublic }).catch((e) => onError(errorText(e)))} />
            ) : null}
          </Row>
          <Txt v="small" dim>{view.isPublic ? t('create.publicHint') : t('create.privateHint')}</Txt>
        </View>
      </Card>
      )}

      {one ? playersSection : <VoiceCard view={view} />}

      {!host ? <><Gap h={4} /><Banner tone="good" icon="check-circle" text={`${t('lobby.youJoined')} ${t('lobby.waitingHost')}`} /></> : null}

      {host ? null : (
        <Row gap={1.5} wrap style={{ marginTop: space(4) }}>
          <InfoChip icon={view.answerSeconds ? 'timer-outline' : 'timer-off-outline'} label={view.answerSeconds ? t('lobby.timerChip', { n: view.answerSeconds }) : t('lobby.noTimer')} />
          <InfoChip icon="bullseye-arrow" label={t('lobby.targetChip', { n: view.targetScore })} />
        </Row>
      )}
      <Gap h={6} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2" style={{ fontSize: 18 }}>{t('lobby.categories')}</Txt>
        {host ? (
          <Pressable onPress={() => setEditing((e) => !e)} accessibilityRole="button" hitSlop={8}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: radius.pill,
              backgroundColor: editing ? color.accent : color.accent + '18', opacity: pressed ? 0.8 : 1 }]}>
            <Feather name={editing ? 'check' : 'pencil'} size={15} color={editing ? '#FFFFFF' : color.accent} />
            <Txt v="small" color={editing ? '#FFFFFF' : color.accent}>{editing ? t('lobby.editDone') : t('lobby.edit')}</Txt>
          </Pressable>
        ) : null}
      </Row>
      <Gap h={2} />
      {/* while changing: every category with questions is shown, on or off, inside a highlighted box */}
      <View style={editing ? { padding: space(3), borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: color.accent, backgroundColor: color.accent + '0D' } : null}>
        {editing ? <Txt v="small" dim style={{ marginBottom: space(2) }}>{t('lobby.editHint')}</Txt> : null}
        <Row wrap gap={2}>
          {(editing ? cats.filter((c) => c.ready > 0).map((c) => c.id) : view.categories).map((id) => (
            <Chip key={id} label={catName(id)} icon={catStyle(id).icon as never} selected={view.categories.includes(id)} onPress={host && editing ? () => toggleCat(id) : undefined} />
          ))}
        </Row>
      </View>

      {one ? null : playersSection}

      {host && recovery ? (
        <>
          <Gap h={6} />
          <Card>
            <Txt v="label" faint>{t('lobby.recovery')}</Txt>
            <Txt v="title" style={{ letterSpacing: 4 }}>{ltr(recovery)}</Txt>
            <Txt v="small" dim>{t('lobby.recoveryHint')}</Txt>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

/** A speaker icon while this player is talking in voice. */
function Talking({ id }: { id: string }) {
  return useSpeaking(id) ? <Feather name="volume-high" size={20} color={color.secondary} /> : null;
}

/** A small chip for the game settings (timer, target, one phone). */
function InfoChip({ icon, label }: { icon: string; label: string }) {
  return (
    <View style={styles.infoChip}>
      <Feather name={icon} size={13} color={color.accentDeep} />
      <Txt v="small" color={color.accentDeep} style={{ fontWeight: '700', fontSize: 12 }}>{label}</Txt>
    </View>
  );
}

/** Mini table: players round a circle in turn order, numbered, with the dice in the middle. */
function SeatTable({ players, tint, emoji }: { players: { id: string; name: string }[]; tint: (id: string) => string; emoji: (id: string) => string | null }) {
  const W = 150;
  const n = players.length;
  const av = n > 8 ? 28 : 36;
  const R = (W - av) / 2;
  return (
    <View style={{ width: W, height: W, direction: 'ltr' }}>
      <View style={styles.table}><Icon3D name="dice" size={44} /></View>
      {players.map((pl, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        return (
          <View key={pl.id} style={{ position: 'absolute', left: W / 2 + R * Math.cos(a) - av / 2, top: W / 2 + R * Math.sin(a) - av / 2 }}>
            <Avatar name={pl.name} tint={tint(pl.id)} emoji={emoji(pl.id)} size={av} />
            <View style={styles.seatNo}><Txt v="number" color="#FFFFFF" style={{ fontSize: 11, lineHeight: 13 }}>{i + 1}</Txt></View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  countChip: { height: 24, paddingHorizontal: 10, borderRadius: 999, backgroundColor: color.tint, alignItems: 'center', justifyContent: 'center' },
  infoChip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 999, backgroundColor: color.tint },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60, paddingStart: 12, paddingEnd: 6, borderRadius: 18, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  rowBtn: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  grip: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', bottom: 0, right: 0, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: color.surface },
  table: { position: 'absolute', left: 31, top: 31, width: 88, height: 88, borderRadius: 44, backgroundColor: color.surface, borderWidth: 2, borderStyle: 'dashed', borderColor: color.surface2, alignItems: 'center', justifyContent: 'center' },
  seatNo: { position: 'absolute', top: -6, left: -8, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: color.text, borderWidth: 2, borderColor: color.surface, alignItems: 'center', justifyContent: 'center' },
});
