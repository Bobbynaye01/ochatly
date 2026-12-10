import { View } from 'react-native';
import { t } from '../i18n';
import { useTheme } from '../theme';

/** 4 segments de 4 px, bleus pour les étapes faites (étape courante comprise). */
export function StepIndicator({ step, total = 4 }: { step: number; total?: number }) {
  const c = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={t('stepOf', { n: step, total })}
      style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? c.primary : c.border }}
        />
      ))}
    </View>
  );
}
