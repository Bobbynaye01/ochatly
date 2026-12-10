import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { Button } from '@/core/components/Button';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { showError } from '@/core/errors';
import { timeAgo } from '@/core/format';
import { t, useLang } from '@/core/i18n';
import { toast } from '@/core/toast';
import { radius, useTheme } from '@/core/theme';
import { social } from '@/data/social';
import { Column, Screen } from './ui';

const KIND: Record<string, 'post' | 'comment' | 'opportunity' | 'business' | null> = {
  POST: 'post',
  COMMENT: 'comment',
  OPPORTUNITY: 'opportunity',
  BUSINESS: 'business',
};

/** Signalements en attente (administrateurs de la plateforme seulement : le serveur vérifie le rôle). */
export function ModerationScreen() {
  const c = useTheme();
  useLang();
  const data = useAsync(() => social.reports());
  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast(t('contentHidden'));
      data.refresh();
    } catch (e) {
      showError(e);
    }
  };
  return (
    <Screen title={t('moderation')}>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <FlatList
          data={data.data}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={
            <Column style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
              <Text tone="secondary">{t('moderationBody')}</Text>
            </Column>
          }
          renderItem={({ item: r }) => {
            const kind = KIND[r.targetType] ?? null;
            return (
              <Column style={{ paddingHorizontal: 16 }}>
                <View style={{ padding: 14, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: c.divider, backgroundColor: c.surface, marginBottom: 10 }}>
                  <Text variant="bodyStrong">
                    {r.targetType} · {r.reason}
                  </Text>
                  <Text variant="small" tone="muted">
                    {r.reporter.displayName} · {timeAgo(r.createdAt)}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {r.targetType === 'POST' ? <Button title={t('viewPost')} variant="ghost" onPress={() => router.push(`/post/${r.targetId}`)} style={{ height: 38 }} /> : null}
                    {r.targetType === 'USER' ? <Button title={t('tabProfile')} variant="ghost" onPress={() => router.push(`/u/${r.targetId}`)} style={{ height: 38 }} /> : null}
                    {kind ? (
                      <Button
                        title={t('hideContent')}
                        variant="secondary"
                        icon="eye-off-outline"
                        onPress={() => void act(async () => {
                          await social.hide(kind, r.targetId);
                          await social.resolveReport(r.id, 'RESOLVED');
                        })}
                        style={{ height: 38 }}
                      />
                    ) : null}
                    <Button title={t('dismissReport')} variant="ghost" onPress={() => void act(() => social.resolveReport(r.id, 'DISMISSED'))} style={{ height: 38 }} />
                  </View>
                </View>
              </Column>
            );
          }}
          ListEmptyComponent={<StateView state="empty" title={t('noReports')} />}
          contentContainerStyle={{ paddingBottom: 120 }}
        />
      )}
    </Screen>
  );
}
