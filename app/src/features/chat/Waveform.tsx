import { View } from 'react-native';

/** Barres d'onde ; `progress` (0–1) colore la partie déjà écoutée. */
export function Waveform({
  bars,
  progress = 0,
  color,
  played,
  height = 28,
}: {
  bars: number[];
  progress?: number;
  color: string;
  played: string;
  height?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height, flex: 1 }}>
      {bars.map((v, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            maxWidth: 3,
            height: Math.max(3, v * height),
            borderRadius: 2,
            backgroundColor: i / bars.length < progress ? played : color,
          }}
        />
      ))}
    </View>
  );
}

/** Ramène une liste de niveaux à `n` barres entre 0 et 1. */
export function downsample(levels: number[], n = 36): number[] {
  if (levels.length === 0) return Array.from({ length: n }, () => 0.2);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor((i * levels.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / n));
    const slice = levels.slice(from, to);
    out.push(slice.reduce((a, b) => a + b, 0) / slice.length);
  }
  const max = Math.max(...out, 0.01);
  return out.map((v) => Math.max(0.12, v / max));
}
