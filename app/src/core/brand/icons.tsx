import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

// Icônes Ochatly dessinées au trait (24 × 24, trait 1,8) : même famille que les maquettes.
export type GlyphName =
  | 'chats'
  | 'stories'
  | 'lens'
  | 'clubs'
  | 'pulse'
  | 'plus'
  | 'search'
  | 'back'
  | 'phone'
  | 'video'
  | 'mic'
  | 'emoji'
  | 'clip'
  | 'send'
  | 'heart'
  | 'comment'
  | 'share'
  | 'bookmark'
  | 'more'
  | 'close'
  | 'play'
  | 'pause'
  | 'expand'
  | 'image'
  | 'timer'
  | 'ratio'
  | 'beauty'
  | 'flip'
  | 'flash'
  | 'settings'
  | 'pin'
  | 'lock'
  | 'group'
  | 'camera'
  | 'check'
  | 'checks'
  | 'music'
  | 'chevron'
  | 'gamepad'
  | 'reply'
  | 'hourglass'
  | 'trash'
  | 'eye'
  | 'download'
  | 'flag'
  | 'text'
  | 'draw'
  | 'sticker'
  | 'scissors'
  | 'sparkles';

const D: Record<GlyphName, (c: string, w: number) => React.ReactNode> = {
  chats: (c, w) => (
    <Path d="M6 4.5h12a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-7.3L6.4 21v-3.5H6A2.5 2.5 0 0 1 3.5 15V7A2.5 2.5 0 0 1 6 4.5z" stroke={c} strokeWidth={w} strokeLinejoin="round" fill="none" />
  ),
  stories: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w}>
      <Circle cx={12} cy={12} r={9} strokeDasharray="3.1 2.3" strokeLinecap="round" />
      <Circle cx={12} cy={12} r={5} />
    </G>
  ),
  lens: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round">
      <Path d="M4.5 7.5h2.6l1.7-2.5h6.4l1.7 2.5h2.6a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5z" />
      <Circle cx={12} cy={13} r={3.6} />
    </G>
  ),
  clubs: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Circle cx={9} cy={8} r={3.3} />
      <Path d="M2.8 19.5c0-3.4 2.8-5.8 6.2-5.8s6.2 2.4 6.2 5.8" />
      <Circle cx={16.8} cy={8.8} r={2.7} />
      <Path d="M16.4 13.6c2.9 0 5 2 5 4.9" />
    </G>
  ),
  pulse: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Rect x={4} y={3.5} width={16} height={17} rx={3.5} />
      <Path d="M8 9h8M8 12.5h8M8 16h5" />
    </G>
  ),
  plus: (c, w) => <Path d="M12 5v14M5 12h14" stroke={c} strokeWidth={w} strokeLinecap="round" />,
  search: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Circle cx={10.5} cy={10.5} r={6.5} />
      <Path d="M15.5 15.5 20 20" />
    </G>
  ),
  back: (c, w) => <Path d="M19 12H5m6-6-6 6 6 6" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  chevron: (c, w) => <Path d="m9 5 7 7-7 7" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  phone: (c, w) => (
    <Path d="M5 4h3.2l1.6 4.2-2 1.3a10.5 10.5 0 0 0 6.7 6.7l1.3-2 4.2 1.6V19a1.6 1.6 0 0 1-1.7 1.6C10.3 20.1 3.9 13.7 3.4 5.7A1.6 1.6 0 0 1 5 4z" stroke={c} strokeWidth={w} strokeLinejoin="round" fill="none" />
  ),
  video: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round">
      <Rect x={3} y={6.5} width={12.5} height={11} rx={2.5} />
      <Path d="m15.5 10.5 5.5-3v9l-5.5-3z" />
    </G>
  ),
  mic: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Rect x={9} y={3} width={6} height={11} rx={3} />
      <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </G>
  ),
  emoji: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M8.5 14.2a4.3 4.3 0 0 0 7 0" />
      <Circle cx={9.2} cy={10} r={0.6} fill={c} />
      <Circle cx={14.8} cy={10} r={0.6} fill={c} />
    </G>
  ),
  clip: (c, w) => (
    <Path d="m20 11.5-7.6 7.6a5 5 0 0 1-7.1-7.1l8.1-8.1a3.3 3.3 0 0 1 4.7 4.7l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.3-7.3" stroke={c} strokeWidth={w} strokeLinecap="round" fill="none" />
  ),
  send: (c, w) => <Path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z" stroke={c} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" fill="none" />,
  heart: (c, w) => (
    <Path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" stroke={c} strokeWidth={w} strokeLinejoin="round" fill="none" />
  ),
  comment: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round">
      <Path d="M12 3.8c4.8 0 8.5 3.3 8.5 7.6S16.8 19 12 19c-1 0-2-.1-2.8-.4L4.5 20.5l1.3-3.8a7.2 7.2 0 0 1-2.3-5.3C3.5 7.1 7.2 3.8 12 3.8z" />
      <Circle cx={8.5} cy={11.4} r={0.5} fill={c} />
      <Circle cx={12} cy={11.4} r={0.5} fill={c} />
      <Circle cx={15.5} cy={11.4} r={0.5} fill={c} />
    </G>
  ),
  share: (c, w) => <Path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z" stroke={c} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" fill="none" />,
  bookmark: (c, w) => <Path d="M6.5 3.5h11v17L12 16.5l-5.5 4z" stroke={c} strokeWidth={w} strokeLinejoin="round" fill="none" />,
  more: (c) => (
    <G fill={c}>
      <Circle cx={12} cy={5.5} r={1.7} />
      <Circle cx={12} cy={12} r={1.7} />
      <Circle cx={12} cy={18.5} r={1.7} />
    </G>
  ),
  close: (c, w) => <Path d="M6 6l12 12M18 6 6 18" stroke={c} strokeWidth={w} strokeLinecap="round" />,
  play: (c) => <Path d="M8 5.5v13l10.5-6.5z" fill={c} />,
  pause: (c) => (
    <G fill={c}>
      <Rect x={6.5} y={5} width={3.6} height={14} rx={1} />
      <Rect x={13.9} y={5} width={3.6} height={14} rx={1} />
    </G>
  ),
  expand: (c, w) => <Path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  image: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round">
      <Rect x={3.5} y={4.5} width={17} height={15} rx={2.5} />
      <Circle cx={9} cy={9.5} r={1.6} />
      <Path d="m4 17 5-5 4 4 2.5-2.5L20 18" />
    </G>
  ),
  timer: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Circle cx={12} cy={13} r={7.5} />
      <Path d="M12 9v4l2.5 1.8M9.5 2.8h5" />
    </G>
  ),
  ratio: (c, w) => <Rect x={5} y={4} width={14} height={16} rx={2.5} stroke={c} strokeWidth={w} fill="none" />,
  beauty: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Circle cx={11} cy={10} r={3.6} />
      <Path d="M4.5 20c.8-3.4 3.4-5.4 6.5-5.4s5.7 2 6.5 5.4" />
      <Path d="M18.5 3v3M17 4.5h3M5 5v2M4 6h2" />
    </G>
  ),
  flip: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M19.5 8.5A8 8 0 0 0 5 7.2M4.5 15.5A8 8 0 0 0 19 16.8" />
      <Path d="M5 3.5v4h4M19 20.5v-4h-4" />
    </G>
  ),
  flash: (c, w) => <Path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z" stroke={c} strokeWidth={w} strokeLinejoin="round" fill="none" />,
  settings: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w}>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M12 2.8l1.6 2.3 2.8-.4.7 2.7 2.6 1.1-.9 2.6 1.6 2.3-2.3 1.6.1 2.8-2.8.4-1.3 2.5-2.1-1.8-2.1 1.8-1.3-2.5-2.8-.4.1-2.8-2.3-1.6 1.6-2.3-.9-2.6L6.2 7.4l.7-2.7 2.8.4z" strokeLinejoin="round" />
    </G>
  ),
  pin: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w}>
      <Path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" strokeLinejoin="round" />
      <Circle cx={12} cy={10} r={2.3} />
    </G>
  ),
  lock: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w}>
      <Rect x={5} y={10.5} width={14} height={10} rx={2.5} />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </G>
  ),
  group: (c, w) => D.clubs(c, w),
  camera: (c, w) => D.lens(c, w),
  check: (c, w) => <Path d="m5 12.5 4.5 4.5L19 7.5" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  checks: (c, w) => <Path d="m2.5 12.5 4.5 4.5 9-9.5M10.5 16.5l.5.5 9.5-9.5" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  music: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w}>
      <Path d="M9 18V5.5l11-2v12" strokeLinejoin="round" />
      <Circle cx={6.5} cy={18} r={2.5} />
      <Circle cx={17.5} cy={15.5} r={2.5} />
    </G>
  ),
  gamepad: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Path d="M7 7h10a4.5 4.5 0 0 1 4.4 5.4l-.8 4a2.4 2.4 0 0 1-4.2 1L14.7 15H9.3l-1.7 2.4a2.4 2.4 0 0 1-4.2-1l-.8-4A4.5 4.5 0 0 1 7 7z" strokeLinejoin="round" />
      <Path d="M8 10v3M6.5 11.5h3" />
      <Circle cx={15.5} cy={10.5} r={0.7} fill={c} />
      <Circle cx={17} cy={12.5} r={0.7} fill={c} />
    </G>
  ),
  reply: (c, w) => <Path d="M9.5 6 4 11.5 9.5 17M4.5 11.5H14a6 6 0 0 1 6 6V19" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  hourglass: (c, w) => <Path d="M6.5 3h11M6.5 21h11M7.5 3c0 5 9 6 9 9s-9 4-9 9M16.5 3c0 5-9 6-9 9s9 4 9 9" stroke={c} strokeWidth={w} strokeLinecap="round" fill="none" />,
  trash: (c, w) => <Path d="M4.5 7h15M10 3.5h4M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  eye: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w}>
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={3} />
    </G>
  ),
  download: (c, w) => <Path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  flag: (c, w) => <Path d="M5.5 21V4.5m0 0h11l-2 4 2 4h-11" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  text: (c, w) => <Path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6" stroke={c} strokeWidth={w} strokeLinecap="round" fill="none" />,
  draw: (c, w) => <Path d="m4 20 1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L8 19l-4 1zM14 7l3 3" stroke={c} strokeWidth={w} strokeLinejoin="round" fill="none" />,
  sticker: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round">
      <Path d="M20.5 12.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v12A2.5 2.5 0 0 0 6 20.5h6.5z" />
      <Path d="M20.5 12.5h-5.5a2.5 2.5 0 0 0-2.5 2.5v5.5" />
    </G>
  ),
  scissors: (c, w) => (
    <G fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
      <Circle cx={6} cy={7} r={2.8} />
      <Circle cx={6} cy={17} r={2.8} />
      <Path d="M8.3 8.6 20 17M8.3 15.4 20 7" />
    </G>
  ),
  sparkles: (c) => (
    <G fill={c}>
      <Path d="M10 3.5 11.6 9l5.4 1.6-5.4 1.6L10 17.6l-1.6-5.4L3 10.6 8.4 9z" />
      <Path d="M18 13.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </G>
  ),
};

export function Glyph({ name, size = 24, color, weight = 1.8 }: { name: GlyphName; size?: number; color: string; weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {D[name](color, weight)}
    </Svg>
  );
}

// ——— Flammes ———

export type FlameTier = 'orange' | 'gold' | 'blue' | 'violet' | 'legendary';

/** Apparence selon la durée : orange, dorée (30 j), bleue (100 j), violette (200 j), légendaire (365 j). */
export const flameTier = (days: number): FlameTier =>
  days >= 365 ? 'legendary' : days >= 200 ? 'violet' : days >= 100 ? 'blue' : days >= 30 ? 'gold' : 'orange';

export const FLAME_COLORS: Record<FlameTier, [string, string, string]> = {
  orange: ['#FFD25A', '#FF8A2A', '#FF4D1F'],
  gold: ['#FFF2A8', '#F5C451', '#E0901A'],
  blue: ['#BFF4FF', '#4CC3FF', '#2F6BFF'],
  violet: ['#F0D4FF', '#AD75FF', '#7A2CF0'],
  legendary: ['#FFF3B0', '#FF5CC8', '#7A2CF0'],
};

/** Flamme dessinée (dégradé selon le palier), cœur clair. */
export function FlameGlyph({ size = 18, tier = 'orange', dim = false }: { size?: number; tier?: FlameTier; dim?: boolean }) {
  const [a, b, c] = FLAME_COLORS[tier];
  const id = `flame-${tier}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" opacity={dim ? 0.45 : 1}>
      <Defs>
        <LinearGradient id={id} x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0" stopColor={a} />
          <Stop offset="0.45" stopColor={b} />
          <Stop offset="1" stopColor={c} />
        </LinearGradient>
      </Defs>
      <Path
        d="M12.4 1.8c.6 3.3 3.2 4.9 4.9 7.3 1.4 1.9 2.2 3.8 2.2 6a7.5 7.5 0 0 1-15 0c0-2.8 1.3-4.8 3-6.4.2 1.9 1 3.2 2.3 3.8-.3-3.9.7-7.6 2.6-10.7z"
        fill={`url(#${id})`}
      />
      <Path d="M12 21a3.6 3.6 0 0 1-3.6-3.6c0-2 1.3-3.2 2.4-4.4.1 1.2.7 1.9 1.4 2.1.1-1.5.6-2.6 1.4-3.6.6 1.7 2 2.9 2 5.1A3.6 3.6 0 0 1 12 21z" fill={a} opacity={0.9} />
    </Svg>
  );
}
