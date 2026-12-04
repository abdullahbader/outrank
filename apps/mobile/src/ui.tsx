import { Icon as Feather } from './icons';
import { has3D, Icon3D } from './icons3d';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useApp } from './app-context';
import { API_URL } from './config';
import { color, font, inkOn, ladderHeight, lipOf, radius, readableText, shadow, space } from './theme';

export type IconName = string;

// ───────────── text

type TxtVariant = 'hero' | 'title' | 'h2' | 'body' | 'small' | 'label' | 'number';

export function Txt({ children, v = 'body', style, dim, faint, center, numberOfLines, color: c, auto }: {
  children: ReactNode; v?: TxtVariant; style?: StyleProp<TextStyle>; dim?: boolean; faint?: boolean; center?: boolean; numberOfLines?: number; color?: string;
  /** Text typed by people (chat): direction follows the text's own language. */
  auto?: boolean;
}) {
  const { locale } = useApp();
  const ar = locale === 'ar';
  const base: TextStyle = ({
    hero: { fontFamily: ar ? font.arBold : font.display, fontSize: 40, lineHeight: ar ? 56 : 44, letterSpacing: ar ? 0 : -1 },
    title: { fontFamily: ar ? font.arBold : font.display, fontSize: 28, lineHeight: ar ? 42 : 34, letterSpacing: ar ? 0 : -0.3 },
    h2: { fontFamily: ar ? font.arBold : font.display, fontSize: 20, lineHeight: ar ? 32 : 26, letterSpacing: ar ? 0 : -0.2 },
    body: { fontFamily: ar ? font.ar : font.body, fontSize: 16, lineHeight: ar ? 26 : 24 },
    small: { fontFamily: ar ? font.ar : font.bodyMedium, fontSize: 13, lineHeight: ar ? 21 : 19 },
    label: { fontFamily: ar ? font.arBold : font.bodyBold, fontSize: 12, lineHeight: ar ? 18 : 16, letterSpacing: ar ? 0 : 0.96, textTransform: ar ? 'none' : 'uppercase' },
    number: { fontFamily: font.number, fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
  } as Record<TxtVariant, TextStyle>)[v];
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[base, { color: c ? readableText(c) : (faint ? color.textFaint : dim ? color.textDim : color.text), textAlign: center ? 'center' : 'auto', writingDirection: auto ? 'auto' : ar ? 'rtl' : 'ltr' }, style]}
    >
      {children}
    </Text>
  );
}

/** Keep numbers, codes and names left-to-right inside Arabic text. */
export const ltr = (s: string | number) => `⁦${s}⁩`;

// ───────────── layout

export function Screen({ children, scroll = true, footer, padded = true, scrollEnabled = true }: { children: ReactNode; scroll?: boolean; footer?: ReactNode; padded?: boolean; scrollEnabled?: boolean }) {
  const insets = useSafeAreaInsets();
  const pad = padded ? space(4) : 0;
  const body = scroll ? (
    <ScrollView scrollEnabled={scrollEnabled} contentContainerStyle={{ padding: pad, paddingTop: insets.top + space(3), paddingBottom: insets.bottom + space(8) }} keyboardShouldPersistTaps="handled">
      <View style={styles.maxWidth}>{children}</View>
    </ScrollView>
  ) : (
    <View style={{ flex: 1, padding: pad, paddingTop: insets.top + space(3) }}><View style={[styles.maxWidth, { flex: 1 }]}>{children}</View></View>
  );
  return (
    <View style={styles.screen}>
      {body}
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + space(3) }]}><View style={styles.maxWidth}>{footer}</View></View> : null}
    </View>
  );
}

export function Row({ children, gap = 2, style, wrap }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(gap), flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

export function Gap({ h = 4 }: { h?: number }) { return <View style={{ height: space(h) }} />; }

export function Card({ children, style, glow }: { children: ReactNode; style?: StyleProp<ViewStyle>; glow?: string }) {
  return <View style={[styles.card, glow ? { borderColor: glow, shadowColor: glow, shadowOpacity: 0.35, shadowRadius: 18 } : null, style]}>{children}</View>;
}

export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  const { t, rtl } = useApp();
  return (
    <Row style={{ marginBottom: space(4), minHeight: 44 }}>
      {onBack ? <IconButton icon={rtl ? 'arrow-right' : 'arrow-left'} label={t('common.back')} onPress={onBack} /> : null}
      <View style={{ flex: 1 }}>{title ? <Txt v="h2" numberOfLines={1}>{title}</Txt> : null}</View>
      {right}
    </Row>
  );
}

// ───────────── controls

type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'wild' | 'streak' | 'zip' | 'gold';

/**
 * Design 2.0 button: a solid fill with a 4 px darker "lip" underneath. Pressed, it sinks 3 px onto
 * the lip. Built from two views (not a shadow) so the lip shows on Android too.
 * `icon` is a line icon name, or "e:<emoji>" for a 3D emoji (e.g. "e:joker").
 */
export function Button({ label, onPress, kind = 'primary', icon, disabled, busy, size = 'md', style }: {
  label: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; disabled?: boolean; busy?: boolean; size?: 'md' | 'lg' | 'sm'; style?: StyleProp<ViewStyle>;
}) {
  const bg = { primary: color.accent, secondary: color.surface2, ghost: color.surface, danger: color.bad, wild: color.wild, streak: color.streak, zip: color.zip, gold: color.gold }[kind];
  const fg = kind === 'secondary' ? color.accentDeep : kind === 'ghost' ? color.text : inkOn(bg);
  const h = size === 'lg' ? 56 : size === 'sm' ? 44 : 52;
  const lipC = lipOf(bg);
  const emoji = icon?.startsWith('e:') ? icon.slice(2) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[{ opacity: disabled ? 0.45 : 1 }, style]}
    >
      {({ pressed }) => (
        <View style={{ borderRadius: radius.btn, backgroundColor: lipC, paddingBottom: pressed ? 1 : 4, marginTop: pressed ? 3 : 0 }}>
          <View style={[styles.btn, { backgroundColor: bg, height: h }, kind === 'ghost' ? { borderWidth: 2, borderColor: color.line } : null]}>
            {busy ? <ActivityIndicator color={fg} /> : (
              <Row gap={2}>
                {emoji && has3D(emoji) ? <Icon3D name={emoji} size={size === 'sm' ? 20 : 24} /> : icon ? <Feather name={icon} size={size === 'sm' ? 18 : 20} color={fg} /> : null}
                <Txt v="body" color={fg} numberOfLines={1} style={{ fontSize: size === 'lg' ? 17 : size === 'sm' ? 14 : 16, fontWeight: '700' }}>{label}</Txt>
              </Row>
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** White (or see-through) backgrounds all draw as the standard white square with a border. */
const plainBg = (bg: string) => bg === color.surface || bg.startsWith(color.bg) || bg === 'transparent';

export function IconButton({ icon, label, onPress, tint = color.text, bg = color.surface }: { icon: IconName; label: string; onPress: () => void; tint?: string; bg?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, plainBg(bg) ? { backgroundColor: color.surface, borderColor: color.line } : { backgroundColor: bg, borderColor: bg }, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
      {icon.startsWith('e:') && has3D(icon.slice(2)) ? <Icon3D name={icon.slice(2) as never} size={24} /> : <Feather name={icon} size={20} color={tint} />}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon, sub }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; sub?: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!selected }} accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.chip, selected ? { backgroundColor: color.tint, borderColor: color.accent } : null, { opacity: pressed ? 0.8 : 1 }]}>
      {icon ? <Feather name={icon} size={16} color={selected ? color.accentDeep : color.textDim} /> : null}
      <Txt v="small" color={selected ? color.accentDeep : color.text} style={{ fontWeight: '700' }}>{label}</Txt>
      {sub ? <Txt v="small" color={selected ? color.accentDeep : color.textDim}>{sub}</Txt> : null}
    </Pressable>
  );
}

/** A profile photo is stored as the avatar value "photo:<id>"; this gives its web address. */
export function photoUrl(emoji?: string | null): string | null {
  return emoji && emoji.startsWith('photo:') ? `${API_URL}/photos/${emoji.slice(6)}` : null;
}

export function Avatar({ name, tint, size = 36, ring, dim, emoji }: { name: string; tint: string; size?: number; ring?: string; dim?: boolean; emoji?: string | null }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const photo = photoUrl(emoji);
  const face = photo ? (
    <Image source={{ uri: photo }} accessibilityIgnoresInvertColors
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: tint, backgroundColor: tint + '33' }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: emoji ? tint + '33' : tint, borderWidth: 1.5, borderColor: emoji ? tint + '55' : tint, alignItems: 'center', justifyContent: 'center' }}>
      {emoji
        ? has3D(emoji) ? <Icon3D name={emoji} size={size * 0.74} /> : <Text style={{ fontSize: size * 0.56, lineHeight: size * 0.72 }}>{emoji}</Text>
        : <Text style={{ color: inkOn(tint), fontFamily: font.display, fontSize: size * 0.4 }}>{initials}</Text>}
    </View>
  );
  // Turn / winner ring: a 3 px white gap, then 3 px of colour, drawn outside the avatar's size.
  if (!ring) return <View style={{ opacity: dim ? 0.4 : 1 }}>{face}</View>;
  return (
    <View style={{ opacity: dim ? 0.4 : 1, margin: -6, padding: 3, borderWidth: 3, borderColor: ring, borderRadius: size, backgroundColor: color.surface }}>
      {face}
    </View>
  );
}

export function Banner({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warn' | 'bad' | 'good'; icon?: IconName }) {
  const c = { info: color.streak, warn: color.warn, bad: color.bad, good: color.good }[tone];
  return (
    <View style={[styles.banner, { borderColor: c + '66', backgroundColor: c + '14' }]}>
      {icon?.startsWith('e:') && has3D(icon.slice(2)) ? <Icon3D name={icon.slice(2) as never} size={22} /> : <Feather name={icon ?? (tone === 'bad' ? 'alert-triangle' : 'info')} size={18} color={c} />}
      <View style={{ flex: 1 }}><Txt v="small" style={{ fontWeight: '600' }}>{text}</Txt></View>
    </View>
  );
}

export function Loading() {
  return <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={color.accent} size="large" /></View>;
}

// ───────────── QR

export function QR({ value, size = 180 }: { value: string; size?: number }) {
  const cells = useMemo(() => {
    const q = QRCode.create(value, { errorCorrectionLevel: 'M' });
    return { n: q.modules.size, data: q.modules.data as unknown as ArrayLike<number> };
  }, [value]);
  const quiet = 2;
  const total = cells.n + quiet * 2;
  const rects: ReactNode[] = [];
  for (let y = 0; y < cells.n; y++) for (let x = 0; x < cells.n; x++) {
    if (cells.data[y * cells.n + x]) rects.push(<Rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1.02} height={1.02} fill={color.text} />);
  }
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: radius.md, padding: 6 }} accessibilityLabel="QR code">
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Rect x={0} y={0} width={total} height={total} fill="#fff" />
        {rects}
      </Svg>
    </View>
  );
}

// ───────────── motion (slow and friendly; off when the phone asks for reduced motion)

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

const native = Platform.OS !== 'web';

/** Pops its child in whenever `trigger` changes. */
/**
 * The ladder of 12 (from the logo): one bar per rank, tallest first. Found ranks take their colour
 * (green 1–9, gold 10, red 11–12); the rest stay pale. Always left-to-right, like the ranks.
 */
export function Ladder({ found, height = 22, label, barWidth }: { found: number[]; height?: number; label?: string; barWidth?: number }) {
  const w = barWidth ?? Math.max(4, Math.round(height * 0.32));
  const has = new Set(found);
  return (
    <View accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: Math.max(2, Math.round(w * 0.43)), height, direction: 'ltr' }}>
      {Array.from({ length: 12 }, (_, i) => {
        const r = i + 1;
        const on = has.has(r);
        const bg = r === 10 ? (on ? color.gold : '#F6E6B3') : r >= 11 ? (on ? color.bad : '#F2D3CD') : on ? color.secondary : color.sunk;
        return <View key={r} style={{ width: w, height: ladderHeight(r, height), borderRadius: w / 2, backgroundColor: bg }} />;
      })}
    </View>
  );
}

export function Pop({ trigger, children, style }: { trigger: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return;
    v.setValue(0.85);
    Animated.spring(v, { toValue: 1, friction: 5, tension: 120, useNativeDriver: native }).start();
  }, [trigger, reduced, v]);
  return <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

/** Gentle breathing glow for "your turn". */
export function Pulse({ active, children, style }: { active: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduced) { v.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, reduced, v]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

/** Counts from the previous value to the new one. Display only — the value comes from the server. */
export function CountUp({ value, style, prefix = '' }: { value: number; style?: StyleProp<TextStyle>; prefix?: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduced || from.current === value) { setShown(value); from.current = value; return; }
    const start = from.current;
    const t0 = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / 600);
      setShown(Math.round(start + (value - start) * (1 - (1 - p) ** 3)));
      if (p >= 1) { clearInterval(id); from.current = value; }
    }, 30);
    return () => { clearInterval(id); from.current = value; };
  }, [value, reduced]);
  return <Text style={[{ fontFamily: font.display, color: color.text, fontVariant: ['tabular-nums'] }, style]}>{prefix}{shown}</Text>;
}

/** Falling confetti for the winner. */
export function Confetti({ count = 36 }: { count?: number }) {
  const reduced = useReducedMotion();
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 1400, size: 6 + Math.random() * 8,
    tint: [color.accent, color.wild, color.streak, color.gold][i % 4], rot: Math.random() * 360,
  })), [count]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => <ConfettiPiece key={i} {...p} />)}
    </View>
  );
}

function ConfettiPiece({ left, delay, size, tint, rot }: { left: number; delay: number; size: number; tint: string; rot: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 4200, delay, easing: Easing.linear, useNativeDriver: native }));
    a.start();
    return () => a.stop();
  }, [v, delay]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [-40, 820] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: [`${rot}deg`, `${rot + 540}deg`] });
  return <Animated.View style={{ position: 'absolute', top: 0, left: `${left}%`, width: size, height: size * 0.5, borderRadius: 2, backgroundColor: tint, transform: [{ translateY }, { rotate }] }} />;
}

// ───────────── decoration

/** SVG stops take the colour and its transparency separately (8-digit hex is not reliable on Android). */
const solid = (hex: string) => (/^#[0-9a-f]{8}$/i.test(hex) ? hex.slice(0, 7) : hex);
const alpha = (hex: string) => (/^#[0-9a-f]{8}$/i.test(hex) ? parseInt(hex.slice(7, 9), 16) / 255 : 1);

/** A soft diagonal gradient behind its children (drawn with SVG, no extra package). */
export function Gradient({ from, to, children, style, radius: r = radius.xl }: { from: string; to: string; children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  const id = useMemo(() => `g${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden' }, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={solid(from)} stopOpacity={alpha(from)} />
            <Stop offset="1" stopColor={solid(to)} stopOpacity={alpha(to)} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}

/** Round icon plate in a colour. */
export function IconPlate({ icon, tint, size = 44, solid, img }: { icon: IconName; tint: string; size?: number; solid?: boolean; img?: string }) {
  if (img && has3D(img)) {
    // Full-colour 3D icon on a soft plate in the item's colour.
    return (
      <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? color.surface : tint + '22' }}>
        <Icon3D name={img} size={size * 0.68} />
      </View>
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? tint : tint + '22' }}>
      <Feather name={icon} size={size * 0.48} color={solid ? inkOn(tint) : tint} />
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginBottom: space(3) }}>
      <Txt v="h2" style={{ fontSize: 19 }}>{title}</Txt>
      {action && onAction ? <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10}><Txt v="small" color={color.accent} style={{ fontWeight: '700' }}>{action}</Txt></Pressable> : null}
    </Row>
  );
}

/** Slides and fades content in once, a little after the item before it. */
export function FadeIn({ children, index = 0, style }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: 420, delay: Math.min(index, 8) * 70, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, index, reduced]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  maxWidth: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  // bottom dock: white sheet, rounded top, shadow above
  footer: { paddingHorizontal: space(5), paddingTop: space(3.5), backgroundColor: color.bgRaised, borderTopWidth: 1.5, borderColor: color.lineSoft, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, ...shadow.dock },
  card: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space(4), borderWidth: 1.5, borderColor: color.lineSoft, ...shadow.card },
  btn: { borderRadius: radius.btn, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(5) },
  iconBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), paddingHorizontal: space(3.5), height: 44, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.surface },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: 16, borderWidth: 1.5 },
});
