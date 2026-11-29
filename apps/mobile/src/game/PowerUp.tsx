import { WILD_MS } from '@outrank/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useApp } from '../app-context';
import { Icon3D } from '../icons3d';
import { color, radius, space } from '../theme';
import { ltr, Txt, useReducedMotion } from '../ui';

export interface Burst { key: number; card: 'wild' | 'streak'; name: string; mult?: number }

const native = Platform.OS !== 'web';

/**
 * The "super power" moment on every screen (host included). Taps pass through, so the game is
 * never blocked. Wild (design 2.0, 3 s): the board fades behind paper, a coral card drops in
 * turning −12° → −3°, the multiplier counts ×1 → ×N, sparkles twinkle, then it shrinks away.
 * Streak: a shorter blue card. With reduced motion both simply fade in and out.
 */
export function PowerUp({ burst, onDone, big = false }: { burst: Burst; onDone: () => void; big?: boolean }) {
  const { t } = useApp();
  const reduced = useReducedMotion();
  const wild = burst.card === 'wild';
  const k = big ? 1.5 : 1;
  const mult = burst.mult ?? 5;
  const drop = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const out = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;
  const [count, setCount] = useState(reduced || !wild ? mult : 1);
  const done = useRef(onDone);
  done.current = onDone;
  const total = wild ? WILD_MS : 1900;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (reduced) {
      timers.push(setTimeout(() => done.current(), total));
      return () => timers.forEach(clearTimeout);
    }
    Animated.spring(drop, { toValue: 1, friction: 6, tension: 70, useNativeDriver: native }).start();
    const tw = Animated.loop(Animated.sequence([
      Animated.timing(twinkle, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      Animated.timing(twinkle, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
    ]));
    tw.start();
    // ×1 → ×N in 650 ms, starting once the card has landed.
    if (wild) for (let i = 2; i <= mult; i++) timers.push(setTimeout(() => setCount(i), 450 + ((i - 1) * 650) / (mult - 1 || 1)));
    timers.push(setTimeout(() => Animated.timing(out, { toValue: 1, duration: 200, useNativeDriver: native }).start(() => done.current()), total - 200));
    return () => { timers.forEach(clearTimeout); tw.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tint = wild ? color.wild : color.streak;
  const deep = wild ? color.wildDeep : color.streakDeep;
  const translateY = drop.interpolate({ inputRange: [0, 1], outputRange: [-420, 0] });
  const rotate = drop.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '-3deg'] });
  const scale = out.interpolate({ inputRange: [0, 1], outputRange: [1, 0.92] });
  const opacity = out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const sparkle = twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const sparkleScale = twinkle.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const spots = useMemo(() => [[-150, -170, 56], [140, -190, 48], [-170, 150, 46], [150, 170, 60], [-210, -10, 40], [210, 0, 42]], []);

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { opacity }]} accessibilityLiveRegion="polite"
      accessibilityLabel={wild ? t('power.wildSubN', { name: burst.name, n: mult }) : t('power.streakSub', { name: burst.name })}>
      <View style={styles.paper} />
      {!reduced ? spots.map(([x, y, s], i) => (
        <Animated.View key={i} style={{ position: 'absolute', opacity: sparkle, transform: [{ translateX: x * k }, { translateY: y * k }, { scale: sparkleScale }] }}>
          <Icon3D name="sparkles" size={s * k} />
        </Animated.View>
      )) : null}
      <Animated.View style={[styles.card, {
        width: (wild ? 330 : 300) * k, paddingVertical: space(7) * k, borderRadius: 30 * k, backgroundColor: tint, borderBottomColor: deep,
        transform: [{ translateY }, { rotate }, { scale }],
      }]}>
        <View style={[styles.dashed, { borderRadius: 22 * k }]} />
        <View style={[styles.face, { width: 104 * k, height: 104 * k, borderRadius: 52 * k, borderBottomColor: deep }]}>
          <Icon3D name={wild ? 'joker' : 'fire'} size={76 * k} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: space(4) }}>
          <Txt v="hero" color="#FFFFFF" style={{ fontSize: 50 * k, lineHeight: 60 * k }}>{wild ? t('cards.wild') : t('cards.streak')}</Txt>
          {wild ? <Txt v="number" color="#FFFFFF" style={{ fontSize: 60 * k, lineHeight: 68 * k, fontFamily: 'Rubik_900Black' }}>{ltr(`×${count}`)}</Txt> : null}
        </View>
        <Txt center color="#FFFFFF" style={{ fontSize: 16 * k, lineHeight: 24 * k, fontWeight: '600', marginTop: space(2), paddingHorizontal: space(5) }}>
          {wild ? t('power.wildSubN', { name: burst.name, n: mult }) : t('power.streakSub', { name: burst.name })}
        </Txt>
        {wild ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: space(4) }}>
            <View style={[styles.example, { backgroundColor: 'rgba(255,255,255,0.18)' }]}><Txt v="number" color="#FFFFFF" style={{ fontSize: 14 * k }}>{ltr(`+4 → +${4 * mult}`)}</Txt></View>
            <View style={[styles.example, { backgroundColor: '#FFFFFF' }]}><Txt v="number" color={color.badInk} style={{ fontSize: 14 * k }}>{ltr(`−11 → −${11 * mult}`)}</Txt></View>
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 70 },
  paper: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(243,247,242,0.86)' },
  card: { alignItems: 'center', borderBottomWidth: 10, shadowColor: '#933B1E', shadowOpacity: 0.4, shadowRadius: 30, shadowOffset: { width: 0, height: 20 }, elevation: 14, maxWidth: '92%' },
  dashed: { position: 'absolute', top: 12, left: 12, right: 12, bottom: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.35)' },
  face: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 6 },
  example: { height: 34, paddingHorizontal: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
