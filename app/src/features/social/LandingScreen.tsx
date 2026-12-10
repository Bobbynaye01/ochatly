import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/core/components/Button';
import { Icon, type IconName } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { showError } from '@/core/errors';
import { t, useLang, type Lang, type TKey } from '@/core/i18n';
import { meStore } from '@/core/me';
import { devicePlatform, promptInstall, usePwa } from '@/core/pwa';
import { settings } from '@/core/settings';
import { blueShadow, fonts, radius, useTheme } from '@/core/theme';
import { social } from '@/data/social';

const logo = require('../../../assets/brand/logo_256.png');
const mascot = require('../../../assets/brand/mascotte_480.png');

const FEATURES: { icon: IconName; color: string; title: TKey; body: TKey }[] = [
  { icon: 'newspaper-outline', color: '#8545EF', title: 'featFeedTitle', body: 'featFeedBody' },
  { icon: 'sparkles-outline', color: '#8B5CF6', title: 'featAiTitle', body: 'featAiBody' },
  { icon: 'briefcase-outline', color: '#FF8A3D', title: 'featOppTitle', body: 'featOppBody' },
  { icon: 'git-network-outline', color: '#1FB98A', title: 'featConnectTitle', body: 'featConnectBody' },
  { icon: 'storefront-outline', color: '#F5B700', title: 'featBizTitle', body: 'featBizBody' },
  { icon: 'chatbubbles-outline', color: '#FF5C7A', title: 'featChatTitle', body: 'featChatBody' },
];

function LangSwitch() {
  const c = useTheme();
  const lang = useLang();
  const opts: { v: Lang; l: string }[] = [
    { v: 'fr', l: 'FR' },
    { v: 'en', l: 'EN' },
    { v: 'ar', l: 'ع' },
  ];
  return (
    <View style={[styles.lang, { backgroundColor: c.surface, borderColor: c.border }]} role="radiogroup" accessibilityLabel={t('languageTitle')}>
      {opts.map((o) => (
        <Pressable
          key={o.v}
          onPress={() => settings.update({ lang: o.v })}
          role="radio"
          aria-checked={lang === o.v}
          style={[styles.langItem, lang === o.v && { backgroundColor: c.primary }]}>
          <Text variant="small" style={{ color: lang === o.v ? '#fff' : c.textSecondary, fontFamily: fonts.bold }}>
            {o.l}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export async function startDemo(setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    await social.demo();
    await meStore.signedIn(false);
  } catch (e) {
    showError(e);
  } finally {
    setBusy(false);
  }
}

/** Page d'accueil publique : proposition de valeur, inscription, démo, installation. */
export function LandingScreen() {
  const c = useTheme();
  useLang();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const pwa = usePwa();
  const [demoBusy, setDemoBusy] = useState(false);
  const platform = devicePlatform();

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <LinearGradient colors={[`${c.primary}33`, c.bg]} style={{ paddingBottom: 24 }}>
          <View style={[styles.nav, styles.max]}>
            <Image source={logo} style={{ width: 38, height: 38, borderRadius: 11 }} accessibilityLabel="Ochatly" />
            <Text style={{ flex: 1, fontFamily: fonts.extrabold, fontSize: 22, letterSpacing: -0.6, color: c.text }}>Ochatly</Text>
            <LangSwitch />
            {wide ? <Button title={t('ctaLogin')} variant="ghost" onPress={() => router.push('/auth/login')} style={{ height: 42 }} /> : null}
          </View>

          <View style={[styles.max, styles.hero, wide && { flexDirection: 'row', alignItems: 'center' }]}>
            <View style={{ flex: 1, gap: 18 }}>
              <View style={[styles.badge, { backgroundColor: `${c.primary}26`, borderColor: `${c.primary}66` }]}>
                <Icon name="sparkles" size={14} color={c.primaryLighter} />
                <Text variant="small" style={{ color: c.primaryLighter, fontFamily: fonts.bold }}>
                  {t('landingBadge')}
                </Text>
              </View>
              <Text role="heading" aria-level={1} style={{ fontFamily: fonts.extrabold, fontSize: wide ? 54 : 38, lineHeight: wide ? 60 : 44, letterSpacing: -1.2, color: c.text }}>
                {t('landingTitle')}
              </Text>
              <Text style={{ fontSize: 18, lineHeight: 27, color: c.textSecondary }}>{t('landingBody')}</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, letterSpacing: 2, color: c.primaryLighter }}>CONNECT · CREATE · GROW</Text>
              <View style={{ gap: 10, maxWidth: 420 }}>
                <Button title={t('ctaSignup')} icon="person-add-outline" onPress={() => router.push('/auth/signup')} />
                <Button title={t('ctaDemo')} variant="secondary" icon="play-circle-outline" loading={demoBusy} onPress={() => void startDemo(setDemoBusy)} />
                {!wide ? <Button title={t('ctaLogin')} variant="ghost" onPress={() => router.push('/auth/login')} /> : null}
                <Text variant="tiny" tone="muted">
                  {t('demoNote')}
                </Text>
              </View>
            </View>
            <View style={[styles.heroArt, wide ? { width: 420 } : { alignSelf: 'center', width: '100%', maxWidth: 360 }]}>
              <View style={[styles.glow, { backgroundColor: `${c.primary}40` }]} />
              <Image source={mascot} style={{ width: '82%', aspectRatio: 1 }} contentFit="contain" accessibilityLabel="" />
            </View>
          </View>
        </LinearGradient>

        <View style={[styles.max, { gap: 8, marginTop: 24 }]}>
          <Text variant="title" role="heading" aria-level={2}>
            {t('valueTitle')}
          </Text>
          <Text tone="secondary">{t('valueBody')}</Text>
          <View style={styles.grid}>
            {FEATURES.map((f) => (
              <View key={f.title} style={[styles.feature, { width: wide ? '32%' : width >= 600 ? '48.5%' : '100%', backgroundColor: c.surface, borderColor: c.divider }]}>
                <View style={[styles.featureIcon, { backgroundColor: `${f.color}22` }]}>
                  <Icon name={f.icon} size={24} color={f.color} />
                </View>
                <Text variant="heading">{t(f.title)}</Text>
                <Text variant="callout" tone="secondary">
                  {t(f.body)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.max, { marginTop: 32 }]}>
          <View style={[styles.install, { backgroundColor: c.surface, borderColor: c.divider }, wide && { flexDirection: 'row' }]}>
            <View style={{ flex: 1, gap: 10 }}>
              <Icon name="phone-portrait-outline" size={30} color={c.primaryLighter} />
              <Text variant="heading" role="heading" aria-level={2}>
                {t('installTitle')}
              </Text>
              <Text tone="secondary">{t('installBody')}</Text>
              {pwa.installed ? (
                <Text tone="online">{t('installed')}</Text>
              ) : pwa.canInstall ? (
                <Button title={t('installApp')} icon="download-outline" onPress={() => void promptInstall()} style={{ alignSelf: 'flex-start' }} />
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 14 }}>
              {(
                [
                  ['logo-apple', 'installIosTitle', 'installIosSteps', 'ios'],
                  ['logo-android', 'installAndroidTitle', 'installAndroidSteps', 'android'],
                  ['desktop-outline', 'installDesktopTitle', 'installDesktopSteps', 'desktop'],
                ] as const
              ).map(([icon, title, steps, p]) => (
                <View key={p} style={[styles.step, { borderColor: p === platform ? c.primary : c.divider, backgroundColor: c.bg }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name={icon} size={18} color={c.text} />
                    <Text variant="bodyStrong">{t(title)}</Text>
                  </View>
                  <Text variant="small" tone="secondary">
                    {t(steps)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={[styles.max, styles.final, { backgroundColor: c.primary }, blueShadow(0.6)]}>
          <Text style={{ color: '#fff', fontFamily: fonts.extrabold, fontSize: 26, lineHeight: 32, textAlign: 'center' }}>Connect. Create. Grow.</Text>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 10, alignSelf: 'stretch', justifyContent: 'center' }}>
            <Button title={t('ctaSignup')} variant="secondary" onPress={() => router.push('/auth/signup')} />
            <Button title={t('ctaDemo')} variant="ghost" loading={demoBusy} onPress={() => void startDemo(setDemoBusy)} style={{ borderColor: '#fff' }} />
          </View>
        </View>
        <Text variant="tiny" tone="muted" style={{ textAlign: 'center', marginTop: 24 }}>
          {t('footer')}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  max: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 20 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  lang: { flexDirection: 'row', borderRadius: radius.pill, borderWidth: 1, padding: 3 },
  langItem: { minWidth: 36, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  hero: { gap: 28, paddingTop: 24 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  heroArt: { aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: '70%', height: '70%', borderRadius: 999, opacity: 0.6, filter: 'blur(60px)' } as object,
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12, justifyContent: 'space-between' },
  feature: { padding: 18, gap: 8, borderRadius: radius.card, borderWidth: 1 },
  featureIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  install: { padding: 22, gap: 22, borderRadius: radius.card, borderWidth: 1 },
  step: { padding: 14, gap: 6, borderRadius: 14, borderWidth: 1 },
  final: { marginTop: 32, paddingVertical: 32, borderRadius: 28, alignItems: 'center', gap: 18, width: undefined, marginHorizontal: 20, maxWidth: 1080 },
});
