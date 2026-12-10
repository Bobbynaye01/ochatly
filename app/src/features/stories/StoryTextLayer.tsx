import { StyleSheet, View } from 'react-native';
import { Text } from '@/core/components/Text';
import { fonts } from '@/core/theme';
import type { StoryText } from '@/data/models';

/** Texte posé sur une story, placé en coordonnées relatives (0–1). */
export function StoryTextLayer({ text }: { text: StoryText }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: `${text.y * 100}%`, alignItems: 'center' }]}>
      <TextBadge text={text} />
    </View>
  );
}

export function TextBadge({ text }: { text: Pick<StoryText, 'value' | 'color' | 'background'> }) {
  const dark = text.color === '#15102B';
  return (
    <View
      style={{
        maxWidth: '86%',
        transform: [{ translateY: -20 }],
        backgroundColor: text.background ? (dark ? '#FFFFFFE6' : '#0D0A17B3') : 'transparent',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 8,
      }}>
      <Text
        style={{
          color: text.color,
          fontFamily: fonts.extrabold,
          fontSize: 24,
          lineHeight: 30,
          textAlign: 'center',
          textShadowColor: text.background ? 'transparent' : '#000000AA',
          textShadowRadius: 6,
        }}>
        {text.value}
      </Text>
    </View>
  );
}
