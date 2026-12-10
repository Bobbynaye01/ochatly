import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { StateView } from '@/core/components/StateView';
import { Text } from '@/core/components/Text';
import { TextField } from '@/core/components/TextField';
import { useAsync } from '@/core/components/useAsync';
import { mediaSrc } from '@/core/config';
import { errorMessage, showError } from '@/core/errors';
import { shortDate } from '@/core/format';
import { t, useLang } from '@/core/i18n';
import { confirm, toast } from '@/core/toast';
import { fonts, radius, useTheme } from '@/core/theme';
import { OPPORTUNITY_TYPES, social, uploadMedia, type OpportunityType } from '@/data/social';
import { deadlineLabel, OPP_COLOR, OPP_ICON } from './OpportunityRow';
import { pickMedia } from './pickMedia';
import { TagInput } from './ProfileForm';
import { shareLink } from './share';
import { Chip, DemoBadge, IconButton, Screen, SectionTitle, UserRow } from './ui';

const openUrl = (url: string) => void WebBrowser.openBrowserAsync(url.startsWith('http') ? url : `https://${url}`).catch(() => Linking.openURL(url));

export function OpportunityScreen() {
  const c = useTheme();
  useLang();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(() => social.opportunity(id), id);
  const [saved, setSaved] = useState<boolean | null>(null);
  const o = data.data;

  const toggleSave = async () => {
    if (!o) return;
    const next = !(saved ?? o.saved);
    setSaved(next);
    try {
      await social.saveOpportunity(o.id, next);
    } catch (e) {
      setSaved(!next);
      showError(e);
    }
  };
  const remove = async () => {
    if (!o || !(await confirm(t('deletePostConfirm'), t('delete'), t('cancel')))) return;
    try {
      await social.deleteOpportunity(o.id);
      router.back();
    } catch (e) {
      showError(e);
    }
  };
  const report = async () => {
    if (!o || !(await confirm(t('reportConfirm'), t('report'), t('cancel')))) return;
    try {
      await social.report('OPPORTUNITY', o.id);
      toast(t('reported'));
    } catch (e) {
      showError(e);
    }
  };

  return (
    <Screen
      title={t('opportunities')}
      scroll={data.status === 'ready'}
      right={o ? <IconButton icon="share-outline" label={t('share')} onPress={() => void shareLink(`/opportunity/${o.id}`, o.title)} /> : undefined}>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' || !o ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <View style={{ gap: 14, paddingTop: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.typeIcon, { backgroundColor: `${OPP_COLOR[o.type]}22` }]}>
              <Icon name={OPP_ICON[o.type]} size={24} color={OPP_COLOR[o.type]} />
            </View>
            <Text style={{ color: OPP_COLOR[o.type], fontFamily: fonts.bold }}>{t(`opp_${o.type}`)}</Text>
            {o.isDemo ? <DemoBadge /> : null}
          </View>
          <Text variant="title" role="heading" aria-level={1}>
            {o.title}
          </Text>
          <View style={{ gap: 6 }}>
            <Meta icon="business-outline" text={o.organization} />
            {o.location || o.remote ? <Meta icon="location-outline" text={[o.location, o.remote ? t('remote') : null].filter(Boolean).join(' · ')} /> : null}
            {o.deadline ? <Meta icon="time-outline" text={`${shortDate(o.deadline)} · ${deadlineLabel(o.deadline)}`} color={c.flame} /> : null}
          </View>
          {o.tags.length ? (
            <View style={styles.chips}>
              {o.tags.map((tag) => (
                <Chip key={tag} label={tag} />
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {o.url ? <Button title={t('applyLink')} icon="open-outline" onPress={() => openUrl(o.url!)} /> : null}
            <Button
              title={(saved ?? o.saved) ? t('savedOpp') : t('saveOpp')}
              variant="secondary"
              icon={(saved ?? o.saved) ? 'bookmark' : 'bookmark-outline'}
              onPress={() => void toggleSave()}
            />
          </View>
          <Text style={{ lineHeight: 25 }}>{o.description}</Text>
          <SectionTitle>{t('postedBy')}</SectionTitle>
          <UserRow user={o.author} />
          {o.mine ? (
            <Button title={t('delete')} variant="ghost" icon="trash-outline" onPress={() => void remove()} />
          ) : (
            <Button title={t('report')} variant="ghost" icon="flag-outline" onPress={() => void report()} />
          )}
        </View>
      )}
    </Screen>
  );
}

function Meta({ icon, text, color }: { icon: 'business-outline' | 'location-outline' | 'time-outline' | 'mail-outline' | 'link-outline'; text: string; color?: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icon name={icon} size={17} color={color ?? c.textMuted} />
      <Text tone="secondary" style={color ? { color } : undefined}>
        {text}
      </Text>
    </View>
  );
}

/** AAAA-MM-JJ ou JJ/MM/AAAA → ISO ; null si invalide. */
function parseDate(s: string): string | null {
  const v = s.trim();
  if (!v) return null;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v;
  const d = new Date(`${iso}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

export function NewOpportunityScreen() {
  useLang();
  const [type, setType] = useState<OpportunityType>('JOB');
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [location, setLocation] = useState('');
  const [remote, setRemote] = useState(false);
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [deadline, setDeadline] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    const iso = parseDate(deadline);
    if (deadline.trim() && !iso) return setError(t('invalidDate'));
    if (title.trim().length < 3 || org.trim().length < 2 || description.trim().length < 10) return setError(t('errFormIncomplete'));
    setBusy(true);
    try {
      const o = await social.createOpportunity({
        type,
        title: title.trim(),
        organization: org.trim(),
        location: location.trim() || undefined,
        remote,
        description: description.trim(),
        url: url.trim() || undefined,
        deadline: iso ?? undefined,
        tags,
      });
      router.replace(`/opportunity/${o.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('postOpportunity')} scroll>
      <View style={{ gap: 14, paddingTop: 6 }}>
        <Text variant="small" tone="secondary">
          {t('oppType')}
        </Text>
        <View style={styles.chips}>
          {OPPORTUNITY_TYPES.map((x) => (
            <Chip key={x} label={t(`opp_${x}`)} icon={OPP_ICON[x]} active={type === x} onPress={() => setType(x)} />
          ))}
        </View>
        <TextField label={t('oppTitle')} value={title} onChangeText={setTitle} maxLength={120} />
        <TextField label={t('oppOrg')} value={org} onChangeText={setOrg} maxLength={100} />
        <TextField label={t('oppLocation')} value={location} onChangeText={setLocation} maxLength={100} />
        <Chip label={t('remote')} icon="globe-outline" active={remote} onPress={() => setRemote((r) => !r)} />
        <TextField
          label={t('oppDescription')}
          labelHint={t('oppDescriptionHint')}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={4000}
          style={{ minHeight: 130, textAlignVertical: 'top' }}
        />
        <TextField label={t('oppUrl')} placeholder="https://" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" maxLength={300} />
        <TextField label={t('oppDeadline')} placeholder="2027-01-31" value={deadline} onChangeText={setDeadline} maxLength={10} />
        <TagInput label={t('oppTags')} value={tags} onChange={setTags} max={8} />
        {error ? (
          <Text tone="alert" variant="small" role="alert">
            {error}
          </Text>
        ) : null}
        <Button title={t('publish')} loading={busy} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}

export function BusinessScreen() {
  const c = useTheme();
  useLang();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(() => social.business(id), id);
  const b = data.data;
  const remove = async () => {
    if (!b || !(await confirm(t('deleteBusiness'), t('delete'), t('cancel')))) return;
    try {
      await social.deleteBusiness(b.id);
      router.back();
    } catch (e) {
      showError(e);
    }
  };
  const report = async () => {
    if (!b || !(await confirm(t('reportConfirm'), t('report'), t('cancel')))) return;
    try {
      await social.report('BUSINESS', b.id);
      toast(t('reported'));
    } catch (e) {
      showError(e);
    }
  };
  return (
    <Screen
      title={t('segBusiness')}
      scroll={data.status === 'ready'}
      right={b ? <IconButton icon="share-outline" label={t('share')} onPress={() => void shareLink(`/business/${b.id}`, b.name)} /> : undefined}>
      {data.status === 'loading' ? (
        <StateView state="loading" />
      ) : data.status === 'error' || !b ? (
        <StateView state="error" error={data.error} onRetry={data.reload} />
      ) : (
        <View style={{ gap: 14, paddingTop: 6 }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            {b.logoUrl ? (
              <Image source={{ uri: mediaSrc(b.logoUrl)! }} style={styles.logo} contentFit="cover" />
            ) : (
              <View style={[styles.logo, { backgroundColor: '#F5B70022', alignItems: 'center', justifyContent: 'center' }]}>
                <Icon name="storefront" size={34} color="#F5B700" />
              </View>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text variant="title" style={{ fontSize: 24 }} role="heading" aria-level={1}>
                  {b.name}
                </Text>
                {b.isDemo ? <DemoBadge /> : null}
              </View>
              <Text tone="muted">{[b.category, b.city].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          <Text variant="bodyStrong" style={{ color: c.primaryLighter }}>
            {b.tagline}
          </Text>
          <Text style={{ lineHeight: 25 }}>{b.description}</Text>
          {b.services.length ? (
            <>
              <SectionTitle>{t('services')}</SectionTitle>
              <View style={styles.chips}>
                {b.services.map((s) => (
                  <Chip key={s} label={s} icon="checkmark" />
                ))}
              </View>
            </>
          ) : null}
          <SectionTitle>{t('contact')}</SectionTitle>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {b.website ? <Button title={t('visitWebsite')} icon="globe-outline" onPress={() => openUrl(b.website!)} /> : null}
            {b.contactEmail ? <Button title={b.contactEmail} variant="secondary" icon="mail-outline" onPress={() => void Linking.openURL(`mailto:${b.contactEmail}`)} /> : null}
          </View>
          <UserRow user={b.owner} />
          {b.mine ? (
            <Button title={t('deleteBusiness')} variant="ghost" icon="trash-outline" onPress={() => void remove()} />
          ) : (
            <Button title={t('report')} variant="ghost" icon="flag-outline" onPress={() => void report()} />
          )}
        </View>
      )}
    </Screen>
  );
}

export function NewBusinessScreen() {
  const c = useTheme();
  useLang();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [services, setServices] = useState<string[]>([]);
  const [city, setCity] = useState('');
  const [website, setWebsite] = useState('');
  const [email, setEmail] = useState('');
  const [logo, setLogo] = useState<{ key: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickLogo = async () => {
    const [f] = await pickMedia({ square: true });
    if (!f) return;
    try {
      const up = await uploadMedia(f);
      setLogo({ key: up.key, url: up.url });
    } catch (e) {
      showError(e);
    }
  };
  const submit = async () => {
    setError(null);
    if (name.trim().length < 2 || category.trim().length < 2 || tagline.trim().length < 5 || description.trim().length < 10) return setError(t('errFormIncomplete'));
    setBusy(true);
    try {
      const b = await social.createBusiness({
        name: name.trim(),
        category: category.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        services,
        city: city.trim() || null,
        website: website.trim() || null,
        contactEmail: email.trim() || null,
        logoKey: logo?.key,
      });
      router.replace(`/business/${b.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title={t('createBusiness')} scroll>
      <View style={{ gap: 14, paddingTop: 6 }}>
        <Pressable onPress={() => void pickLogo()} accessibilityRole="button" style={{ alignSelf: 'center', alignItems: 'center', gap: 6 }}>
          {logo ? (
            <Image source={{ uri: mediaSrc(logo.url)! }} style={styles.logo} />
          ) : (
            <View style={[styles.logo, { backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderStyle: 'dashed' }]}>
              <Icon name="image-outline" size={28} color={c.textMuted} />
            </View>
          )}
          <Text variant="small" tone="primary">
            Logo
          </Text>
        </Pressable>
        <TextField label={t('bizName')} value={name} onChangeText={setName} maxLength={80} />
        <TextField label={t('bizCategory')} placeholder={t('bizCategoryPlaceholder')} value={category} onChangeText={setCategory} maxLength={50} />
        <TextField label={t('bizTagline')} value={tagline} onChangeText={setTagline} maxLength={140} />
        <TextField label={t('bizDescription')} value={description} onChangeText={setDescription} multiline maxLength={3000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
        <TagInput label={t('bizServices')} value={services} onChange={setServices} max={12} />
        <TextField label={t('city')} value={city} onChangeText={setCity} maxLength={60} />
        <TextField label={t('website')} placeholder="https://" value={website} onChangeText={setWebsite} autoCapitalize="none" keyboardType="url" maxLength={200} />
        <TextField label={t('bizEmail')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" maxLength={120} />
        {error ? (
          <Text tone="alert" variant="small" role="alert">
            {error}
          </Text>
        ) : null}
        <Button title={t('publish')} loading={busy} onPress={() => void submit()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  logo: { width: 80, height: 80, borderRadius: radius.card },
});
