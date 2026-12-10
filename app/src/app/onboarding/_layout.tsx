import { Stack } from 'expo-router';
import { useTheme } from '@/core/theme';

// Après l'inscription : une seule étape, le profil social (compétences, intérêts, objectifs).
export const unstable_settings = { anchor: 'setup' };

export default function OnboardingLayout() {
  const c = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="setup" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="communities" />
      <Stack.Screen name="school" />
      <Stack.Screen name="company" />
    </Stack>
  );
}
