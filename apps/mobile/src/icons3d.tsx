import { Image, type ImageStyle, type StyleProp } from 'react-native';

/**
 * Full-colour 3D icons (Microsoft Fluent Emoji, MIT — see assets/icons3d/LICENSE.md).
 * assets/emoji/ holds the set picked for design 2.0 ("Scoreboard Green"); assets/icons3d/ the
 * earlier ones still used where the new set has no match.
 */
const IMAGES = {
  // design 2.0 set
  avatar_cool: require('../assets/emoji/avatar_cool.png'),
  avatar_fox: require('../assets/emoji/avatar_fox.png'),
  avatar_lion: require('../assets/emoji/avatar_lion.png'),
  avatar_owl: require('../assets/emoji/avatar_owl.png'),
  avatar_tiger: require('../assets/emoji/avatar_tiger.png'),
  calendar: require('../assets/emoji/calendar.png'),
  check: require('../assets/emoji/check.png'),
  confetti: require('../assets/emoji/confetti.png'),
  cross: require('../assets/emoji/cross.png'),
  crown: require('../assets/emoji/crown.png'),
  dice: require('../assets/emoji/dice.png'),
  drum: require('../assets/emoji/drum.png'),
  entertainment: require('../assets/emoji/entertainment.png'),
  fire: require('../assets/emoji/fire.png'),
  food: require('../assets/emoji/food.png'),
  general: require('../assets/emoji/general.png'),
  geography: require('../assets/emoji/geography.png'),
  glowstar: require('../assets/emoji/glowstar.png'),
  handshake: require('../assets/emoji/handshake.png'),
  history: require('../assets/emoji/history.png'),
  joker: require('../assets/emoji/joker.png'),
  long: require('../assets/emoji/long.png'),
  medal1: require('../assets/emoji/medal1.png'),
  medal2: require('../assets/emoji/medal2.png'),
  medal3: require('../assets/emoji/medal3.png'),
  mic: require('../assets/emoji/mic.png'),
  normal: require('../assets/emoji/normal.png'),
  popper: require('../assets/emoji/popper.png'),
  quick: require('../assets/emoji/quick.png'),
  science: require('../assets/emoji/science.png'),
  sparkles: require('../assets/emoji/sparkles.png'),
  sports: require('../assets/emoji/sports.png'),
  target: require('../assets/emoji/target.png'),
  ticket: require('../assets/emoji/ticket.png'),
  trap: require('../assets/emoji/trap.png'),
  trophy: require('../assets/emoji/trophy.png'),
  tv: require('../assets/emoji/tv.png'),
  wave: require('../assets/emoji/wave.png'),
  zip: require('../assets/emoji/zip.png'),
  // the cards: Wild = joker, Streak = fire (design 2.0)
  wild: require('../assets/emoji/joker.png'),
  streak: require('../assets/emoji/fire.png'),
  // earlier set (no match in the new one)
  technology: require('../assets/icons3d/technology.png'),
  business: require('../assets/icons3d/business.png'),
  nature: require('../assets/icons3d/nature.png'),
  stopwatch: require('../assets/icons3d/stopwatch.png'),
  microphone: require('../assets/icons3d/microphone.png'),
  party: require('../assets/icons3d/party.png'),
  boy: require('../assets/icons3d/boy.png'),
  runner: require('../assets/icons3d/runner.png'),
  nerd: require('../assets/icons3d/nerd.png'),
  gamepad: require('../assets/icons3d/gamepad.png'),
} as const;

export type Icon3DName = keyof typeof IMAGES;
export const has3D = (name: string): name is Icon3DName => name in IMAGES;

export function Icon3D({ name, size = 40, style }: { name: Icon3DName; size?: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={IMAGES[name]} style={[{ width: size, height: size }, style]} resizeMode="contain" accessibilityIgnoresInvertColors />;
}

/** Design 2.0 name for the same thing: <Emoji name="joker" size={28} />. */
export const Emoji = Icon3D;
export type EmojiName = Icon3DName;
