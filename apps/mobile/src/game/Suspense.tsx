import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useApp } from '../app-context';
import { color, radius, space } from '../theme';
import { Avatar, Confetti, ltr, Txt, useReducedMotion } from '../ui';
import { BIG_ANSWER_MS } from '@outrank/shared';
import { SUSPENSE_MS } from './sound';

const native = Platform.OS !== 'web';
/** After the build-up: the BOOM and the result. Build-up + result = 7 seconds. */
export const RESULT_MS = BIG_ANSWER_MS - SUSPENSE_MS;

export interface SuspenseMoment { key: number; playerId: string; name: string; tint: string; emoji?: string; rank: number; points: number; positive: boolean; combo: boolean }

/** Until when a suspense moment is on screen (the results reveal waits for it). */
export let suspenseUntil = 0;
export const startSuspense = () => { suspenseUntil = Date.now() + SUSPENSE_MS + RESULT_MS; };

/**
 * Answers #10, #11 and #12 start exactly the same way, so the room has to guess: +20 or a trap?
 * 5 seconds of build-up (spotlight pulsing faster, drum shaking, the bar filling, the screen
 * trembling more and more), then a BOOM: white flash, shockwaves, the result slamming in, with
 * confetti for +20 or falling broken hearts for a trap. `big` is the TV size.
 */
export function Suspense({ moment, onDone, big = false }: { moment: SuspenseMoment; onDone: () => void; big?: boolean }) {
  const { t } = useApp();
  const reduced = useReducedMotion();
  const k = big ? 1.45 : 1;
  const [shown, setShown] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const tremble = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const boom = useRef(new Animated.Value(0)).current;
  const waves = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const loops: Animated.CompositeAnimation[] = [];
    const loop = (v: Animated.Value, ms: number, to = 1) => {
      const a = Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: to, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      ]));
      a.start(); loops.push(a); return a;
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (!reduced) {
      // Heartbeat spotlight speeds up: slow, faster, fastest.
      let beat = loop(pulse, 520);
      timers.push(setTimeout(() => { beat.stop(); beat = loop(pulse, 320); }, SUSPENSE_MS * 0.45));
      timers.push(setTimeout(() => { beat.stop(); beat = loop(pulse, 170); }, SUSPENSE_MS * 0.75));
      const drum = Animated.loop(Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 80, easing: Easing.linear, useNativeDriver: native }),
        Animated.timing(shake, { toValue: -1, duration: 80, easing: Easing.linear, useNativeDriver: native }),
      ]));
      drum.start(); loops.push(drum);
      // The whole screen trembles in the last stretch.
      timers.push(setTimeout(() => {
        const tr = Animated.loop(Animated.sequence([
          Animated.timing(tremble, { toValue: 1, duration: 45, useNativeDriver: native }),
          Animated.timing(tremble, { toValue: -1, duration: 45, useNativeDriver: native }),
        ]));
        tr.start(); loops.push(tr);
      }, SUSPENSE_MS * 0.7));
    }
    Animated.timing(bar, { toValue: 1, duration: SUSPENSE_MS, easing: Easing.in(Easing.quad), useNativeDriver: false }).start();

    // BOOM
    timers.push(setTimeout(() => {
      loops.forEach((l) => l.stop());
      tremble.setValue(0);
      setShown(true);
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 450, useNativeDriver: native }).start();
      Animated.spring(boom, { toValue: 1, friction: 4, tension: 140, useNativeDriver: native }).start();
      if (!reduced) {
        waves.forEach((w, i) => {
          w.setValue(0);
          Animated.timing(w, { toValue: 1, duration: 1100, delay: i * 160, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
        });
      }
    }, SUSPENSE_MS));
    timers.push(setTimeout(() => done.current(), SUSPENSE_MS + RESULT_MS));
    return () => { timers.forEach(clearTimeout); loops.forEach((l) => l.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tone = moment.positive ? color.good : color.bad;
  const spot = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.22] });
  const spotOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.55] });
  const rotate = shake.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] });
  const jitter = tremble.interpolate({ inputRange: [-1, 1], outputRange: [-6 * k, 6 * k] });
  const slam = boom.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] });
  const width = bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View pointerEvents="none" style={[styles.overlay, { backgroundColor: shown ? tone : '#0F2A1D' }]}>
      <Animated.View style={[styles.center, { transform: [{ translateX: jitter }] }]}>
        <Avatar name={moment.name} tint={moment.tint} emoji={moment.emoji} size={64 * k} ring="#FFFFFF" />
        <Txt v="h2" color="#FFFFFF" center style={{ marginTop: space(3), fontSize: 22 * k, lineHeight: 28 * k }}>{t('suspense.answer', { name: moment.name })}</Txt>
        {!shown ? (
          <>
            <View style={{ width: 220 * k, height: 220 * k, alignItems: 'center', justifyContent: 'center', marginVertical: space(3) }}>
              <Animated.View style={[styles.spot, { width: 200 * k, height: 200 * k, borderRadius: 100 * k, opacity: spotOpacity, transform: [{ scale: spot }] }]} />
              <Animated.Text style={{ fontSize: 96 * k, lineHeight: 120 * k, transform: [{ rotate }] }}>🥁</Animated.Text>
            </View>
            <Txt v="title" color="#FFFFFF" center style={{ fontSize: 28 * k, lineHeight: 36 * k }}>{t('suspense.question')}</Txt>
            <View style={[styles.track, { width: 260 * k, height: 10 * k }]}>
              <Animated.View style={[styles.fill, { width }]} />
            </View>
          </>
        ) : (
          <Animated.View style={{ alignItems: 'center', transform: [{ scale: slam }] }}>
            <Txt style={{ fontSize: 96 * k, lineHeight: 120 * k, marginVertical: space(2) }}>{moment.positive ? '🎉' : '💥'}</Txt>
            <View style={[styles.pill, { paddingHorizontal: space(6) * k }]}>
              <Txt v="hero" color={tone} style={{ fontSize: 56 * k, lineHeight: 66 * k }}>{ltr(moment.points > 0 ? `+${moment.points}` : `${moment.points}`)}</Txt>
            </View>
            <Txt v="title" color="#FFFFFF" center style={{ marginTop: space(3), fontSize: 26 * k, lineHeight: 34 * k }}>
              {moment.combo ? t('suspense.combo') : moment.positive ? t('suspense.good', { rank: moment.rank }) : t('suspense.bad', { rank: moment.rank })}
            </Txt>
          </Animated.View>
        )}
      </Animated.View>
      {shown ? waves.map((w, i) => (
        <Animated.View key={i} style={[styles.wave, {
          width: 160 * k, height: 160 * k, borderRadius: 80 * k,
          opacity: w.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }),
          transform: [{ scale: w.interpolate({ inputRange: [0, 1], outputRange: [0.3, 6] }) }],
        }]} />
      )) : null}
      {shown && moment.positive ? <Confetti count={big ? 90 : 50} /> : null}
      {shown && !moment.positive ? <Falling big={big} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: flash }]} />
    </View>
  );
}

/** Broken hearts falling after a trap answer. */
function Falling({ big }: { big: boolean }) {
  const reduced = useReducedMotion();
  const items = useMemo(() => Array.from({ length: big ? 18 : 12 }, () => ({ left: Math.random() * 95, delay: Math.random() * 600, size: (22 + Math.random() * 18) * (big ? 1.6 : 1) })), [big]);
  if (reduced) return null;
  return <View style={StyleSheet.absoluteFill}>{items.map((it, i) => <Drop key={i} {...it} emoji={i % 3 ? '💔' : '😱'} />)}</View>;
}
function Drop({ left, delay, size, emoji }: { left: number; delay: number; size: number; emoji: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1700, delay, easing: Easing.in(Easing.quad), useNativeDriver: native }).start(); }, [v, delay]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [-60, 1100] });
  return <Animated.Text style={{ position: 'absolute', top: 0, left: `${left}%`, fontSize: size, transform: [{ translateY }] }}>{emoji}</Animated.Text>;
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: space(6), zIndex: 80, overflow: 'hidden' },
  center: { alignItems: 'center' },
  spot: { position: 'absolute', backgroundColor: color.gold },
  track: { marginTop: space(5), borderRadius: 99, backgroundColor: '#FFFFFF33', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99, backgroundColor: color.gold },
  pill: { paddingVertical: space(2), borderRadius: radius.xl, backgroundColor: '#FFFFFF' },
  wave: { position: 'absolute', borderWidth: 6, borderColor: '#FFFFFF' },
});
