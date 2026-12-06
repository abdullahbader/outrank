import { useId, type ReactNode } from 'react';
import { Image, ImageBackground, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Icon } from './icons';
import { has3D, Icon3D, type Icon3DName } from './icons3d';
import { catStyle } from './theme';

/** One real photo per category (Unsplash licence — credits in assets/photos/CREDITS.md). */
const PHOTOS: Record<string, number> = {
  geography: require('../assets/photos/geography.jpg'),
  history: require('../assets/photos/history.jpg'),
  sports: require('../assets/photos/sports.jpg'),
  science: require('../assets/photos/science.jpg'),
  technology: require('../assets/photos/technology.jpg'),
  entertainment: require('../assets/photos/entertainment.jpg'),
  food: require('../assets/photos/food.jpg'),
  business: require('../assets/photos/business.jpg'),
  nature: require('../assets/photos/nature.jpg'),
  general: require('../assets/photos/general.jpg'),
  society: require('../assets/photos/society.jpg'),
  religion: require('../assets/photos/religion.jpg'),
};

export const hasPhoto = (category: string) => category in PHOTOS;

/**
 * A category's photo as a background, with a dark wash so white text on top stays readable.
 * `shade` 0–1 sets how dark the wash is; `faded` shows the photo softly behind light content instead.
 */
export function CategoryPhoto({ category, children, style, radius = 0, shade = 0.55, faded }: {
  category: string; children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; shade?: number; faded?: boolean;
}) {
  const src = PHOTOS[category];
  // No photo yet (newer categories): the category's own colour, so white text on top stays readable.
  if (!src) return <View style={[{ overflow: 'hidden', borderRadius: radius, backgroundColor: faded ? catStyle(category).tint + '22' : catStyle(category).tint }, style]}>{children}</View>;
  return (
    <ImageBackground source={src} resizeMode="cover" style={[{ overflow: 'hidden', borderRadius: radius }, style]} imageStyle={{ borderRadius: radius, opacity: faded ? 0.28 : 1 }}>
      {!faded ? <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(25, 45, 35, ${shade})` }]} /> : null}
      {children}
    </ImageBackground>
  );
}

/**
 * Design 2.0 category card: the photo, a fade to dark green at the bottom (the only gradient in the
 * design), a white emoji badge at the top, then the name and question count in white.
 */
export function CategoryCard({ category, name, count, width, height, selected, compact }: {
  category: string; name: string; count: string; width?: number | `${number}%`; height: number; selected?: boolean; compact?: boolean;
}) {
  const st = catStyle(category);
  const src = PHOTOS[category];
  const r = compact ? 18 : 22;
  const id = `cf${category}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View style={[{ width, height, borderRadius: r, overflow: 'hidden', backgroundColor: st.tint }, selected ? { borderWidth: 3, borderColor: '#1E7A4C' } : null]}>
      {src ? <Image source={src} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} /> : null}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 1 1">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.2" stopColor="#081C12" stopOpacity={0} />
            <Stop offset="0.6" stopColor="#081C12" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#081C12" stopOpacity={0.9} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill={`url(#${id})`} />
      </Svg>
      <View style={{ flex: 1, padding: compact ? 10 : 12, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ width: compact ? 34 : 44, height: compact ? 34 : 44, borderRadius: compact ? 11 : 14, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center' }}>
            {has3D(category) ? <Icon3D name={category as Icon3DName} size={compact ? 24 : 30} /> : <Icon name={st.icon} size={compact ? 18 : 22} color={st.tint} />}
          </View>
          {selected !== undefined ? (
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: selected ? '#1E7A4C' : 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' }}>
              {selected ? <Icon name="check" size={14} color="#FFFFFF" /> : null}
            </View>
          ) : null}
        </View>
        <View style={compact ? { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 4 } : null}>
          <Text numberOfLines={2} style={{ color: '#FFFFFF', fontFamily: 'Rubik_800ExtraBold', fontSize: compact ? 13.5 : 18, lineHeight: compact ? 17 : 22, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2, flexShrink: 1 }}>{name}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: compact ? 'Rubik_700Bold' : 'Manrope_600SemiBold', fontSize: 12, marginTop: compact ? 0 : 2 }}>{count}</Text>
        </View>
      </View>
    </View>
  );
}
