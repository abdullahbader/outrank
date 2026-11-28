import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useApp } from '../app-context';
import { color, radius, space } from '../theme';
import { Avatar, ltr, Txt, useReducedMotion } from '../ui';
import { SUSPENSE_MS } from './sound';

const native = Platform.OS !== 'web';
const RESULT_MS = 1600;

export interface SuspenseMoment { key: number; playerId: string; name: string; tint: string; emoji?: string; rank: number; points: number; positive: boolean; combo: boolean }

/** Until when a suspense moment is on screen (the results reveal waits for it). */
export let suspenseUntil = 0;
export const startSuspense = () => { suspenseUntil = Date.now() + SUSPENSE_MS + RESULT_MS; };

/**
 * Answers #10, #11 and #12 start the same way, so the room has to guess: +20 or a trap? A tense
 * build-up (same sound for all three), then the result with a happy or a sad ending.
 */
export function Suspense({ moment, onDone }: { moment: SuspenseMoment; onDone: () => void }) {
  const { t } = useApp();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = reduced ? null : Animated.loop(Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 90, easing: Easing.linear, useNativeDriver: native }),
      Animated.timing(shake, { toValue: -1, duration: 90, easing: Easing.linear, useNativeDriver: native }),
    ]));
    loop?.start();
    const a = setTimeout(() => {
      loop?.stop();
      setShown(true);
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 110, useNativeDriver: native }).start();
    }, SUSPENSE_MS);
    const b = setTimeout(onDone, SUSPENSE_MS + RESULT_MS);
    return () => { clearTimeout(a); clearTimeout(b); loop?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tone = moment.positive ? color.good : color.bad;
  const rotate = shake.interpolate({ inputRange: [-1, 1], outputRange: ['-4deg', '4deg'] });
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

  return (
    <View pointerEvents="none" style={[styles.overlay, { backgroundColor: shown ? tone + 'EE' : '#193B2AEE' }]}>
      <Avatar name={moment.name} tint={moment.tint} emoji={moment.emoji} size={64} ring="#FFFFFF" />
      <Txt v="h2" color="#FFFFFF" center style={{ marginTop: space(3) }}>{t('suspense.answer', { name: moment.name })}</Txt>
      {!shown ? (
        <>
          <Animated.Text style={{ fontSize: 84, lineHeight: 104, marginVertical: space(4), transform: [{ rotate }] }}>🥁</Animated.Text>
          <Txt v="title" color="#FFFFFF" center>{t('suspense.question')}</Txt>
        </>
      ) : (
        <Animated.View style={{ alignItems: 'center', transform: [{ scale }] }}>
          <Txt style={{ fontSize: 84, lineHeight: 104, marginVertical: space(3) }}>{moment.positive ? '🎉' : '😱'}</Txt>
          <View style={styles.pill}>
            <Txt v="hero" color={tone}>{ltr(moment.points > 0 ? `+${moment.points}` : `${moment.points}`)}</Txt>
          </View>
          <Txt v="title" color="#FFFFFF" center style={{ marginTop: space(3) }}>
            {moment.combo ? t('suspense.combo') : moment.positive ? t('suspense.good', { rank: moment.rank }) : t('suspense.bad', { rank: moment.rank })}
          </Txt>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: space(6), zIndex: 80 },
  pill: { paddingHorizontal: space(6), paddingVertical: space(2), borderRadius: radius.xl, backgroundColor: '#FFFFFF' },
});
