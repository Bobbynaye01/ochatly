import { router } from 'expo-router';
import { I18nManager, Pressable } from 'react-native';
import { t } from '../i18n';
import { radius, useTheme } from '../theme';
import { Icon } from './Icon';

/** Bouton retour : carré 44×44, rayon 14, fond surface. */
export function BackButton({ onPress }: { onPress?: () => void }) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('back')}
      onPress={onPress ?? (() => router.back())}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.back,
        backgroundColor: c.surface,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}>
      <Icon name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} size={22} color={c.text} />
    </Pressable>
  );
}
