import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackButton } from '@/core/components/BackButton';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { errorMessage } from '@/core/errors';
import { getLang, t, useLang } from '@/core/i18n';
import { meStore } from '@/core/me';
import { useTheme } from '@/core/theme';
import { social } from '@/data/social';
import { startDemo } from './LandingScreen';

function AuthShell({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  const c = useTheme();
  useLang();
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20 }} keyboardShouldPersistTaps="handled">
          <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: 18 }}>
            <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />
            <View style={{ gap: 6 }}>
              <Text variant="title" role="heading" aria-level={1}>
                {title}
              </Text>
              <Text tone="secondary">{body}</Text>
            </View>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PasswordField({ value, onChange, onSubmit, isNew }: { value: string; onChange: (v: string) => void; onSubmit: () => void; isNew?: boolean }) {
  const c = useTheme();
  const [show, setShow] = useState(false);
  return (
    <TextField
      label={t('password')}
      labelHint={isNew ? t('passwordHint') : undefined}
      value={value}
      onChangeText={onChange}
      secureTextEntry={!show}
      autoComplete={isNew ? 'new-password' : 'current-password'}
      textContentType={isNew ? 'newPassword' : 'password'}
      onSubmitEditing={onSubmit}
      returnKeyType="go"
      right={
        <Pressable onPress={() => setShow((s) => !s)} accessibilityRole="button" accessibilityLabel={t('showPassword')} hitSlop={8}>
          <Icon name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.textMuted} />
        </Pressable>
      }
    />
  );
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Text variant="small" tone="alert" role="alert">
      {text}
    </Text>
  );
}

const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export function SignupScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError(t('errNameShort'));
    if (!validEmail(email)) return setError(t('invalidEmail'));
    if (password.length < 8) return setError(t('errPasswordShort'));
    setBusy(true);
    try {
      const res = await social.register({ displayName: name.trim(), email: email.trim().toLowerCase(), password, lang: getLang() });
      if (res.verificationRequired) router.push({ pathname: '/auth/verify', params: { email: res.email } });
      else await meStore.signedIn(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('signupTitle')} body={t('signupBody')}>
      <TextField label={t('displayName')} placeholder={t('displayNamePlaceholder')} value={name} onChangeText={setName} autoComplete="name" maxLength={50} />
      <TextField
        label={t('emailAddress')}
        placeholder={t('emailPlaceholder')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <PasswordField value={password} onChange={setPassword} onSubmit={() => void submit()} isNew />
      <ErrorLine text={error} />
      <Button title={t('signup')} loading={busy} onPress={() => void submit()} />
      <Text variant="tiny" tone="muted">
        {t('privacyNote')}
      </Text>
      <Text tone="secondary" style={{ textAlign: 'center' }}>
        {t('orDivider')}
      </Text>
      <Button title={t('ctaDemo')} variant="secondary" icon="play-circle-outline" loading={demoBusy} onPress={() => void startDemo(setDemoBusy)} />
      <Button title={t('ctaLogin')} variant="ghost" onPress={() => router.replace('/auth/login')} />
    </AuthShell>
  );
}

export function LoginScreen() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const id = identifier.trim();
    const isEmail = id.includes('@') && !id.startsWith('@');
    const okId = isEmail ? validEmail(id) : /^@?[a-zA-Z0-9._]{3,20}$/.test(id);
    if (!okId || !password) return setError(t('errInvalidCredentials'));
    setBusy(true);
    try {
      await social.login(isEmail ? id.toLowerCase() : id.replace(/^@/, '').toLowerCase(), password);
      await meStore.signedIn(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('loginTitle2')} body={t('loginBody2')}>
      <TextField
        label={t('loginIdLabel')}
        placeholder={t('loginIdPlaceholder')}
        value={identifier}
        onChangeText={setIdentifier}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        keyboardType="email-address"
      />
      <PasswordField value={password} onChange={setPassword} onSubmit={() => void submit()} />
      <ErrorLine text={error} />
      <Button title={t('login')} loading={busy} onPress={() => void submit()} />
      <Button title={t('ctaDemo')} variant="secondary" icon="play-circle-outline" loading={demoBusy} onPress={() => void startDemo(setDemoBusy)} />
      <Button title={t('noAccount')} variant="ghost" onPress={() => router.replace('/auth/signup')} />
    </AuthShell>
  );
}

/** Code reçu par e-mail (seulement si le serveur exige la vérification : EMAIL_VERIFICATION=on). */
export function VerifyScreen() {
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      await social.verifyEmail(email, code.trim());
      await meStore.signedIn(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title={t('verifyEmailTitle')} body={t('verifyEmailBody', { email })}>
      <TextField
        label="Code"
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        onSubmitEditing={() => void submit()}
      />
      <ErrorLine text={error} />
      <Button title={t('continue')} loading={busy} disabled={code.length !== 6} onPress={() => void submit()} />
    </AuthShell>
  );
}
