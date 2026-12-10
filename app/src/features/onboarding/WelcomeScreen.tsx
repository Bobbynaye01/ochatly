import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { FloatingMascot } from '@/core/components/Mascot';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { session } from '@/core/session';
import { useTheme } from '@/core/theme';

function Feature({ icon, color, title, body }: { icon: IconName; color: string; title: string; body: string }) {
  const c = useTheme();
  return (
    <View style={[styles.feature, { backgroundColor: c.surface, borderColor: c.divider }]}>
      <View style={[styles.featureIcon, { backgroundColor: `${color}22` }]}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="secondary">
          {body}
        </Text>
      </View>
    </View>
  );
}

export function WelcomeScreen() {
  const c = useTheme();
  useLang();
  const start = (isLogin: boolean) => {
    session.setDraft({ isLogin });
    router.push('/auth/account');
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.top}>
        <Pressable onPress={() => start(false)} hitSlop={10} accessibilityRole="button" style={styles.skip}>
          <Text variant="bodyStrong" tone="secondary">
            {t('skip')}
          </Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', marginBottom: 8 }}>
          <FloatingMascot size={250} winkAt={1300} />
        </View>
        <Text variant="title" style={{ textAlign: 'center' }}>
          {t('welcomeTitle')}
        </Text>
        <Text variant="callout" tone="secondary" style={{ textAlign: 'center', marginBottom: 8 }}>
          {t('welcomeBody')}
        </Text>
        <Feature icon="aperture-outline" color={c.primaryLight} title={t('featStoriesTitle')} body={t('featStoriesBody')} />
        <Feature icon="flame-outline" color={c.flame} title={t('featFlamesTitle')} body={t('featFlamesBody')} />
        <Feature icon="people-outline" color={c.online} title={t('featCommunitiesTitle')} body={t('featCommunitiesBody')} />
        <View style={{ gap: 12, marginTop: 12 }}>
          <Button title={t('createAccount')} onPress={() => start(false)} />
          <Button title={t('haveAccount')} variant="secondary" onPress={() => start(true)} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20 },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, borderWidth: 1 },
  featureIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
