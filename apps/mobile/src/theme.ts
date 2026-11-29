// Outrank visual identity 2.0, "Scoreboard Green" (design handoff 2026-11-29).
// Bright paper, one confident green, tactile "lip" buttons, and the ladder of 12 from the logo.
// Light mode only. Every screen reads these tokens. Older names that screens still use are kept.

export const color = {
  // Surfaces
  bg: '#F3F7F2',          // paper background
  bgRaised: '#FFFFFF',
  surface: '#FFFFFF',     // cards
  surface2: '#C9EAD5',    // mint: secondary buttons, quiet fills
  tint: '#E3F4E9',        // mint wash: hero, selected cards, found answers
  sunk: '#E8F1EA',        // empty tracks (timer ring, progress, unfound ladder bars)
  line: '#D7E5DA',        // borders
  lineSoft: '#E6EFE8',    // card borders
  text: '#11301F',        // ink
  textDim: '#587062',     // secondary text (4.9:1 on bg)
  textFaint: '#97AA9D',   // icons/decoration only, never body text

  // Brand
  accent: '#1E7A4C',      // pitch green: main actions, current turn, ranks 1–9
  accentDeep: '#135A36',  // lip under green buttons, green text on mint
  secondary: '#2FA266',   // field green: BOOM +20 background, found bars
  accentInk: '#FFFFFF',

  // Game colours (fixed meaning)
  gold: '#F0BE2E', goldDeep: '#C99A12', goldInk: '#5A4200', goldSoft: '#FDF1CC',   // rank 10, winner, daily
  bad: '#C43F30', badDeep: '#952D21', badInk: '#9A2E22', badSoft: '#FBE5E0',       // wrong, ranks 11–12, strikes
  wild: '#C4532D', wildDeep: '#933B1E', wildSoft: '#FBE7DD',                       // Wild card
  streak: '#24789F', streakDeep: '#195775', streakSoft: '#DFEFF6',                 // Streak card
  zip: '#3D4F45', zipDeep: '#26332C', zipSoft: '#E4EBE6',                          // Zip It card
  good: '#1E7A4C',
  warn: '#C99A12',
} as const;

/** Lip colour drawn under a solid button/tile (borderBottom or a 4 px offset shadow). */
export const lip: Record<string, string> = {
  [color.accent]: color.accentDeep, [color.bad]: color.badDeep, [color.gold]: color.goldDeep,
  [color.wild]: color.wildDeep, [color.streak]: color.streakDeep, [color.zip]: color.zipDeep,
  [color.secondary]: color.accent, [color.surface2]: '#9FD3B3', [color.surface]: color.line,
};
export const lipOf = (fill: string) => lip[fill] ?? color.line;

/** Light colours (gold, blue) used as text on white are darkened so they stay readable. White stays white. */
export function readableText(hex: string): string {
  if (hex.toUpperCase() === color.gold) return color.goldInk;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.58 || lum > 0.95) return hex;
  const k = 0.62;
  const h = (x: number) => Math.round(x * k).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Readable text colour (dark or white) on a given fill. Gold always takes goldInk. */
export function inkOn(hex: string): string {
  if (hex.toUpperCase() === color.gold) return color.goldInk;
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return color.accentInk;
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.68 ? color.text : '#FFFFFF';
}

/** Answer slot palette by rank: 1–9 climb (green), 10 is gold, 11–12 are traps. */
export function rankPalette(rank: number) {
  if (rank === 10) return { base: color.gold, deep: color.goldDeep, ink: color.goldInk, soft: color.goldSoft, wash: '#FFFBEE', line: '#F3DC94', points: color.goldInk };
  if (rank >= 11) return { base: color.bad, deep: color.badDeep, ink: '#FFFFFF', soft: color.badSoft, wash: '#FFF8F6', line: '#F2C9C1', points: color.badInk };
  return { base: color.accent, deep: color.accentDeep, ink: '#FFFFFF', soft: color.tint, wash: color.surface, line: color.surface2, points: color.accent };
}
/** The rank's main colour (kept for screens that only need one colour). */
export const rankColor = (rank: number): string => rankPalette(rank).base;

/** Ladder bar height for the 12-bar progress motif (rank 1 tallest). */
export const ladderHeight = (rank: number, max: number) => Math.round(max * (1 - (rank - 1) * 0.055));

export const avatarColors = ['#1E7A4C', '#24789F', '#E2A81E', '#C4532D', '#2E8C80', '#5B7DB1', '#8A9A3B', '#B36A3C'];

export function avatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return avatarColors[h % avatarColors.length];
}

/** Category colour + icon. tint = icon tile, soft = card wash. No purple/pink. */
export const categoryStyle: Record<string, { tint: string; soft: string; icon: string }> = {
  geography: { tint: '#24789F', soft: '#DFEFF6', icon: 'earth' },
  history: { tint: '#9A6B12', soft: '#FBF0D9', icon: 'pillar' },
  sports: { tint: '#1E7A4C', soft: '#E3F4E9', icon: 'soccer' },
  science: { tint: '#2E8C80', soft: '#DDF1EE', icon: 'flask' },
  technology: { tint: '#5B7DB1', soft: '#E4EBF6', icon: 'laptop' },
  entertainment: { tint: '#C4532D', soft: '#FBE7DD', icon: 'movie-open' },
  food: { tint: '#A4612D', soft: '#F8E8DA', icon: 'food-apple' },
  business: { tint: '#8A7A1E', soft: '#F4F0D6', icon: 'briefcase' },
  nature: { tint: '#4E8A3A', soft: '#E5F1DF', icon: 'leaf' },
  general: { tint: '#6B7F2E', soft: '#EEF2DE', icon: 'lightbulb-on' },
  society: { tint: '#3D6E8C', soft: '#E0ECF2', icon: 'account-group' },
  health: { tint: '#B5473A', soft: '#F8E3DF', icon: 'heart-pulse' },
  religion: { tint: '#2F6E5E', soft: '#DDEEE8', icon: 'mosque' },
  travel: { tint: '#2F6FA0', soft: '#DEEAF4', icon: 'airplane' },
};
export const catStyle = (id: string) => categoryStyle[id] ?? { tint: color.accent, soft: color.tint, icon: 'star' };

export const shadow = {
  card: { shadowColor: '#11301F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  dock: { shadowColor: '#11301F', shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 0, height: -8 }, elevation: 12 },
  /** Tactile lip: solid offset shadow, no blur. Pressed = offset 1 + translateY 3. */
  lip: (c: string, pressed = false) => ({ shadowColor: c, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: pressed ? 1 : 4 }, elevation: 0 }),
  /** Selection/turn ring: 3 px surface gap + 3 px colour. */
  ring: (c: string) => ({ borderWidth: 3, borderColor: c }),
  // older names
  soft: { shadowColor: '#11301F', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  glow: (c: string) => ({ shadowColor: c, shadowOpacity: 0.3, shadowRadius: 22, shadowOffset: { width: 0, height: 6 }, elevation: 8 }),
} as const;

export const radius = { sm: 10, md: 14, btn: 16, lg: 22, xl: 28, sheet: 26, pill: 999 } as const;
export const space = (n: number) => n * 4;
export const size = { touch: 44, btn: 52, btnLg: 56, btnSm: 44, slot: 50, slotTv: 64, avatar: 44, seat: 48, power: 50 } as const;

export const font = {
  // Display & numbers: Rubik (Latin and digits). Arabic text uses IBM Plex Sans Arabic (Txt picks it).
  display: 'Rubik_800ExtraBold',
  displayBlack: 'Rubik_900Black',
  displaySemi: 'Rubik_700Bold',
  number: 'Rubik_800ExtraBold',          // always tabular-nums + LTR isolate
  // UI text
  body: 'Manrope_600SemiBold',
  bodyMedium: 'Manrope_500Medium',
  bodyBold: 'Manrope_700Bold',
  ar: 'IBMPlexSansArabic_500Medium',
  arSemi: 'IBMPlexSansArabic_600SemiBold',
  arBold: 'IBMPlexSansArabic_700Bold',
} as const;

/** Type scale (Latin / Arabic line-heights). Labels are uppercase in Latin only. */
export const type = {
  hero: { size: 40, lh: 44, lhAr: 56, font: 'display' },
  title: { size: 28, lh: 34, lhAr: 42, font: 'display' },
  h2: { size: 20, lh: 26, lhAr: 32, font: 'displaySemi' },
  body: { size: 16, lh: 24, lhAr: 26, font: 'body' },
  small: { size: 13, lh: 19, lhAr: 21, font: 'bodyMedium' },
  label: { size: 12, lh: 16, lhAr: 18, font: 'bodyBold', tracking: 0.96 },
  tvTitle: { size: 50, lh: 56, lhAr: 68, font: 'display' },
  tvBody: { size: 22, lh: 28, lhAr: 34, font: 'bodyBold' },
} as const;

export const motion = {
  fast: 120, base: 220, slow: 400,
  pop: 600,            // spring pops (points, avatars)
  suspense: 5000,      // #10–12 build-up (5 drum beats)
  boom: 2000,          // BOOM result
  wild: 3000,          // Wild power-up card
  revealStep: 900,     // one row per step, #12 → #1
} as const;
