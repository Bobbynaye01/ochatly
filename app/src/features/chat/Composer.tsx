import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glyph, type GlyphName } from '@/core/brand/icons';
import { Icon } from '@/core/components/Icon';
import { Text } from '@/core/components/Text';
import { t } from '@/core/i18n';
import { blueShadow, fonts, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { MentionSuggestion, Message, OutgoingMessage } from '@/data/models';
import { downsample, Waveform } from './Waveform';

// Vocal léger (données mobiles) : préréglage basse qualité + niveau sonore pour l'onde.
const VOICE_OPTIONS = { ...RecordingPresets.LOW_QUALITY, isMeteringEnabled: true };
const MAX_VOICE_SEC = 120;

type Draft = Omit<OutgoingMessage, 'clientId'>;

/** Mot en cours de saisie qui commence par « @ » (en fin de texte). */
const mentionQuery = (text: string) => /(?:^|\s)@([A-Za-z0-9._-]*)$/.exec(text)?.[1] ?? null;

export function Composer({
  conversationId,
  replyTo,
  onCancelReply,
  onSend,
}: {
  conversationId: string;
  replyTo: Message | null;
  onCancelReply: () => void;
  onSend: (draft: Draft) => void;
}) {
  const [ephemeral, setEphemeral] = useState<number | null>(null);
  const [panel, setPanel] = useState<'none' | 'emoji' | 'attach'>('none');
  const send = (d: Draft) => onSend(ephemeral ? { ...d, ephemeralSec: ephemeral } : d);
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const rec = useAudioRecorderState(recorder, 100);
  const levels = useRef<number[]>([]);
  const [recording, setRecording] = useState(false);
  const [bars, setBars] = useState<number[]>([]);
  const [suggestions, setSuggestions] = useState<MentionSuggestion[]>([]);
  const [lockedHint, setLockedHint] = useState(false);
  const query = mentionQuery(text);

  // Suggestions « @alias » pendant la saisie.
  useEffect(() => {
    if (query === null) return;
    let alive = true;
    repos.communities.mentionSuggestions(conversationId, query).then(
        (r) => alive && setSuggestions(r),
        () => alive && setSuggestions([]),
      );
    return () => {
      alive = false;
    };
  }, [conversationId, query]);
  const showSuggestions = query !== null && suggestions.length > 0;

  const insertMention = (s: MentionSuggestion) => {
    if (!s.allowed) return setLockedHint(true);
    setText((v) => v.replace(/@([A-Za-z0-9._-]*)$/, `@${s.alias} `));
    setSuggestions([]);
  };

  // Niveau sonore (dB, environ -60 à 0) → hauteur des barres pendant l'enregistrement.
  useEffect(() => {
    if (!recording || rec.metering === undefined) return;
    levels.current.push(Math.max(0, (rec.metering + 60) / 60));
    setBars(downsample(levels.current.slice(-60), 28));
  }, [recording, rec.metering, rec.durationMillis]);

  const seconds = Math.floor(rec.durationMillis / 1000);
  useEffect(() => {
    if (recording && seconds >= MAX_VOICE_SEC) void stop(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, seconds]);

  const start = async () => {
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) return Alert.alert(t('micDenied'));
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    levels.current = [];
    setBars([]);
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  };

  async function stop(keep: boolean) {
    const durationSec = Math.max(1, Math.round(rec.durationMillis / 1000));
    await recorder.stop();
    setRecording(false);
    await setAudioModeAsync({ allowsRecording: false });
    if (keep && recorder.uri) {
      const waveform = Platform.OS === 'web' ? await webWaveform(recorder.uri).catch(() => downsample(levels.current)) : downsample(levels.current);
      send({ kind: 'voice', voice: { uri: recorder.uri, durationSec, waveform } });
    }
  }

  const pickMedia = async (source: 'camera' | 'gallery') => {
    setPanel('none');
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.7, videoMaxDuration: 60 };
    if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return;
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = res.canceled ? null : res.assets[0];
    if (!a) return;
    const dims = { uri: a.uri, width: a.width || 1, height: a.height || 1 };
    const file = (a as { file?: Blob }).file;
    if (a.type === 'video') send({ kind: 'video', body: text.trim() || undefined, video: dims, file });
    else send({ kind: 'photo', body: text.trim() || undefined, photo: dims, file });
    setText('');
  };

  // « … écrit » : signalé au plus toutes les 3 s pendant la frappe, arrêté après 4 s sans frappe.
  const typingSince = useRef(0);
  useEffect(() => {
    const stop = () => {
      if (!typingSince.current) return;
      typingSince.current = 0;
      repos.chats.typing(conversationId, false);
    };
    if (!text.trim()) return stop();
    if (Date.now() - typingSince.current > 3000) {
      typingSince.current = Date.now();
      repos.chats.typing(conversationId, true);
    }
    const timer = setTimeout(stop, 4000);
    return () => clearTimeout(timer);
  }, [text, conversationId]);
  useEffect(
    () => () => {
      if (typingSince.current) repos.chats.typing(conversationId, false);
    },
    [conversationId],
  );

  const sendText = () => {
    const body = text.trim();
    if (!body) return;
    send({ kind: 'text', body });
    setText('');
    setPanel('none');
  };

  const mm = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <View style={[styles.wrap, { backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 12) }]}>
      {showSuggestions ? (
        <View style={[styles.suggestions, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="menu">
          {suggestions.map((sg) => (
            <Pressable
              key={sg.alias}
              onPress={() => insertMention(sg)}
              accessibilityRole="menuitem"
              accessibilityState={{ disabled: !sg.allowed }}
              style={({ pressed }) => [styles.suggestion, pressed && { backgroundColor: c.bar }, !sg.allowed && { opacity: 0.55 }]}>
              <View style={[styles.at, { backgroundColor: `${c.primary}26` }]}>
                <Icon name={sg.allowed ? 'at' : 'lock-closed'} size={16} color={c.primaryLighter} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" style={{ color: c.primaryLighter }}>
                  @{sg.alias}
                </Text>
                <Text variant="tiny" tone="muted" numberOfLines={1}>
                  {sg.name} · {sg.allowed ? t('mentionNotifies', { n: sg.memberCount }) : t('mentionLocked')}
                </Text>
              </View>
            </Pressable>
          ))}
          {lockedHint ? (
            <Text variant="tiny" tone="alert" style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              {t('mentionLocked')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {replyTo ? (
        <View style={[styles.reply, { backgroundColor: c.surface, borderStartColor: c.primary }]}>
          <View style={{ flex: 1 }}>
            <Text variant="tiny" tone="primary" style={{ fontFamily: fonts.bold }}>
              {t('replyingTo', { name: replyTo.senderName })}
            </Text>
            <Text variant="small" tone="secondary" numberOfLines={1}>
              {replyTo.body ?? (replyTo.kind === 'photo' ? t('photo') : t('voiceMessage'))}
            </Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('cancel')}>
            <Icon name="close" size={20} color={c.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {ephemeral ? (
        <Pressable onPress={() => setEphemeral(null)} accessibilityRole="button" style={[styles.ephemeral, { backgroundColor: `${c.primary}26`, borderColor: `${c.primary}66` }]}>
          <Glyph name="hourglass" size={15} color={c.primaryLighter} weight={2} />
          <Text style={{ color: c.primaryLighter, fontFamily: fonts.medium, fontSize: 13, flex: 1 }}>
            Mode éphémère : effacé {EPHEMERAL.find((x) => x.sec === ephemeral)?.label} après l’envoi
          </Text>
          <Glyph name="close" size={14} color={c.primaryLighter} />
        </Pressable>
      ) : null}
      {panel === 'emoji' ? (
        <View style={[styles.panel, { backgroundColor: c.bg2, borderColor: c.border }]}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setText((v) => v + e)} accessibilityLabel={e} style={styles.emojiKey}>
              <Text style={{ fontSize: 26, lineHeight: 32 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {panel === 'attach' ? (
        <View style={[styles.panel, { backgroundColor: c.bg2, borderColor: c.border, justifyContent: 'space-around' }]}>
          <AttachItem icon="image" label="Galerie" color="#8545EF" onPress={() => void pickMedia('gallery')} />
          {Platform.OS !== 'web' ? <AttachItem icon="camera" label="Caméra" color="#FF6FA8" onPress={() => void pickMedia('camera')} /> : null}
          {EPHEMERAL.map((x) => (
            <AttachItem
              key={x.sec}
              icon="hourglass"
              label={`Éphémère ${x.label}`}
              color={ephemeral === x.sec ? '#AD75FF' : '#6A2FD0'}
              onPress={() => {
                setEphemeral(ephemeral === x.sec ? null : x.sec);
                setPanel('none');
              }}
            />
          ))}
        </View>
      ) : null}

      {recording ? (
        <View style={styles.row}>
          <Pressable onPress={() => void stop(false)} accessibilityRole="button" accessibilityLabel="Annuler l’enregistrement" style={[styles.side, { borderColor: c.border, backgroundColor: c.bg2 }]}>
            <Glyph name="trash" size={20} color={c.alert} />
          </Pressable>
          <View style={[styles.field, styles.recordField, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={[styles.dot, { backgroundColor: c.alert }]} />
            <Text style={{ fontFamily: fonts.semibold, minWidth: 40, fontSize: 16 }} accessibilityLiveRegion="polite">
              {mm}
            </Text>
            <Waveform bars={bars.length ? bars : Array.from({ length: 28 }, () => 0.15)} color={c.primaryLight} played={c.primaryLight} height={26} />
          </View>
          <Pressable onPress={() => void stop(true)} accessibilityRole="button" accessibilityLabel="Envoyer le vocal" style={[styles.send, { backgroundColor: c.primary }, blueShadow(0.7)]}>
            <Glyph name="send" size={20} color="#fff" weight={2} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.row}>
          <Pressable
            onPress={() => setPanel((p) => (p === 'attach' ? 'none' : 'attach'))}
            accessibilityRole="button"
            accessibilityLabel="Ajouter du contenu"
            style={[styles.side, { borderColor: c.border, backgroundColor: c.bg2 }]}>
            <Glyph name={panel === 'attach' ? 'close' : 'plus'} size={22} color={c.text} weight={2} />
          </Pressable>
          <View style={[styles.field, styles.fieldRow, { backgroundColor: c.surface, borderColor: c.border }]}>
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v);
                setLockedHint(false);
              }}
              onFocus={() => setPanel('none')}
              placeholder="Envoyer un message"
              placeholderTextColor={c.textMuted}
              selectionColor={c.primary}
              multiline
              maxLength={4000}
              accessibilityLabel="Message"
              onKeyPress={(e) => {
                // Web : Entrée envoie, Maj+Entrée va à la ligne.
                const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                  (e as unknown as { preventDefault(): void }).preventDefault();
                  sendText();
                }
              }}
              style={[styles.input, { color: c.text }]}
            />
            <Pressable onPress={() => setPanel((p) => (p === 'emoji' ? 'none' : 'emoji'))} accessibilityRole="button" accessibilityLabel="Emojis" hitSlop={6} style={styles.inlineBtn}>
              <Glyph name="emoji" size={22} color={c.textSecondary} />
            </Pressable>
            <Pressable onPress={() => void pickMedia('gallery')} accessibilityRole="button" accessibilityLabel="Pièce jointe" hitSlop={6} style={styles.inlineBtn}>
              <Glyph name="clip" size={21} color={c.textSecondary} />
            </Pressable>
          </View>
          {text.trim() ? (
            <Pressable onPress={sendText} accessibilityRole="button" accessibilityLabel="Envoyer" style={[styles.send, { backgroundColor: c.primary }, blueShadow(0.7)]}>
              <Glyph name="send" size={20} color="#fff" weight={2} />
            </Pressable>
          ) : (
            <Pressable onPress={() => void start()} accessibilityRole="button" accessibilityLabel="Enregistrer un message vocal" style={[styles.send, { backgroundColor: c.primary }, blueShadow(0.7)]}>
              <Glyph name="mic" size={22} color="#fff" weight={2} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const EMOJIS = ['😀', '😂', '😍', '🥰', '😎', '😭', '😅', '🤔', '👍', '👌', '🙏', '🔥', '❤️', '✨', '🎉', '🚀', '😴', '🤩', '😡', '👀'];
const EPHEMERAL = [
  { sec: 60, label: '1 min' },
  { sec: 3600, label: '1 h' },
  { sec: 86400, label: '24 h' },
];

function AttachItem({ icon, label, color, onPress }: { icon: GlyphName; label: string; color: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ alignItems: 'center', gap: 6, width: 72 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name={icon} size={24} color="#fff" weight={2} />
      </View>
      <Text style={{ color: c.textSecondary, fontSize: 12, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

/** Web : forme d'onde réelle du vocal enregistré (niveau moyen de 36 tranches). */
async function webWaveform(uri: string): Promise<number[]> {
  const buf = await (await fetch(uri)).arrayBuffer();
  const Ctx = (globalThis as unknown as { AudioContext: typeof AudioContext }).AudioContext;
  const ctx = new Ctx();
  try {
    const audio = await ctx.decodeAudioData(buf);
    const data = audio.getChannelData(0);
    const n = 36;
    const size = Math.floor(data.length / n) || 1;
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j++) sum += data[j] * data[j];
      out.push(Math.sqrt(sum / size));
    }
    const max = Math.max(...out, 0.0001);
    return out.map((v) => Math.round(Math.max(0.12, v / max) * 100) / 100);
  } finally {
    void ctx.close();
  }
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 10, paddingTop: 8, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  side: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  field: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 21, borderWidth: 1 },
  fieldRow: { flexDirection: 'row', alignItems: 'flex-end', paddingRight: 4 },
  input: { flex: 1, minWidth: 0, maxHeight: 120, paddingLeft: 14, paddingRight: 4, paddingTop: 10, paddingBottom: 10, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, outlineStyle: 'none' } as never,
  inlineBtn: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  recordField: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: -1 },
  panel: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 22, borderWidth: 1, padding: 10, gap: 4 },
  emojiKey: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ephemeral: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  suggestions: { borderRadius: 16, borderWidth: 1, overflow: 'hidden', paddingVertical: 4 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 52 },
  at: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  reply: { flexDirection: 'row', alignItems: 'center', gap: 10, borderStartWidth: 3, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
});
