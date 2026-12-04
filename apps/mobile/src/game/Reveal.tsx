import { REVEAL_STEP_MS } from '@outrank/shared';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useLocalized } from '../app-context';
import { color, rankPalette, space } from '../theme';
import { Icon } from '../icons';
import { Icon3D } from '../icons3d';
import { Avatar, IconButton, ltr, Txt, useReducedMotion } from '../ui';
import type { LiveView } from '../useGame';
import { people } from './helpers';
import { sfx, stopSfx, useSoundSetting } from './sound';
import { suspenseUntil } from './Suspense';
import { isTvOn } from '../tv';

const native = Platform.OS !== 'web';
/** Each question's reveal plays once per phone, even if the screen is opened again. */
const played = new Set<string>();

/**
 * End of a question: a full-screen board where the answers nobody got flip over one by one,
 * from #12 up to #1, with a drumroll before each. Big enough for the host to turn the phone
 * around to the room. Timing matches the engine (REVEAL_STEP_MS), so the next-question countdown
 * starts after it.
 */
export function Reveal({ view, big = false, loud: loudProp }: { view: LiveView; big?: boolean; loud?: boolean }) {
  const { t } = useApp();
  const L = useLocalized();
  const insets = useSafeAreaInsets();
  const sound = useSoundSetting();
  const p = people(view);
  const round = view.round!;
  const key = `${big ? 'tv:' : ''}${view.gameId}:${round.questionId}`; // the phone and a cast TV each play it
  const hidden = round.slots.filter((s) => !s.claimedBy).map((s) => s.rank).sort((a, b) => b - a); // 12 → 1
  const [open, setOpen] = useState(() => hidden.length > 0 && !played.has(key));
  const [flipped, setFlipped] = useState(0);
  // One screen makes the noise: the host's phone, or the TV when it is on.
  const loud = loudProp ?? (view.role === 'host' && !isTvOn());
  const k = big ? 1.5 : 1;
  const { height: screenH } = useWindowDimensions();
  // 12 rows must fit under the header and the drumroll strip, even on a small phone
  const rowH = Math.max(36 * k, Math.min(50 * k, (screenH - insets.top - insets.bottom - 200 * k) / 12 - 6));
  const done = flipped >= hidden.length;

  useEffect(() => {
    if (!open) return;
    played.add(key);
    let i = 0;
    let id: ReturnType<typeof setInterval> | undefined;
    // If the last answer had its suspense moment (#10–#12), the reveal starts after it.
    const wait = setTimeout(() => {
    if (loud && sound.on) sfx('roll', 0.55);
    id = setInterval(() => {
      i += 1;
      setFlipped(i);
      const last = i >= hidden.length;
      if (loud && sound.on) {
        sfx(hidden[i - 1] === 1 ? 'crash' : 'hit', 0.75);
        if (!last) setTimeout(() => sfx('roll', 0.55), 60);
      }
      if (last) clearInterval(id);
    }, REVEAL_STEP_MS);
    }, Math.max(0, suspenseUntil - Date.now()));
    return () => { clearTimeout(wait); clearInterval(id); stopSfx(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Close by itself a moment after the last answer.
  useEffect(() => {
    if (!open || !done) return;
    const id = setTimeout(() => setOpen(false), 2200);
    return () => clearTimeout(id);
  }, [open, done]);

  if (!open) return null;
  const shown = new Set(hidden.slice(0, flipped));
  const next = hidden[flipped];

  return (
    <View style={[styles.overlay, { paddingTop: insets.top + space(3), paddingBottom: insets.bottom + space(3) }]}>
      <View style={{ width: '100%', maxWidth: 560 * k, alignSelf: 'center', flex: 1 }}>
        {/* header: close, "End of question · answers", the question */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <IconButton icon="x" label={t('common.close')} onPress={() => { stopSfx(); setOpen(false); }} />
          <View style={{ flex: 1 }}>
            <Txt v="small" color={color.accent} style={{ fontWeight: '700', fontSize: 12 * k }}>{t('reveal.header')}</Txt>
            <Txt v="h2" numberOfLines={2} style={{ fontSize: 19 * k, lineHeight: 25 * k }}>{L(round.title)}</Txt>
          </View>
        </View>
        {/* the drumroll strip */}
        <View style={styles.strip}>
          <Icon3D name="drum" size={34 * k} />
          <View style={{ flex: 1 }}>
            <Txt v="small" color="#FFFFFF" style={{ fontWeight: '700', fontSize: 14 * k }}>{done ? t('reveal.done') : t('reveal.revealing')}</Txt>
            <Txt v="small" color="#7CD3A0" style={{ fontSize: 12 * k }}>{t('reveal.order')}</Txt>
          </View>
          {done
            ? <Pressable onPress={() => setOpen(false)} accessibilityRole="button" style={styles.stripBtn}><Txt v="small" color="#FFFFFF" style={{ fontWeight: '700' }}>{t('reveal.close')}</Txt></Pressable>
            : <Pressable onPress={() => { stopSfx(); setFlipped(hidden.length); }} accessibilityRole="button" style={styles.stripBtn}><Txt v="small" color="#FFFFFF" style={{ fontWeight: '700' }}>{t('reveal.skip')}</Txt></Pressable>}
        </View>
        <View style={{ flex: 1, justifyContent: 'center', gap: 6 }}>
          {round.slots.map((s) => {
            const pal = rankPalette(s.rank);
            const claimed = !!s.claimedBy;
            const visible = claimed || shown.has(s.rank);
            const drum = !done && s.rank === next;
            const solid = claimed || s.rank >= 10;
            return (
              <View key={s.rank} style={[styles.row, { minHeight: rowH },
                claimed ? { backgroundColor: color.tint, borderColor: color.surface2 } : null,
                !visible && !drum ? { borderStyle: 'dashed' } : null,
                drum ? { borderColor: color.gold, borderWidth: 3 } : null]}>
                <View>
                  <View style={[styles.rank, { width: 30 * k, height: 30 * k, borderRadius: 9 * k },
                    solid ? { backgroundColor: pal.base, borderBottomWidth: 3, borderBottomColor: pal.deep } : { backgroundColor: color.tint, borderWidth: 1.5, borderColor: color.surface2 }]}>
                    <Txt v="number" color={solid ? pal.ink : color.accentDeep} style={{ fontSize: 14 * k, lineHeight: 17 * k }}>{s.rank}</Txt>
                  </View>
                  {claimed ? <View style={styles.finder}><Avatar name={p.name(s.claimedBy)} tint={p.tint(s.claimedBy!)} emoji={p.emoji(s.claimedBy)} size={18 * k} /></View> : null}
                </View>
                {visible ? (
                  <Flip on={!claimed}>
                    <Txt numberOfLines={3} style={{ fontSize: 15 * k, lineHeight: 20 * k, fontWeight: claimed ? '700' : '600' }} color={claimed ? color.text : color.textDim}>{L(s.text)}</Txt>
                    <Txt v="small" dim numberOfLines={1} style={{ fontSize: 11 * k, lineHeight: 14 * k }}>{claimed ? (s.valueNote ? ltr(s.valueNote) : p.name(s.claimedBy)) : t('reveal.nobody')}</Txt>
                  </Flip>
                ) : drum ? (
                  <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
                    {[1, 0.6, 0.3].map((o, i) => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color.accent, opacity: o }} />)}
                  </View>
                ) : (
                  <Icon name="lock" size={14} color={color.textFaint} style={{ flex: 1 }} />
                )}
                <Txt v="number" color={pal.points} style={{ fontSize: 13 * k, lineHeight: 16 * k }}>{ltr(s.points > 0 ? `+${s.points}` : `${s.points}`.replace('-', '−'))}</Txt>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** The answer card turning over. */
function Flip({ on, children }: { on: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(on && !reduced ? 0 : 1)).current;
  useEffect(() => {
    if (!on || reduced) return;
    Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [on, reduced, v]);
  // rotateX 90° → 0° (the card turning over towards you)
  return <Animated.View style={{ flex: 1, minWidth: 0, opacity: v, transform: [{ perspective: 600 }, { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '0deg'] }) }] }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color.bg, paddingHorizontal: space(4), zIndex: 50 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 14, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.lineSoft },
  rank: { alignItems: 'center', justifyContent: 'center' },
  finder: { position: 'absolute', bottom: -5, end: -6, borderRadius: 12, borderWidth: 2, borderColor: color.surface },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: space(3.5), paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: color.text },
  stripBtn: { height: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
});
