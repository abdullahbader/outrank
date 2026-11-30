import { BIG_ANSWER_MS } from '@outrank/shared';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp, useLocalized } from '../app-context';
import { Icon3D } from '../icons3d';
import { color, space } from '../theme';
import { Avatar, Confetti, ltr, Txt, useReducedMotion } from '../ui';
import { SUSPENSE_MS } from './sound';

const native = Platform.OS !== 'web';
/** After the build-up: the BOOM and the result. Build-up + result = 7 seconds. */
export const RESULT_MS = BIG_ANSWER_MS - SUSPENSE_MS;
const BEATS = 5;

type Localized = { en: string; ar?: string };
export interface SuspenseMoment {
  key: number; playerId: string; name: string; tint: string; emoji?: string; rank: number; points: number; positive: boolean; combo: boolean;
  answer?: Localized | null; scoreAfter?: number; gained?: number; nextName?: string | null;
}

/** Until when a suspense moment is on screen (the results reveal waits for it). */
export let suspenseUntil = 0;
export const startSuspense = () => { suspenseUntil = Date.now() + SUSPENSE_MS + RESULT_MS; };

const beat = () => { if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };

/**
 * Answers #10, #11 and #12 start exactly the same way, so the room has to guess (design 2.0, 7 s):
 * 0–5 s  build-up: the answer big, rings pulsing on 5 drum beats, a spotlight moving across
 *        +20 / −11 / −12 and slowing down like a wheel, the beat bar filling.
 * 5–7 s  BOOM: a colour flash; +20 = field green, sun rays, confetti, the points springing in;
 *        trap = red, the screen shakes, "Trap!". Score goes old → new. `big` is the TV size.
 */
export function Suspense({ moment, onDone, big = false }: { moment: SuspenseMoment; onDone: () => void; big?: boolean }) {
  const { t } = useApp();
  const L = useLocalized();
  const reduced = useReducedMotion();
  const k = big ? 1.6 : 1;
  const [shown, setShown] = useState(false);
  const [beats, setBeats] = useState(0);
  const [spot, setSpot] = useState(0);
  const ring = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    // 5 drum beats: rings pulse and the bar fills on each one.
    for (let i = 1; i <= BEATS; i++) {
      timers.push(setTimeout(() => {
        setBeats(i);
        beat();
        if (!reduced) { ring.setValue(0); Animated.timing(ring, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: native }).start(); }
      }, ((i - 1) * SUSPENSE_MS) / BEATS));
    }
    // The spotlight moves across the three outcomes, slowing from 250 to 600 ms a step.
    if (!reduced) {
      let at = 0, step = 250, i = 0;
      while (at + step < SUSPENSE_MS - 150) {
        at += step; i += 1; const idx = i % 3;
        timers.push(setTimeout(() => setSpot(idx), at));
        step = Math.min(600, step * 1.12);
      }
    }
    // BOOM
    timers.push(setTimeout(() => {
      setShown(true);
      if (Platform.OS !== 'web') Haptics.notificationAsync(moment.positive ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: reduced ? 200 : 150, useNativeDriver: native }).start();
      if (reduced) { pop.setValue(1); return; }
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: native }).start();
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 40000, easing: Easing.linear, useNativeDriver: native })).start();
      if (!moment.positive) {
        Animated.sequence([0, 1, 2].flatMap(() => [
          Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: native }),
          Animated.timing(shake, { toValue: -1, duration: 50, useNativeDriver: native }),
        ]).concat([Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: native })])).start();
      }
    }, SUSPENSE_MS));
    timers.push(setTimeout(() => done.current(), SUSPENSE_MS + RESULT_MS));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const answer = moment.answer ? L(moment.answer) : '';
  const before = (moment.scoreAfter ?? 0) - (moment.gained ?? moment.points);

  if (!shown) {
    const tiles = [{ n: '+20', bg: color.gold, ink: color.goldInk, lip: color.goldDeep }, { n: '−11', bg: color.bad, ink: '#FFFFFF', lip: color.badDeep }, { n: '−12', bg: color.bad, ink: '#FFFFFF', lip: color.badDeep }];
    const rs = ring.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] });
    const ro = ring.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.35, 0.9, 0.35] });
    return (
      <View pointerEvents="none" style={[styles.overlay, { backgroundColor: color.bg }]}>
        <View style={[styles.glow, { width: 640 * k, height: 640 * k, borderRadius: 320 * k }]} />
        {[1, 1.45, 1.9, 2.35].map((m, i) => (
          <Animated.View key={i} style={[styles.ringLine, { width: 260 * k * m, height: 260 * k * m, borderRadius: 130 * k * m, opacity: reduced ? 0.6 : ro, transform: [{ scale: reduced ? 1 : rs }] }]} />
        ))}
        <View style={styles.center}>
          <Icon3D name="drum" size={72 * k} />
          <View style={[styles.whoPill, { height: 46 * k, paddingStart: 6 * k, paddingEnd: 16 * k, marginTop: space(3) }]}>
            <Avatar name={moment.name} tint={moment.tint} emoji={moment.emoji} size={34 * k} />
            <Txt style={{ fontSize: 17 * k, lineHeight: 22 * k, fontWeight: '700' }}>{t('suspense.answer', { name: moment.name })}</Txt>
          </View>
          {answer ? <Txt v="hero" center numberOfLines={2} style={{ fontSize: 44 * k, lineHeight: 54 * k, marginTop: space(3), paddingHorizontal: space(4) }}>{answer}</Txt> : null}
          <Txt v="title" center color={color.textDim} style={{ fontSize: 24 * k, lineHeight: 32 * k, marginTop: space(1), marginBottom: space(5) * k }}>{t('suspense.question')}</Txt>
          <View style={{ flexDirection: 'row', gap: 14 * k, direction: 'ltr' }}>
            {tiles.map((x, i) => {
              const on = !reduced && spot === i;
              return (
                <View key={x.n} style={[{ borderRadius: 18 * k + 6 }, on ? { padding: 4, borderWidth: 4, borderColor: x.bg, margin: -8, transform: [{ scale: 1.08 }] } : null]}>
                  <View style={{ width: 96 * k, height: 64 * k, borderRadius: 18 * k, backgroundColor: x.bg, borderBottomWidth: 5, borderBottomColor: x.lip, alignItems: 'center', justifyContent: 'center', opacity: reduced || on ? 1 : 0.55 }}>
                    <Txt v="number" color={x.ink} style={{ fontSize: 30 * k, lineHeight: 36 * k, fontFamily: 'Rubik_900Black' }}>{ltr(x.n)}</Txt>
                  </View>
                </View>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space(7) * k, direction: 'ltr' }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {Array.from({ length: BEATS }, (_, i) => <View key={i} style={{ width: 40 * k, height: 10 * k, borderRadius: 5 * k, backgroundColor: i < beats ? color.text : color.line }} />)}
            </View>
            <Txt v="number" color={color.textDim} style={{ fontSize: 16 * k }}>{reduced ? ltr(String(BEATS - beats + 1)) : ltr(`${beats} / ${BEATS}`)}</Txt>
          </View>
        </View>
      </View>
    );
  }

  const tone = moment.positive ? color.secondary : color.bad;
  const scale = pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.6, 1.08, 1] });
  const jitter = shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const pts = moment.points > 0 ? `+${moment.points}` : `${moment.points}`.replace('-', '−');
  return (
    <View pointerEvents="none" style={[styles.overlay, { backgroundColor: tone }]}>
      {!reduced ? <Rays rotate={rotate} /> : null}
      <Animated.View style={[styles.center, { transform: [{ translateX: jitter }] }]}>
        {moment.positive ? (
          <>
            <Animated.View style={[styles.badge10, { width: 110 * k, height: 110 * k, borderRadius: 55 * k, transform: [{ scale }] }]}>
              <Icon3D name={moment.combo ? 'popper' : 'glowstar'} size={40 * k} />
              <Txt v="number" color={color.goldInk} style={{ fontSize: 24 * k, lineHeight: 28 * k, fontFamily: 'Rubik_900Black' }}>{moment.combo ? ltr('11+12') : ltr(`#${moment.rank}`)}</Txt>
            </Animated.View>
            <Animated.Text style={[styles.giant, { fontSize: 150 * k, lineHeight: 160 * k, transform: [{ scale }] }]}>{ltr(pts)}</Animated.Text>
            <Txt v="title" center color="#FFFFFF" style={{ fontSize: 26 * k, lineHeight: 34 * k, paddingHorizontal: space(4) }}>
              {moment.combo ? t('suspense.combo') : t('suspense.boomGood', { answer: answer || `#${moment.rank}` })}
            </Txt>
          </>
        ) : (
          <>
            <View style={[styles.trapTile, { width: 110 * k, height: 110 * k, borderRadius: 30 * k }]}><Icon3D name="trap" size={80 * k} /></View>
            <Txt v="hero" center color="#FFFFFF" style={{ fontSize: 60 * k, lineHeight: 72 * k, marginTop: space(4) }}>{t('suspense.trapTitle')}</Txt>
            <Animated.Text style={[styles.giant, { fontSize: 140 * k, lineHeight: 150 * k, transform: [{ scale }] }]}>{ltr(pts)}</Animated.Text>
            <Txt center color="#FFFFFF" style={{ fontSize: 18 * k, lineHeight: 26 * k, fontWeight: '700', paddingHorizontal: space(4) }}>
              {t('suspense.trapWas', { answer: answer || '?', rank: moment.rank })}
            </Txt>
          </>
        )}
        <View style={[styles.scorePill, { height: 54 * k, paddingStart: 8 * k, paddingEnd: 20 * k, marginTop: space(6) }]}>
          <Avatar name={moment.name} tint={moment.tint} emoji={moment.emoji} size={38 * k} />
          <Txt style={{ fontSize: 18 * k, lineHeight: 24 * k, fontWeight: '700' }}>{moment.name}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, direction: 'ltr' }}>
            <Txt v="number" color={color.textDim} style={{ fontSize: 20 * k }}>{before}</Txt>
            <Txt v="number" color={color.textDim} style={{ fontSize: 18 * k }}>→</Txt>
            <Txt v="number" color={moment.positive ? color.accent : color.bad} style={{ fontSize: 24 * k, fontFamily: 'Rubik_900Black' }}>{moment.scoreAfter ?? 0}</Txt>
          </View>
        </View>
        {!moment.positive && moment.nextName ? <Txt color="#FFFFFFD9" style={{ fontSize: 14 * k, marginTop: space(5), fontWeight: '600' }}>{t('suspense.passesTo', { name: moment.nextName })}</Txt> : null}
      </Animated.View>
      {moment.positive ? <Confetti count={big ? 90 : 50} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: flash }]} />
    </View>
  );
}

/**
 * Soft sun rays behind the result (white wedges, rotating slowly). Drawn small and scaled up to
 * cover the screen: Android refuses to draw one graphic bigger than about 100 MB, and a
 * screen-sized-times-three drawing crashed the app (Canvas: trying to draw too large bitmap).
 */
const RAYS = 400;
function Rays({ rotate }: { rotate: Animated.AnimatedInterpolation<string> }) {
  const { width, height } = useWindowDimensions();
  const scale = (Math.hypot(width, height) * 1.1) / RAYS;
  const n = 20;
  const r = RAYS / 2;
  const paths = Array.from({ length: n }, (_, i) => {
    const a0 = (i * 2 * Math.PI) / n, a1 = a0 + Math.PI / n;
    return `M0 0 L${Math.cos(a0) * r} ${Math.sin(a0) * r} L${Math.cos(a1) * r} ${Math.sin(a1) * r} Z`;
  });
  return (
    <Animated.View style={[styles.rays, { transform: [{ scale }, { rotate }] }]}>
      <Svg width={RAYS} height={RAYS} viewBox={`${-r} ${-r} ${RAYS} ${RAYS}`}>
        {paths.map((d, i) => <Path key={i} d={d} fill="#FFFFFF" fillOpacity={0.09} />)}
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 80, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(4) },
  glow: { position: 'absolute', backgroundColor: color.goldSoft, opacity: 0.8 },
  ringLine: { position: 'absolute', borderWidth: 2, borderColor: color.surface2 },
  whoPill: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 999, backgroundColor: color.surface, borderWidth: 1.5, borderColor: color.line },
  rays: { position: 'absolute', width: RAYS, height: RAYS, alignItems: 'center', justifyContent: 'center' },
  badge10: { backgroundColor: color.gold, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 7, borderBottomColor: color.goldDeep },
  giant: { color: '#FFFFFF', fontFamily: 'Rubik_900Black', textAlign: 'center', marginTop: space(2), textShadowColor: 'rgba(0,0,0,0.2)', textShadowOffset: { width: 0, height: 6 }, textShadowRadius: 0 },
  trapTile: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 6, borderBottomColor: color.badDeep, transform: [{ rotate: '-6deg' }] },
  scorePill: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 999, backgroundColor: '#FFFFFF', borderBottomWidth: 5, borderBottomColor: 'rgba(0,0,0,0.2)' },
});
