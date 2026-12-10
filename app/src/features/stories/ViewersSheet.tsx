import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showError } from '@/core/errors';
import { Avatar } from '@/core/components/Avatar';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { StoryViewer } from '@/data/models';
import { timeAgo } from './timeAgo';

/** Qui a vu ma story (et sa réaction). Rafraîchi toutes les 4 s tant que c'est ouvert. */
export function ViewersSheet({
  visible,
  storyId,
  onClose,
  onDeleted,
}: {
  visible: boolean;
  storyId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const c = useTheme();
  const [viewers, setViewers] = useState<StoryViewer[] | null>(null);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const load = () => repos.stories.viewers(storyId).then((v) => alive && setViewers(v), () => alive && setViewers([]));
    void load();
    const timer = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [visible, storyId]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('close')} />
      <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: c.bg, borderColor: c.border }]}>
        <View style={[styles.handle, { backgroundColor: c.border }]} />
        <View style={styles.header}>
          <Icon name="eye-outline" size={20} color={c.text} />
          <Text variant="heading" style={{ flex: 1 }}>
            {t('viewedBy', { n: viewers?.length ?? 0 })}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Icon name="close" size={24} color={c.text} />
          </Pressable>
        </View>
        {viewers === null ? (
          <StateView state="loading" />
        ) : viewers.length === 0 ? (
          <StateView state="empty" title={t('noViewers')} />
        ) : (
          <FlatList
            data={viewers}
            keyExtractor={(v) => v.userId}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <Avatar name={item.name} seed={item.userId} size={44} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{item.name}</Text>
                  <Text variant="small" tone="muted">
                    {timeAgo(item.viewedAt)}
                  </Text>
                </View>
                {item.reaction ? <Text style={{ fontSize: 22, lineHeight: 28 }}>{item.reaction}</Text> : null}
              </View>
            )}
          />
        )}
        <View style={{ padding: 16 }}>
          <Button
            title={t('deleteStory')}
            variant="secondary"
            icon="trash-outline"
            onPress={() => void repos.stories.remove(storyId).then(onDeleted, showError)}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '70%', minHeight: '45%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60 },
});
