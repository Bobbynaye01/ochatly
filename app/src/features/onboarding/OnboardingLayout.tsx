import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OnboardingHeader } from '@/core/components/OnboardingHeader';
import { Text } from '@/core/components/Text';
import { useTheme } from '@/core/theme';

/** Gabarit commun des étapes : en-tête, titre, texte, contenu défilant, pied fixe. */
export function OnboardingLayout({
  step,
  title,
  subtitle,
  children,
  footer,
  onSkip,
  onBack,
}: {
  step?: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  onSkip?: () => void;
  onBack?: () => void;
}) {
  const c = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <OnboardingHeader step={step} onSkip={onSkip} onBack={onBack} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 8, marginBottom: 8 }}>
            <Text variant="title">{title}</Text>
            {subtitle ? (
              <Text variant="callout" tone="secondary">
                {subtitle}
              </Text>
            ) : null}
          </View>
          {children}
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 4, maxWidth: 560, width: '100%', alignSelf: 'center' },
  content: { padding: 20, gap: 18, maxWidth: 560, width: '100%', alignSelf: 'center' },
  footer: { paddingHorizontal: 20, paddingBottom: 16, paddingTop: 8, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
