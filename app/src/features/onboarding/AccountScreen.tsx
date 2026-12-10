import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { errorMessage } from '@/core/errors';
import { Button } from '@/core/components/Button';
import { Card } from '@/core/components/Card';
import { Icon } from '@/core/components/Icon';
import { Winker } from '@/core/components/Mascot';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { getLang, t, useLang } from '@/core/i18n';
import { session, useSession } from '@/core/session';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import { COUNTRIES, type Country } from './countries';
import { OnboardingLayout } from './OnboardingLayout';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function Segmented({ value, onChange }: { value: 'phone' | 'email'; onChange: (v: 'phone' | 'email') => void }) {
  const c = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="tablist">
      {(['phone', 'email'] as const).map((m) => {
        const active = value === m;
        return (
          <Pressable
            key={m}
            accessibilityRole="tab"
            aria-selected={active}
            onPress={() => onChange(m)}
            style={[styles.segment, active && { backgroundColor: c.primary }]}>
            <Icon name={m === 'phone' ? 'call-outline' : 'mail-outline'} size={18} color={active ? c.onPrimary : c.textSecondary} />
            <Text variant="bodyStrong" style={{ color: active ? c.onPrimary : c.textSecondary }}>
              {t(m)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function CountryPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (c: Country) => void }) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const lang = getLang();
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return COUNTRIES.filter((x) => !n || x.name[lang === 'ar' ? 'ar' : 'fr'].toLowerCase().includes(n) || x.dial.includes(n) || x.code.toLowerCase() === n);
  }, [q, lang]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ padding: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="heading">{t('country')}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('cancel')}>
              <Icon name="close" size={26} color={c.text} />
            </Pressable>
          </View>
          <TextField
            placeholder={t('searchCountry')}
            value={q}
            onChangeText={setQ}
            autoFocus
            left={<Icon name="search-outline" size={20} color={c.textMuted} />}
          />
        </View>
        <FlatList
          data={list}
          keyExtractor={(x) => x.code}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable
              onPress={() => onPick(item)}
              style={({ pressed }) => [styles.countryRow, { backgroundColor: pressed ? c.surface : 'transparent', borderColor: c.divider }]}>
              <Text variant="bodyStrong" style={{ width: 40 }}>
                {item.code}
              </Text>
              <Text style={{ flex: 1 }}>{item.name[lang === 'ar' ? 'ar' : 'fr']}</Text>
              <Text tone="secondary">{item.dial}</Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

export function AccountScreen() {
  const c = useTheme();
  useLang();
  const draft = useSession((s) => s.draft);
  const [picker, setPicker] = useState(false);
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const country = COUNTRIES.find((x) => x.code === draft.countryCode) ?? COUNTRIES[0];
  const phoneDigits = draft.phone.replace(/\D/g, '');
  const valid =
    draft.method === 'phone'
      ? phoneDigits.length >= country.digits[0] && phoneDigits.length <= country.digits[1]
      : EMAIL_RE.test(draft.email.trim());

  const submit = async () => {
    setTouched(true);
    if (!valid) return;
    setError('');
    setLoading(true);
    try {
      const target = draft.method === 'phone' ? `${country.dial}${phoneDigits}` : draft.email.trim().toLowerCase();
      await repos.auth.requestCode(draft.method, target);
      router.push('/auth/code');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const isPhone = draft.method === 'phone';
  return (
    <OnboardingLayout
      step={draft.isLogin ? undefined : 1}
      title={draft.isLogin ? t('loginTitle') : t('accountTitle')}
      subtitle={draft.isLogin ? t('loginBody') : t('accountBody')}
      footer={
        <>
          <Button title={t('getCode')} onPress={submit} loading={loading} disabled={!valid} />
          <Text variant="tiny" tone="muted" style={{ textAlign: 'center' }}>
            {t('legal')}
          </Text>
        </>
      }>
      <Segmented value={draft.method} onChange={(method) => session.setDraft({ method })} />

      {isPhone ? (
        <View style={{ gap: 8 }}>
          <Text variant="small" tone="secondary">
            {t('phoneNumber')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => setPicker(true)}
              accessibilityRole="button"
              accessibilityLabel={t('country')}
              style={[styles.countryButton, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15 }}>{country.code}</Text>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15 }} tone="secondary">
                {country.dial}
              </Text>
              <Icon name="chevron-down" size={16} color={c.textMuted} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <TextField
                value={draft.phone}
                onChangeText={(v) => session.setDraft({ phone: v.replace(/[^\d ]/g, '') })}
                placeholder={'22 12 34 56'.slice(0, country.digits[1] + Math.floor(country.digits[1] / 2) - 1)}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                maxLength={country.digits[1] + 6}
                error={touched && !valid}
                onSubmitEditing={submit}
              />
            </View>
          </View>
        </View>
      ) : (
        <TextField
          label={t('emailAddress')}
          value={draft.email}
          onChangeText={(email) => session.setDraft({ email })}
          placeholder={t('emailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          error={touched && !valid}
          onSubmitEditing={submit}
        />
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={touched && !valid ? 'alert-circle-outline' : 'information-circle-outline'} size={18} color={touched && !valid ? c.alert : c.textMuted} />
        <Text variant="small" tone={touched && !valid ? 'alert' : 'muted'} style={{ flex: 1 }}>
          {touched && !valid ? t(isPhone ? 'invalidPhone' : 'invalidEmail') : t(isPhone ? 'smsHint' : 'emailHint')}
        </Text>
      </View>
      {error ? <Text variant="small" tone="alert">{error}</Text> : null}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Winker size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong">{t(isPhone ? 'privatePhoneTitle' : 'privateEmailTitle')}</Text>
          <Text variant="small" tone="secondary">
            {t(isPhone ? 'privatePhoneBody' : 'privateEmailBody')}
          </Text>
        </View>
      </Card>

      <CountryPicker
        visible={picker}
        onClose={() => setPicker(false)}
        onPick={(x) => {
          session.setDraft({ countryCode: x.code, dial: x.dial });
          setPicker(false);
        }}
      />
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', borderRadius: radius.button, borderWidth: 1, padding: 4 },
  segment: { flex: 1, height: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  countryButton: {
    height: 54,
    borderRadius: radius.field,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth },
});
