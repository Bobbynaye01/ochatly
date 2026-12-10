import { Tabs } from 'expo-router/js-tabs';
import { useTheme } from '@/core/theme';
import { CreateSheet } from '@/features/ochatly/CreateSheet';
import { TabBar } from '@/features/shell/TabBar';

export default function TabsLayout() {
  const c = useTheme();
  return (
    <>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, animation: 'shift' }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="stories" />
        <Tabs.Screen name="lens" />
        <Tabs.Screen name="clubs" />
        <Tabs.Screen name="pulse" />
      </Tabs>
      <CreateSheet />
    </>
  );
}
