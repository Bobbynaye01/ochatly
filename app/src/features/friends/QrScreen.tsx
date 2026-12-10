import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { at } from '@/core/handle';
import { errorMessage, isApiMissing } from '@/core/errors';
import { Avatar } from '@/core/components/Avatar';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { t, useLang } from '@/core/i18n';
import { useSession } from '@/core/session';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { PublicProfile } from '@/data/models';
import { RelationButton } from './FriendsScreen';

export const qrPayload = (username: string) => `ohchatly://add/${username}`;

/** Mon QR code (à faire scanner) ou le scanner (pour ajouter quelqu'un). */
export function QrScreen() {
  const c = useTheme();
  useLang();
  const params = useLocalSearchParams<{ mode?: 'mine' | 'scan' }>();
  const [mode, setMode] = useState<'mine' | 'scan'>(params.mode ?? 'mine');
  const me = useSession((s) => s.user);
  const [permission, requestPermission] = useCameraPermissions();
  const [found, setFound] = useState<PublicProfile | null>(null);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const busy = useRef(false);
  const username = me?.username ?? 'moi';

  const handle = async (data: string) => {
    if (busy.current || found) return;
    busy.current = true;
    setError('');
    try {
      setFound(await repos.friends.fromQr(data));
    } catch (e) {
      setError(isApiMissing(e) ? errorMessage(e) : t('qrNotRecognized'));
    } finally {
      busy.current = false;
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <BackButton />
        <View style={[styles.switch, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="tablist">
          {(['mine', 'scan'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => (setMode(m), setFound(null), setError(''))}
              accessibilityRole="tab"
              aria-selected={mode === m}
              style={[styles.switchItem, mode === m && { backgroundColor: c.primary }]}>
              <Icon name={m === 'mine' ? 'qr-code-outline' : 'scan-outline'} size={16} color={mode === m ? '#fff' : c.textSecondary} />
              <Text variant="small" style={{ color: mode === m ? '#fff' : c.textSecondary, fontFamily: fonts.bold }}>
                {m === 'mine' ? t('myQr') : t('scanQr')}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {mode === 'mine' ? (
        <View style={styles.center}>
          <View style={styles.qrCard}>
            <Avatar name={me?.displayName ?? '?'} seed={me?.id ?? 'me'} uri={me?.avatarUrl} size={64} />
            <Text style={{ color: '#15102B', fontFamily: fonts.extrabold, fontSize: 20 }}>{me?.displayName}</Text>
            <Text style={{ color: '#4A5680', fontFamily: fonts.semibold, fontSize: 15 }}>@{username}</Text>
            <View accessibilityLabel={`QR code @${username}`} style={{ marginTop: 8 }}>
              <QRCode value={qrPayload(username)} size={220} color="#15102B" backgroundColor="#FFFFFF" logo={require('@/assets/brand/logo_clin.png')} logoSize={46} logoBorderRadius={12} logoBackgroundColor="#FFFFFF" />
            </View>
          </View>
          <Text variant="callout" tone="secondary" style={{ textAlign: 'center' }}>
            {t('myQrBody')}
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1, padding: 16, gap: 14 }}>
          {found ? (
            <View style={[styles.found, { backgroundColor: c.surface, borderColor: c.divider }]}>
              <Avatar name={found.displayName} seed={found.id} size={72} />
              <Text variant="heading">{found.displayName}</Text>
              <Text tone="muted">{at(found.username)}</Text>
              <RelationButton p={found} onChange={setFound} />
              <Button title={t('scanQr')} variant="ghost" icon="scan-outline" onPress={() => setFound(null)} />
            </View>
          ) : Platform.OS !== 'web' && permission?.granted ? (
            <View style={styles.camera}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => void handle(data)}
              />
              <View style={[styles.frame, { borderColor: c.primary }]} pointerEvents="none" />
              <Text style={styles.scanHint}>{t('scanHint')}</Text>
            </View>
          ) : Platform.OS !== 'web' ? (
            <View style={[styles.found, { backgroundColor: c.surface, borderColor: c.divider }]}>
              <Icon name="camera-outline" size={40} color={c.textMuted} />
              <Text variant="callout" tone="secondary" style={{ textAlign: 'center' }}>
                {t('cameraDenied')}
              </Text>
              <Button title={t('allowCamera')} onPress={() => void requestPermission()} />
            </View>
          ) : null}
          {error ? (
            <Text variant="small" tone="alert" style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          {!found ? (
            // Aperçu web (pas de caméra) et secours : coller le contenu du code.
            <View style={{ gap: 8 }}>
              <TextField
                value={manual}
                onChangeText={setManual}
                placeholder="ohchatly://add/…"
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={() => void handle(manual)}
                right={
                  <Pressable onPress={() => void handle(manual)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('scanQr')}>
                    <Icon name="arrow-forward-circle" size={26} color={c.primary} />
                  </Pressable>
                }
              />
            </View>
          ) : null}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 4 },
  switch: { flex: 1, flexDirection: 'row', borderRadius: radius.button, borderWidth: 1, padding: 4 },
  switchItem: { flex: 1, flexDirection: 'row', gap: 6, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 },
  qrCard: { backgroundColor: '#FFFFFF', borderRadius: 28, padding: 24, alignItems: 'center', gap: 4 },
  camera: { flex: 1, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  frame: { width: 230, height: 230, borderRadius: 24, borderWidth: 4 },
  scanHint: { position: 'absolute', bottom: 24, color: '#fff', fontFamily: fonts.semibold, backgroundColor: '#00000088', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  found: { alignItems: 'center', gap: 10, padding: 24, borderRadius: radius.card, borderWidth: 1 },
});
