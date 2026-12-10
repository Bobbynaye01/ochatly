import { ActivityIndicator, View } from 'react-native';
import { describeError } from '../errors';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { Button } from './Button';
import { Winker } from './Mascot';
import { Text } from './Text';

/** Les trois états d'un écran : chargement, vide (mascotte), erreur avec « Réessayer ». */
export function StateView({
  state,
  title,
  body,
  error,
  onRetry,
}: {
  state: 'loading' | 'empty' | 'error';
  title?: string;
  body?: string;
  /** Erreur reçue : message adapté (ex. fonction pas encore sur le serveur). */
  error?: unknown;
  onRetry?: () => void;
}) {
  const c = useTheme();
  const described = state === 'error' && error !== undefined ? describeError(error) : null;
  const shownTitle = title ?? described?.title;
  const shownBody = body ?? (title === undefined ? described?.body : undefined);
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14, flexGrow: 1 }}>
      {state === 'loading' ? (
        <>
          <Winker size={96} winkAt={600} />
          <ActivityIndicator color={c.primary} />
        </>
      ) : (
        <>
          <Winker size={120} winkAt={state === 'empty' ? 400 : undefined} />
          <Text variant="heading" style={{ textAlign: 'center' }}>
            {shownTitle ?? (state === 'error' ? t('errorGeneric') : '')}
          </Text>
          {shownBody ? (
            <Text variant="callout" tone="secondary" style={{ textAlign: 'center', maxWidth: 300 }}>
              {shownBody}
            </Text>
          ) : null}
          {state === 'error' && onRetry ? (
            <Button title={t('retry')} onPress={onRetry} variant="secondary" icon="refresh" style={{ minWidth: 180 }} />
          ) : null}
        </>
      )}
    </View>
  );
}
