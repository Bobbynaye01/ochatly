import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Intro, shouldPlayIntro } from '@/core/brand/Intro';
import { useLang } from '@/core/i18n';
import { useIsWide } from '@/core/layout';
import { meStore } from '@/core/me';
import { startPwa } from '@/core/pwa';
import { session, useSession } from '@/core/session';
import { settings } from '@/core/settings';
import { useTheme, useThemeMode } from '@/core/theme';
import { ToastHost } from '@/core/toast';
import { DATA_MODE } from '@/data';
import { listen } from '@/data/api/realtime';
import { PwaBanners } from '@/features/shell/PwaBanners';
import { Sidebar } from '@/features/shell/Sidebar';

void SplashScreen.preventAutoHideAsync();

/** Retire l'écran de lancement HTML (web) une fois l'app prête. */
function hideWebBoot() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('done');
  setTimeout(() => boot.remove(), 400);
}

export default function RootLayout() {
  const c = useTheme();
  const mode = useThemeMode();
  // Changer de langue reconstruit l'arbre : le React Compiler met en cache les textes déjà traduits.
  const lang = useLang();
  const wide = useIsWide();
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const status = useSession((s) => s.status);
  // Animation de lancement (une fois par session) ; l'app se charge dessous.
  const [intro, setIntro] = useState(shouldPlayIntro);

  useEffect(() => {
    startPwa();
    // Réglages (langue, thème) appliqués avant d'afficher la session.
    void settings.load().then(() => session.restore());
  }, []);
  useEffect(() => {
    // Avec l'intro, l'écran de lancement s'efface dès que les polices sont là.
    if (fontsLoaded && (status !== 'loading' || intro)) {
      void SplashScreen.hideAsync();
      hideWebBoot();
    }
  }, [fontsLoaded, status, intro]);
  // Connecté : profil social, notifications non lues et nouvelles notifications en direct.
  useEffect(() => {
    if (status === 'loading' || status === 'guest' || DATA_MODE !== 'api') return;
    void meStore.load().catch(() => {});
    void meStore.refreshUnread();
    return listen({ 'notification:new': () => meStore.setUnread(meStore.unread() + 1) });
  }, [status]);

  if (!fontsLoaded) return null;
  const ready = status !== 'loading';
  const app = status === 'ready';

  return (
    <ThemeProvider
      value={{
        ...(mode === 'dark' ? DarkTheme : DefaultTheme),
        colors: { ...(mode === 'dark' ? DarkTheme : DefaultTheme).colors, background: c.bg, card: c.bg, primary: c.primary, text: c.text },
      }}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View key={lang} style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
        {ready && app && wide ? <Sidebar /> : null}
        <View style={{ flex: 1 }}>
          {ready ? (
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
              <Stack.Protected guard={status === 'guest'}>
                <Stack.Screen name="welcome" />
                <Stack.Screen name="auth/login" />
                <Stack.Screen name="auth/signup" />
                <Stack.Screen name="auth/verify" />
                <Stack.Screen name="auth/account" />
                <Stack.Screen name="auth/code" />
              </Stack.Protected>
              <Stack.Protected guard={status === 'profile'}>
                <Stack.Screen name="onboarding" />
              </Stack.Protected>
              <Stack.Protected guard={app}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="post/new" options={{ presentation: wide ? 'transparentModal' : 'modal', animation: wide ? 'fade' : 'slide_from_bottom' }} />
                <Stack.Screen name="post/[id]" />
                <Stack.Screen name="u/[id]" />
                <Stack.Screen name="notifications" />
                <Stack.Screen name="search" />
                <Stack.Screen name="ai" />
                <Stack.Screen name="opportunity/[id]" />
                <Stack.Screen name="opportunity/new" />
                <Stack.Screen name="business/[id]" />
                <Stack.Screen name="business/new" />
                <Stack.Screen name="moderation" />
                <Stack.Screen name="chat/[id]" />
                <Stack.Screen name="story/[userId]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
                <Stack.Screen name="story/create" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
                <Stack.Screen name="discover" />
                <Stack.Screen name="profile/index" />
                <Stack.Screen name="club/[id]" />
                <Stack.Screen name="club/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
                <Stack.Screen name="reel/[id]" options={{ animation: 'fade' }} />
                <Stack.Screen name="friends/index" />
                <Stack.Screen name="friends/qr" />
                <Stack.Screen name="flames" />
                <Stack.Screen name="new" />
                <Stack.Screen name="group/new" />
                <Stack.Screen name="group/[id]" />
                <Stack.Screen name="community/[id]" />
                <Stack.Screen name="community/discover" />
                <Stack.Screen name="profile/edit" />
                <Stack.Screen name="settings/index" />
                <Stack.Screen name="settings/privacy" />
                <Stack.Screen name="settings/notifications" />
                <Stack.Screen name="settings/data" />
                <Stack.Screen name="settings/account" />
              </Stack.Protected>
            </Stack>
          ) : null}
          <PwaBanners />
          <ToastHost />
        </View>
        {intro ? <Intro onDone={() => setIntro(false)} /> : null}
      </View>
    </ThemeProvider>
  );
}
