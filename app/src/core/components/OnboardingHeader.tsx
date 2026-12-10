import { Pressable, View } from 'react-native';
import { t } from '../i18n';
import { BackButton } from './BackButton';
import { StepIndicator } from './StepIndicator';
import { Text } from './Text';

/** En-tête des étapes : retour, indicateur d'étapes, « Passer » facultatif. */
export function OnboardingHeader({ step, onSkip, onBack }: { step?: number; onSkip?: () => void; onBack?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, height: 52 }}>
      <BackButton onPress={onBack} />
      {step ? <StepIndicator step={step} /> : <View style={{ flex: 1 }} />}
      {onSkip ? (
        <Pressable onPress={onSkip} hitSlop={10} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text variant="bodyStrong" tone="primary">
            {t('skip')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
