import { REVEAL_STEP_MS } from '@outrank/shared';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useLocalized } from '../app-context';
import { color, inkOn, radius, rankColor, space } from '../theme';
import { Avatar, Button, ltr, Txt, useReducedMotion } from '../ui';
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
        <Txt v="label" color={color.gold} center>{t('reveal.title')}</Txt>
        <Txt v="h2" center numberOfLines={2} style={{ marginTop: 2, fontSize: 22 * k, lineHeight: 28 * k }}>{L(round.title)}</Txt>
        <View style={{ flex: 1, justifyContent: 'center', gap: space(1.5), marginTop: space(3) }}>
          {round.slots.map((s) => {
            const tint = rankColor(s.rank);
            const claimed = !!s.claimedBy;
            const visible = claimed || shown.has(s.rank);
            const drum = !done && s.rank === next;
            return (
              <View key={s.rank} style={[styles.row, { minHeight: 44 * k }, claimed ? styles.rowClaimed : null, drum ? { borderColor: color.gold, borderWidth: 2 } : null]}>
                <View style={[styles.rank, { backgroundColor: tint, width: 28 * k, height: 28 * k, borderRadius: 14 * k }]}>
                  <Txt v="number" color={inkOn(tint)} style={{ fontSize: 14 * k, lineHeight: 17 * k }}>{s.rank}</Txt>
                </View>
                {visible ? (
                  <Flip on={!claimed}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                      <Txt numberOfLines={1} style={{ flex: 1, fontSize: 16 * k, lineHeight: 22 * k }} color={claimed ? color.textDim : color.text}>{L(s.text)}</Txt>
                      {claimed ? <Avatar name={p.name(s.claimedBy)} tint={p.tint(s.claimedBy!)} emoji={p.emoji(s.claimedBy)} size={22} /> : null}
                    </View>
                  </Flip>
                ) : (
                  <Txt style={{ flex: 1, fontSize: 16 * k, lineHeight: 22 * k, letterSpacing: 4 }} color={drum ? color.gold : color.textFaint}>{drum ? '• • •' : '?'}</Txt>
                )}
                <Txt v="number" color={tint} style={{ fontSize: 14 * k, lineHeight: 18 * k }}>{ltr(s.points > 0 ? `+${s.points}` : `${s.points}`)}</Txt>
              </View>
            );
          })}
        </View>
        <View style={{ marginTop: space(3) }}>
          {done
            ? <Button label={t('reveal.close')} icon="check" onPress={() => setOpen(false)} />
            : <Pressable onPress={() => { stopSfx(); setFlipped(hidden.length); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', padding: space(2) }}>
                <Txt v="small" dim>{t('reveal.skip')}</Txt>
              </Pressable>}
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
    Animated.spring(v, { toValue: 1, friction: 6, tension: 90, useNativeDriver: native }).start();
  }, [on, reduced, v]);
  return <Animated.View style={{ flex: 1, opacity: v, transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color.bg, paddingHorizontal: space(4), zIndex: 50 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2.5), minHeight: 44, paddingHorizontal: space(3), borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  rowClaimed: { backgroundColor: color.surface2 + '66' },
  rank: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
