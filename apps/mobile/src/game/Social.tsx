import { Icon as Feather } from '../icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DirectionRoot, useApp } from '../app-context';
import { avatarColor, color, radius, space } from '../theme';
import { Avatar, IconButton, Row, Txt, useReducedMotion } from '../ui';
import { FUN, FUN_PER_GAME, REACTIONS, type ChatMessage, type LiveView, type Reaction } from '../useGame';

type Res = Promise<{ ok: boolean; error?: string }>;
export interface ChatApi {
  messages: ChatMessage[];
  muted: string[];
  reactions: Reaction[];
  send: (text: string) => Res;
  remove: (id: number) => Res;
  mute: (playerId: string, on: boolean) => Res;
  report: (messageId: number) => Res;
  react: (emoji: string) => Res;
  fun: (sound: string) => Promise<{ ok: boolean; error?: string; left?: number }>;
  funLeft: () => Promise<{ ok: boolean; error?: string; left?: number }>;
}

const MAX = 200;
const native = Platform.OS !== 'web';

/** Links the top-bar ChatButton to the game's chat (which lives once per game screen). */
const bridge = { open: null as null | (() => void), unread: 0, openFun: null as null | (() => void), funLeft: null as null | number };
const bridgeListeners = new Set<() => void>();
const ping = () => bridgeListeners.forEach((l) => l());

/** Chat button for the top bars: opens the chat and reactions; a badge counts unread messages. */
export function ChatButton() {
  const { t } = useApp();
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); bridgeListeners.add(l); return () => { bridgeListeners.delete(l); }; }, []);
  if (!bridge.open) return null; // no chat in this game (one-phone games)
  return (
    <View>
      <IconButton icon="message-circle" label={t('chat.title')} onPress={() => bridge.open?.()} />
      {bridge.unread ? <View pointerEvents="none" style={styles.badge}><Text style={styles.badgeText}>{bridge.unread > 9 ? '9+' : bridge.unread}</Text></View> : null}
    </View>
  );
}

/** Funny sounds button for the game's top bar: opens the sounds; a badge shows how many are left. */
export function FunButton() {
  const { t } = useApp();
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); bridgeListeners.add(l); return () => { bridgeListeners.delete(l); }; }, []);
  if (!bridge.openFun) return null; // online games only
  const left = bridge.funLeft;
  return (
    <View>
      <IconButton icon="e:party" label={t('fun.title')} onPress={() => bridge.openFun?.()} />
      {left !== null ? (
        <View pointerEvents="none" style={[styles.badge, { backgroundColor: left ? color.streak : color.textFaint }]}><Text style={[styles.badgeText, { color: '#FFFFFF' }]}>{left}</Text></View>
      ) : null}
    </View>
  );
}

/**
 * Talk and react during the game: a chat everyone in the game sees (host included), one-tap
 * reactions that float across every screen, and host moderation (delete a message, mute a player).
 */
/** Who wrote a message or sent a reaction: the player, or the host. */
const authorKey = (m: { role: string; playerId: string | null }) => m.playerId ?? 'host';

export function Social({ view, chat: all, onError, lift = 0 }: { view: LiveView; chat: ChatApi; onError: (code: string) => void; lift?: number }) {
  const insets = useSafeAreaInsets();
  const { t } = useApp();
  // People this phone chose to hide (block): their messages and reactions are not shown here.
  const [hidden, setHidden] = useState<string[]>([]);
  const chat: ChatApi = useMemo(() => (hidden.length ? {
    ...all,
    messages: all.messages.filter((m) => !hidden.includes(authorKey(m))),
    reactions: all.reactions.filter((r) => !hidden.includes(authorKey(r))),
  } : all), [all, hidden]);
  const hide = (key: string, on: boolean) => setHidden((h) => (on ? [...new Set([...h, key])] : h.filter((x) => x !== key)));
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [seen, setSeen] = useState(chat.messages.length ? chat.messages[chat.messages.length - 1].id : 0);
  const myId = view.me?.playerId ?? null;
  const mine = (m: ChatMessage) => (view.role === 'host' ? m.role === 'host' : m.playerId === myId);
  const unread = chat.messages.filter((m) => m.id > seen && !mine(m)).length;
  const last = chat.messages[chat.messages.length - 1];

  useEffect(() => { if (open && last) setSeen(last.id); }, [open, last]);

  // A short preview of a new message while the chat is closed.
  const [preview, setPreview] = useState<ChatMessage | null>(null);
  useEffect(() => {
    if (!last || open || mine(last) || last.id <= seen) return;
    setPreview(last);
    const id = setTimeout(() => setPreview(null), 3500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.id]);

  const react = async (e: string) => {
    const r = await chat.react(e);
    if (!r.ok && r.error && r.error !== 'CHAT_TOO_FAST') onError(r.error);
  };

  const amMuted = !!myId && chat.muted.includes(myId);

  // Funny sounds: each phone may send FUN_PER_GAME per game (the server counts).
  const [funOpen, setFunOpen] = useState(false);
  const [funLeft, setFunLeft] = useState<number | null>(null);
  const [funBusy, setFunBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const ask = () => chat.funLeft().then((r) => { if (live && r.ok && typeof r.left === 'number') setFunLeft(r.left); });
    ask();
    const id = setTimeout(ask, 2500); // the socket may still be joining the game
    return () => { live = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.gameId]);
  useEffect(() => { bridge.funLeft = funLeft; ping(); }, [funLeft]);
  const playFun = async (id: string) => {
    if (funBusy) return;
    setFunBusy(true);
    const r = await chat.fun(id);
    setFunBusy(false);
    if (r.ok) { setFunLeft(r.left ?? 0); setFunOpen(false); }
    else if (r.error === 'FUN_LIMIT') setFunLeft(0);
    else if (r.error && r.error !== 'CHAT_TOO_FAST') onError(r.error);
  };
  void lift; void picker; void setPicker;

  // The top-bar ChatButton opens this chat and shows the unread count.
  useEffect(() => {
    bridge.open = () => setOpen(true);
    bridge.openFun = () => setFunOpen(true);
    ping();
    return () => { bridge.open = null; bridge.openFun = null; bridge.funLeft = null; bridge.unread = 0; ping(); };
  }, []);
  useEffect(() => { bridge.unread = unread; ping(); }, [unread]);

  return (
    <>
      <FloatingReactions reactions={chat.reactions} />
      {/* a new message: a short preview near the top, clear of the game's buttons */}
      {preview ? (
        <View pointerEvents="box-none" style={[styles.dock, { top: insets.top + 64 }]}>
          <Pressable onPress={() => { setPreview(null); setOpen(true); }} style={styles.preview} accessibilityRole="button">
            <Txt v="small" color={preview.role === 'host' ? color.gold : color.streak} numberOfLines={1}>{preview.name}</Txt>
            <Txt v="small" auto numberOfLines={2}>{preview.text}</Txt>
          </Pressable>
        </View>
      ) : null}
      <FunSheet open={funOpen} onClose={() => setFunOpen(false)} left={funLeft} busy={funBusy} muted={amMuted} onPlay={playFun} />
      <ChatSheet view={view} chat={chat} open={open} onClose={() => setOpen(false)} onError={onError} mine={mine} amMuted={amMuted} react={react}
        hiddenCount={hidden.length} onHide={(key) => hide(key, true)} onShowAll={() => setHidden([])} />
    </>
  );
}

/** The funny sounds: six big buttons; each one plays on every phone in the game. */
function FunSheet({ open, onClose, left, busy, muted, onPlay }: {
  open: boolean; onClose: () => void; left: number | null; busy: boolean; muted: boolean; onPlay: (id: string) => void;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const out = left === 0 || muted;
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <DirectionRoot>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space(4) }]}>
          <Row style={{ justifyContent: 'space-between', marginBottom: space(1) }}>
            <Txt v="h2">{t('fun.title')}</Txt>
            <IconButton icon="x" label={t('common.close')} onPress={onClose} />
          </Row>
          <Txt v="small" color={out ? color.bad : color.textDim} style={{ marginBottom: space(3) }}>
            {muted ? t('chat.youAreMuted') : left === 0 ? t('fun.none') : t('fun.left', { n: left ?? FUN_PER_GAME, max: FUN_PER_GAME })}
          </Txt>
          <View style={styles.funGrid}>
            {FUN.map((f) => (
              <Pressable key={f.id} disabled={out || busy} onPress={() => onPlay(f.id)} accessibilityRole="button" accessibilityLabel={t(`fun.${f.id}`)}
                style={({ pressed }) => [styles.funTile, { opacity: out ? 0.4 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
                <Text style={{ fontSize: 34 }}>{f.emoji}</Text>
                <Txt v="small" numberOfLines={1} style={{ fontWeight: '800' }}>{t(`fun.${f.id}`)}</Txt>
              </Pressable>
            ))}
          </View>
          <Txt v="small" dim center style={{ marginTop: space(3) }}>{t('fun.hint')}</Txt>
        </View>
      </DirectionRoot>
    </Modal>
  );
}

function ChatSheet({ view, chat, open, onClose, onError, mine, amMuted, react, hiddenCount, onHide, onShowAll }: {
  view: LiveView; chat: ChatApi; open: boolean; onClose: () => void; onError: (c: string) => void; mine: (m: ChatMessage) => boolean; amMuted: boolean; react: (e: string) => void;
  hiddenCount: number; onHide: (key: string) => void; onShowAll: () => void;
}) {
  const { t, locale } = useApp();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<ChatMessage | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const host = view.role === 'host';
  const [notice, setNotice] = useState('');
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(''), 3000); return () => clearTimeout(id); }, [notice]);

  useEffect(() => { if (open) setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [open, chat.messages.length]);

  const send = async () => {
    const v = text.trim();
    if (!v || busy) return;
    setBusy(true);
    const r = await chat.send(v);
    setBusy(false);
    if (r.ok) setText(''); else if (r.error) onError(r.error);
  };

  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <DirectionRoot>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheet, { paddingBottom: insets.bottom + space(3) }]}>
          <Row style={{ justifyContent: 'space-between', marginBottom: space(2) }}>
            <Txt v="h2">{t('chat.title')}</Txt>
            <IconButton icon="x" label={t('common.close')} onPress={onClose} />
          </Row>
          <ScrollView ref={scroll} style={{ flexGrow: 0, maxHeight: 420 }} contentContainerStyle={{ gap: space(2), paddingVertical: space(2) }}>
            {!chat.messages.length ? <Txt dim center>{t('chat.empty')}</Txt> : null}
            {chat.messages.map((m) => {
              const me = mine(m);
              const tint = m.role === 'host' ? color.gold : avatarColor(m.playerId ?? m.name);
              const isMuted = !!m.playerId && chat.muted.includes(m.playerId);
              return (
                <Pressable key={m.id} onLongPress={!me ? () => setMenu(m) : undefined} delayLongPress={350}
                  style={[styles.msgRow, me ? { flexDirection: 'row-reverse' } : null]}>
                  {!me ? <Avatar name={m.name} tint={tint} size={28} /> : null}
                  <View style={[styles.bubble, me ? styles.bubbleMe : null]}>
                    {!me ? (
                      <Row gap={1}>
                        <Txt v="small" color={tint}>{m.name}</Txt>
                        {m.role === 'host' ? <Txt v="small" color={color.gold}>· {t('common.host')}</Txt> : null}
                        {isMuted ? <Feather name="mic-off" size={12} color={color.textFaint} /> : null}
                      </Row>
                    ) : null}
                    <Txt auto color={me ? color.accentInk : color.text}>{m.text}</Txt>
                    <Txt v="small" color={me ? color.accentInk : color.textFaint} style={{ fontSize: 11, opacity: 0.8 }}>{time(m.at)}</Txt>
                  </View>
                  {!me ? (
                    <Pressable onPress={() => setMenu(m)} accessibilityRole="button" accessibilityLabel={t('chat.options')} hitSlop={8} style={styles.more}>
                      <Feather name="more-horizontal" size={16} color={color.textFaint} />
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
          {notice ? <Txt v="small" color={color.good} center>{notice}</Txt> : null}
          {hiddenCount ? (
            <Pressable onPress={onShowAll} accessibilityRole="button" hitSlop={6} style={{ alignSelf: 'center', marginTop: space(1) }}>
              <Txt v="small" color={color.accent}>{t('chat.hiddenN', { n: hiddenCount })}</Txt>
            </Pressable>
          ) : null}
          <Row gap={1} style={{ justifyContent: 'center', marginVertical: space(2), opacity: amMuted ? 0.4 : 1 }}>
            {REACTIONS.map((e) => (
              <Pressable key={e} disabled={amMuted} onPress={() => react(e)} accessibilityRole="button" accessibilityLabel={e} style={styles.emojiSmall}><Text style={{ fontSize: 20 }}>{e}</Text></Pressable>
            ))}
          </Row>
          {amMuted ? (
            <Txt v="small" color={color.warn} center>{t('chat.youAreMuted')}</Txt>
          ) : (
            <Row gap={2}>
              <TextInput
                value={text} onChangeText={(v) => setText(v.slice(0, MAX))} placeholder={t('chat.placeholder')} placeholderTextColor={color.textFaint}
                onSubmitEditing={send} returnKeyType="send" maxLength={MAX} accessibilityLabel={t('chat.placeholder')}
                style={[styles.input, { textAlign: locale === 'ar' ? 'right' : 'left' }]}
              />
              <Pressable onPress={send} disabled={!text.trim() || busy} accessibilityRole="button" accessibilityLabel={t('chat.send')}
                style={[styles.send, { opacity: !text.trim() || busy ? 0.4 : 1 }]}>
                <Feather name="send" size={20} color={color.accentInk} style={locale === 'ar' ? { transform: [{ scaleX: -1 }] } : null} />
              </Pressable>
            </Row>
          )}
          {text.length > MAX - 30 ? <Txt v="small" faint>{text.length}/{MAX}</Txt> : null}
        </KeyboardAvoidingView>

        <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
          <DirectionRoot>
            <Pressable style={[styles.backdrop, { alignItems: 'center', justifyContent: 'center', padding: space(6) }]} onPress={() => setMenu(null)}>
              <View style={styles.menu}>
                <Txt v="small" dim numberOfLines={2}>{menu?.name}: {menu?.text}</Txt>
                <MenuItem icon="alert-octagon" label={t('chat.report')} tint={color.bad} onPress={async () => { const m = menu; setMenu(null); if (m) { const r = await chat.report(m.id); if (!r.ok && r.error) onError(r.error); else setNotice(t('chat.reported')); } }} />
                <MenuItem icon="eye-off" label={t('chat.hide', { name: menu?.name ?? '' })} onPress={() => { const m = menu; setMenu(null); if (m) onHide(authorKey(m)); }} />
                {host ? <MenuItem icon="trash-2" label={t('chat.delete')} tint={color.bad} onPress={async () => { const m = menu; setMenu(null); if (m) { const r = await chat.remove(m.id); if (!r.ok && r.error) onError(r.error); } }} /> : null}
                {host && menu?.playerId ? (
                  chat.muted.includes(menu.playerId)
                    ? <MenuItem icon="mic" label={t('chat.unmute', { name: menu.name })} onPress={async () => { const m = menu; setMenu(null); if (m?.playerId) await chat.mute(m.playerId, false); }} />
                    : <MenuItem icon="mic-off" label={t('chat.mute', { name: menu.name })} onPress={async () => { const m = menu; setMenu(null); if (m?.playerId) await chat.mute(m.playerId, true); }} />
                ) : null}
                <MenuItem icon="x" label={t('common.cancel')} onPress={() => setMenu(null)} />
              </View>
            </Pressable>
          </DirectionRoot>
        </Modal>
      </DirectionRoot>
    </Modal>
  );
}

function MenuItem({ icon, label, onPress, tint = color.text }: { icon: string; label: string; onPress: () => void; tint?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.menuItem, { opacity: pressed ? 0.7 : 1 }]}>
      <Feather name={icon} size={18} color={tint} />
      <Txt color={tint}>{label}</Txt>
    </Pressable>
  );
}

/** Reactions rise gently from the bottom of every screen with the sender's name. */
function FloatingReactions({ reactions }: { reactions: Reaction[] }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {reactions.map((r) => <Floater key={r.key} r={r} />)}
    </View>
  );
}

function Floater({ r }: { r: Reaction }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  const x = useMemo(() => 10 + Math.random() * 70, []);
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: reduced ? 2600 : 3000, easing: Easing.out(Easing.quad), useNativeDriver: native }).start();
  }, [v, reduced]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, reduced ? 0 : -360] });
  const opacity = v.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] });
  const scale = v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.6, 1.15, 1] });
  return (
    <Animated.View style={{ position: 'absolute', bottom: 170, left: `${x}%`, alignItems: 'center', opacity, transform: [{ translateY }, { scale: reduced ? 1 : scale }] }}>
      <Text style={{ fontSize: 40 }}>{r.emoji}</Text>
      <View style={styles.floaterName}><Text style={{ color: color.text, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>{r.name}</Text></View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', end: space(4), alignItems: 'flex-end', gap: space(2) },
  fab: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', shadowColor: '#193B2A', shadowOpacity: 0.2, shadowRadius: 12, elevation: 6, borderWidth: 1, borderColor: color.line },
  badge: { position: 'absolute', top: -4, end: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: color.wild, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: color.accentInk, fontSize: 11, fontWeight: '800' },
  picker: { flexDirection: 'row', flexWrap: 'wrap', width: 220, justifyContent: 'center', gap: 4, padding: space(2), borderRadius: radius.lg, backgroundColor: color.bgRaised, borderWidth: 1, borderColor: color.line },
  emojiBtn: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 28 },
  funGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), justifyContent: 'center' },
  funTile: { width: '31%', paddingVertical: space(3), borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line, alignItems: 'center', gap: 4 },
  emojiSmall: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  preview: { maxWidth: 260, padding: space(3), borderRadius: radius.lg, borderBottomEndRadius: 4, backgroundColor: color.bgRaised, borderWidth: 1, borderColor: color.streak },
  backdrop: { flex: 1, backgroundColor: '#193B2A66' },
  sheet: { backgroundColor: color.bgRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space(4), borderTopWidth: 1, borderColor: color.line },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space(2) },
  bubble: { maxWidth: '78%', paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.lg, borderBottomStartRadius: 4, backgroundColor: color.surface2 },
  bubbleMe: { backgroundColor: color.accent, borderBottomStartRadius: radius.lg, borderBottomEndRadius: 4 },
  more: { padding: 4 },
  input: { flex: 1, height: 48, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line, color: color.text, paddingHorizontal: space(4), fontSize: 16 },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  menu: { width: '100%', maxWidth: 360, backgroundColor: color.bgRaised, borderRadius: radius.xl, padding: space(4), gap: space(1), borderWidth: 1, borderColor: color.line },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  floaterName: { marginTop: 2, paddingHorizontal: 6, borderRadius: 6, backgroundColor: '#FFFFFFE6', maxWidth: 110 },
});
