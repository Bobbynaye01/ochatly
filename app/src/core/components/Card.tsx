import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { radius, useTheme } from '../theme';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useTheme();
  return (
    <View
      style={[
        { backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.divider, padding: 16 },
        style,
      ]}>
      {children}
    </View>
  );
}
