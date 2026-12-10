import { View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from '@/core/components/Text';
import { fonts, useTheme } from '@/core/theme';

/** Étincelle posée sur le « O » d'Ochatly (comme dans les maquettes). */
export function Spark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z" fill={color} />
    </Svg>
  );
}

/** Logotype « Ochatly. » : texte blanc, point final violet. */
export function Wordmark({ size = 34, color, style }: { size?: number; color?: string; style?: TextStyle }) {
  const c = useTheme();
  const ink = color ?? c.text;
  return (
    <View accessibilityRole="header" accessibilityLabel="Ochatly" style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      <Text
        style={[
          { fontFamily: fonts.extrabold, fontSize: size, lineHeight: size * 1.15, letterSpacing: -size * 0.035, color: ink },
          style,
        ]}>
        Ochatly
      </Text>
      <View
        style={{
          width: size * 0.2,
          height: size * 0.2,
          borderRadius: size,
          backgroundColor: c.primary,
          marginLeft: size * 0.04,
          marginBottom: size * 0.2,
        }}
      />
      <View style={{ position: 'absolute', left: size * 0.04, top: size * 0.08 }}>
        <Spark size={size * 0.2} color={ink} />
      </View>
    </View>
  );
}
