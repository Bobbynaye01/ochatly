import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, I18nManager, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { errorMessage, isApiMissing } from '@/core/errors';
import { ApiError } from '@/data/api/api';
import { Button } from '@/core/components/Button';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { session, useSession } from '@/core/session';
import { fonts, radius, useTheme } from '@/core/theme';
import { DATA_MODE, repos } from '@/data';
import { OnboardingLayout } from './OnboardingLayout';
import { NATIVE_DRIVER } from '@/core/animation';

const LENGTH = 6;
const RESEND_SECONDS = 60;

/**
 * 6 cases. Un seul champ invisible reçoit la saisie : chaque chiffre « avance » à la case
 * suivante, et un code collé ou proposé par le clavier (SMS) remplit tout d'un coup.
 */
export function CodeScreen() {
  const c = useTheme();
  useLang();
  const draft = useSession((s) => s.draft);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [shake] = useState(() => new Animated.Value(0));
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [left, setLeft] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const target = session.target();
  const rawTarget = draft.method === 'phone' ? `${draft.dial}${draft.phone.replace(/\D/g, '')}` : draft.email.trim().toLowerCase();

  const verify = async (value = code) => {
    if (value.length !== LENGTH) return;
    setError('');
    setLoading(true);
    try {
      const { user, isNewUser } = await repos.auth.verifyCode(draft.method, rawTarget, value);
      // La session change de statut : le routeur ouvre le profil (nouveau) ou l'app (connexion).
      session.verified(user, draft.isLogin ? false : isNewUser);
    } catch (e) {
      setError(e instanceof ApiError || isApiMissing(e) ? errorMessage(e) : t('wrongCode'));
      setCode('');
      Animated.sequence(
        [10, -10, 6, -6, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 60, useNativeDriver: NATIVE_DRIVER })),
      ).start();
      input.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  const onChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, LENGTH);
    setCode(digits);
    setError('');
    if (digits.length === LENGTH) void verify(digits);
  };

  const resend = async () => {
    setInfo('');
    try {
      await repos.auth.requestCode(draft.method, rawTarget);
      setLeft(RESEND_SECONDS);
      setInfo(t('codeResent'));
    } catch (e) {
      setInfo(errorMessage(e));
    }
  };

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <OnboardingLayout
      step={draft.isLogin ? undefined : 2}
      title={t('codeTitle')}
      subtitle={t('codeSentTo', { target })}
      footer={
        <>
          <Button title={t('verify')} onPress={() => void verify()} loading={loading} disabled={code.length !== LENGTH} />
          <Button
            title={t(draft.method === 'phone' ? 'changeNumber' : 'changeEmail')}
            variant="ghost"
            onPress={() => router.back()}
          />
        </>
      }>
      <Pressable onPress={() => input.current?.focus()} accessibilityLabel={t('codeTitle')}>
        {/* Les chiffres d'un code se lisent toujours de gauche à droite, même en arabe. */}
        <Animated.View
          style={[styles.boxes, { flexDirection: I18nManager.isRTL ? 'row-reverse' : 'row', transform: [{ translateX: shake }] }]}>
          {Array.from({ length: LENGTH }, (_, i) => {
            const active = focused && i === Math.min(code.length, LENGTH - 1);
            const filled = i < code.length;
            return (
              <View
                key={i}
                style={[
                  styles.box,
                  {
                    backgroundColor: c.surface,
                    borderColor: error ? c.alert : active ? c.primary : filled ? c.primaryLight : c.border,
                  },
                ]}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 24, lineHeight: 30 }}>{code[i] ?? ''}</Text>
              </View>
            );
          })}
        </Animated.View>
      </Pressable>
      <TextInput
        ref={input}
        value={code}
        onChangeText={onChange}
        autoFocus
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={LENGTH}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hidden}
        accessibilityLabel={t('codeTitle')}
      />
      {error ? (
        <Text variant="small" tone="alert" style={{ textAlign: 'center' }}>
          {error}
        </Text>
      ) : null}
      <View style={{ alignItems: 'center', minHeight: 44, justifyContent: 'center' }}>
        {left > 0 ? (
          <Text variant="small" tone="muted">
            {t('resendIn', { time: mm })}
          </Text>
        ) : (
          <Pressable onPress={resend} hitSlop={10} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text variant="bodyStrong" tone="primary">
              {t('resend')}
            </Text>
          </Pressable>
        )}
        {info ? (
          <Text variant="small" tone="online">
            {info}
          </Text>
        ) : null}
      </View>
      {DATA_MODE === 'mock' ? (
        <Text variant="tiny" tone="muted" style={{ textAlign: 'center' }}>
          {t('demoCode')}
        </Text>
      ) : null}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  boxes: { justifyContent: 'space-between', gap: 8 },
  box: { flex: 1, maxWidth: 56, aspectRatio: 0.86, borderRadius: radius.field, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', opacity: 0, width: 1, height: 1 },
});
