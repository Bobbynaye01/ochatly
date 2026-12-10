import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { errorMessage } from '@/core/errors';
import { getLang, t, useLang, type TKey } from '@/core/i18n';
import { radius, useTheme } from '@/core/theme';
import { social, type AiTask } from '@/data/social';
import { copyText } from './share';
import { Chip, Screen } from './ui';

const TASKS: { id: AiTask; label: TKey; input: TKey; icon: 'create-outline' | 'color-wand-outline' | 'bulb-outline' | 'rocket-outline' }[] = [
  { id: 'post', label: 'aiTaskPost', input: 'aiInputPost', icon: 'create-outline' },
  { id: 'improve', label: 'aiTaskImprove', input: 'aiInputImprove', icon: 'color-wand-outline' },
  { id: 'ideas', label: 'aiTaskIdeas', input: 'aiInputIdeas', icon: 'bulb-outline' },
  { id: 'project', label: 'aiTaskProject', input: 'aiInputProject', icon: 'rocket-outline' },
];

/** Ochatly AI : appel au serveur (clé Claude côté serveur uniquement). Rien n'est simulé. */
export function AiScreen() {
  const c = useTheme();
  useLang();
  const params = useLocalSearchParams<{ task?: AiTask; input?: string }>();
  const status = useAsync(() => social.aiStatus());
  const [task, setTask] = useState<AiTask>(params.task && TASKS.some((x) => x.id === params.task) ? params.task : 'post');
  const [input, setInput] = useState(params.input ?? '');
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const def = TASKS.find((x) => x.id === task)!;
  const left = remaining ?? status.data?.remainingToday ?? 0;

  const run = async () => {
    if (input.trim().length < 3) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await social.assist(task, input.trim(), getLang());
      setResult(r.text);
      setRemaining(Math.max(0, left - 1));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('aiTitle')} scroll>
      <View style={{ gap: 16 }}>
        <View style={[styles.hero, { backgroundColor: `${c.primary}1F`, borderColor: `${c.primary}44` }]}>
          <Icon name="sparkles" size={28} color={c.primaryLighter} />
          <Text tone="secondary" style={{ flex: 1 }}>
            {t('aiSubtitle')}
          </Text>
        </View>
        {status.status === 'loading' ? (
          <StateView state="loading" />
        ) : status.status === 'error' ? (
          <StateView state="error" error={status.error} onRetry={status.reload} />
        ) : !status.data?.available ? (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider }]} role="alert">
            <Icon name="construct-outline" size={26} color={c.flame} />
            <Text variant="heading">{t('aiUnavailableTitle')}</Text>
            <Text tone="secondary">{t('aiUnavailableBody')}</Text>
          </View>
        ) : (
          <>
            <View style={styles.chips} role="radiogroup">
              {TASKS.map((x) => (
                <Chip key={x.id} label={t(x.label)} icon={x.icon} active={task === x.id} onPress={() => setTask(x.id)} />
              ))}
            </View>
            <TextField
              label={t(def.label)}
              placeholder={t(def.input)}
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={2000}
              style={{ minHeight: 110, textAlignVertical: 'top' }}
            />
            <Button title={t('aiGenerate')} icon="sparkles" loading={busy} disabled={input.trim().length < 3 || left <= 0} onPress={() => void run()} />
            <Text variant="tiny" tone="muted" style={{ textAlign: 'center' }}>
              {t('aiRemaining', { n: left })}
            </Text>
            {busy ? <ActivityIndicator color={c.primary} /> : null}
            {error ? (
              <Text tone="alert" variant="small" role="alert">
                {error}
              </Text>
            ) : null}
            {result ? (
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.divider, alignItems: 'stretch' }]}>
                <Text selectable style={{ lineHeight: 24 }}>
                  {result}
                </Text>
                <Text variant="tiny" tone="muted">
                  {t('aiDisclaimer')}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {task !== 'project' && task !== 'ideas' ? (
                    <Button title={t('aiUseInPost')} icon="create-outline" onPress={() => router.replace({ pathname: '/post/new', params: { text: result } })} style={{ height: 42 }} />
                  ) : null}
                  <Button title={t('aiCopy')} variant="secondary" icon="copy-outline" onPress={() => void copyText(result)} style={{ height: 42 }} />
                </View>
              </View>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.card, borderWidth: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { padding: 18, gap: 10, borderRadius: radius.card, borderWidth: 1, alignItems: 'flex-start' },
});
