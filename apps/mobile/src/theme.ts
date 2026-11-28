// Outrank visual identity: a dark party-game look with one electric accent and card colours.
// Change the brand here; every screen reads these tokens.

export const color = {
  // Owner's palette (2026-11-28)
  bg: '#F5FAF6',          // background
  bgRaised: '#FFFFFF',
  surface: '#FFFFFF',     // cards
  surface2: '#A8DDBB',    // accent: quiet fills, secondary buttons, empty slots
  line: '#DDEBE1',        // borders (derived)
  text: '#193B2A',
  textDim: '#718477',     // secondary text
  textFaint: '#9DAEA3',   // hints, placeholders (derived)

  accent: '#237A50',      // primary green: main actions, current turn
  secondary: '#36A66A',   // secondary green
  accentInk: '#FFFFFF',   // text on the primary green and other strong fills
  gold: '#E8C66A',        // muted gold: rank 10, winner
  streak: '#75AFC5',      // muted blue: Streak card
  wild: '#D4876F',        // muted coral (chosen to match): Wild card
  good: '#36A66A',        // correct (secondary green)
  bad: '#C8614F',         // muted red (chosen to match): wrong, ranks 11–12
  warn: '#D9A441',
} as const;

/** Light colours (gold, blue) used as text on white are darkened so they stay readable. White stays white. */
export function readableText(hex: string): string {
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

/** Readable text colour (dark or white) on a given fill. */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return color.accentInk;
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.68 ? color.text : '#FFFFFF';
}

/** Colour of an answer slot by its rank: 1–9 climb, 10 is gold, 11–12 are danger. */
export function rankColor(rank: number): string {
  if (rank === 10) return color.gold;
  if (rank >= 11) return color.bad;
  return color.accent;
}

export const avatarColors = ['#237A50', '#75AFC5', '#E8C66A', '#D4876F', '#8E7CC3', '#5E9E8F', '#C8614F', '#6F8FB8', '#B5A04A', '#A0789A'];

export function avatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return avatarColors[h % avatarColors.length];
}

/** Each category's colour and icon (Feather names). Unknown categories fall back to the accent. */
export const categoryStyle: Record<string, { tint: string; icon: string }> = {
  geography: { tint: '#75AFC5', icon: 'earth' },
  history: { tint: '#C9A24D', icon: 'pillar' },
  sports: { tint: '#36A66A', icon: 'soccer' },
  science: { tint: '#8E7CC3', icon: 'flask' },
  technology: { tint: '#6F8FB8', icon: 'laptop' },
  entertainment: { tint: '#D4876F', icon: 'movie-open' },
  food: { tint: '#C97B4A', icon: 'food-apple' },
  business: { tint: '#B5A04A', icon: 'briefcase' },
  nature: { tint: '#5E9E8F', icon: 'leaf' },
  general: { tint: '#7A9A5C', icon: 'lightbulb-on' },
  society: { tint: '#B0607A', icon: 'account-group' },
  health: { tint: '#C25B5B', icon: 'heart-pulse' },
  religion: { tint: '#3E7C6E', icon: 'mosque' },
  travel: { tint: '#4E7FA8', icon: 'airplane' },
};
export const catStyle = (id: string) => categoryStyle[id] ?? { tint: color.accent, icon: 'star' };

export const shadow = {
  soft: { shadowColor: '#193B2A', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  glow: (c: string) => ({ shadowColor: c, shadowOpacity: 0.3, shadowRadius: 22, shadowOffset: { width: 0, height: 6 }, elevation: 8 }),
} as const;

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;
export const space = (n: number) => n * 4;

export const font = {
  display: 'Manrope_800ExtraBold',
  displaySemi: 'Manrope_700Bold',
  body: 'Manrope_600SemiBold',
  bodyMedium: 'Manrope_500Medium',
  bodyBold: 'Manrope_700Bold',
  ar: 'IBMPlexSansArabic_500Medium',
  arBold: 'IBMPlexSansArabic_700Bold',
} as const;
