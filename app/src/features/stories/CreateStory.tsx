import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, PanResponder, Pressable, StyleSheet, TextInput, View, type LayoutRectangle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { showError } from '@/core/errors';
import { Button } from '@/core/components/Button';
import { Icon } from '@/core/components/Icon';
import { Winker } from '@/core/components/Mascot';
import { Text } from '@/core/components/Text';
import { t, useLang } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { repos } from '@/data';
import type { StoryAudience, StoryText } from '@/data/models';
import { TextBadge } from './StoryTextLayer';

const COLORS = ['#FFFFFF', '#8545EF', '#FF5C7A', '#3DD9A0', '#FF8A3D', '#F3EEE4', '#15102B'];

type Media = { uri: string; width: number; height: number };

/** Création : caméra ou galerie → texte à placer → public (tout le monde / amis proches) → publier. */
export function CreateStoryScreen() {
  const c = useTheme();
  useLang();
  const [media, setMedia] = useState<Media | null>(null);
  const [text, setText] = useState<StoryText | null>(null);
  const [editing, setEditing] = useState(false);
  const [audience, setAudience] = useState<StoryAudience>('everyone');
  const [publishing, setPublishing] = useState(false);
  const frame = useRef<LayoutRectangle>({ x: 0, y: 0, width: 1, height: 1 });
  const start = useRef({ x: 0.5, y: 0.5 });
  const textRef = useRef<StoryText | null>(null);
  useEffect(() => {
    textRef.current = text;
  }, [text]);

  // Déplacement du texte au doigt (coordonnées relatives à l'image).
  // Les gestionnaires ne lisent les refs que pendant le geste, jamais pendant le rendu.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // On garde le geste jusqu'au bout (sinon un parent peut le reprendre en cours de route).
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start.current = { x: textRef.current?.x ?? 0.5, y: textRef.current?.y ?? 0.5 };
      },
      onPanResponderMove: (_e, g) => {
        const f = frame.current;
        setText((tx) =>
          tx
            ? {
                ...tx,
                x: Math.min(0.9, Math.max(0.1, start.current.x + g.dx / f.width)),
                y: Math.min(0.88, Math.max(0.08, start.current.y + g.dy / f.height)),
              }
            : tx,
        );
      },
      onPanResponderRelease: (_e, g) => {
        // Un simple toucher (sans glisser) rouvre l'édition du texte.
        if (Math.abs(g.dx) < 4 && Math.abs(g.dy) < 4) setEditing(true);
      },
    }),
  );

  const pick = async (source: 'camera' | 'gallery') => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [9, 16] };
    if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return;
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = res.canceled ? null : res.assets[0];
    if (a) setMedia({ uri: a.uri, width: a.width || 720, height: a.height || 1280 });
  };

  const publish = async () => {
    if (!media) return;
    setPublishing(true);
    try {
      const clean = text && text.value.trim() ? { ...text, value: text.value.trim() } : null;
      await repos.stories.publish({ media, text: clean, audience });
      router.back();
    } catch (e) {
      showError(e);
    } finally {
      setPublishing(false);
    }
  };

  if (!media) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={styles.pickTop}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')} style={styles.iconBtn}>
            <Icon name="close" size={28} color={c.text} />
          </Pressable>
          <Text variant="heading">{t('createStory')}</Text>
          <View style={styles.iconBtn} />
        </View>
        <View style={styles.pickBody}>
          <Winker size={150} winkAt={500} />
          <Text variant="title" style={{ textAlign: 'center' }}>
            {t('chooseSource')}
          </Text>
          <Text variant="callout" tone="secondary" style={{ textAlign: 'center' }}>
            {t('addToStoryBody')}
          </Text>
          <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 12 }}>
            <Button title={t('camera')} icon="camera-outline" onPress={() => void pick('camera')} />
            <Button title={t('gallery')} icon="images-outline" variant="secondary" onPress={() => void pick('gallery')} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => (frame.current = e.nativeEvent.layout)}>
        <Image source={{ uri: media.uri }} contentFit="cover" style={StyleSheet.absoluteFill} />
        {text && !editing && text.value.trim() ? (
          <View
            {...pan.panHandlers}
            accessibilityHint={t('dragHint')}
            style={{ position: 'absolute', left: 0, right: 0, top: `${text.y * 100}%`, alignItems: 'center' }}>
            <TextBadge text={text} />
          </View>
        ) : null}
      </View>

      <SafeAreaView style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={styles.editTop} pointerEvents="box-none">
          <Pressable onPress={() => setMedia(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('back')} style={styles.roundDark}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => {
              setText((tx) => tx ?? { value: '', x: 0.5, y: 0.45, color: '#FFFFFF', background: true });
              setEditing(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('addText')}
            style={styles.roundDark}>
            <Text style={{ color: '#fff', fontFamily: fonts.extrabold, fontSize: 18 }}>Aa</Text>
          </Pressable>
        </View>

        {editing && text ? (
          <View style={styles.editor}>
            <TextInput
              autoFocus
              value={text.value}
              onChangeText={(value) => setText({ ...text, value })}
              placeholder={t('textPlaceholder')}
              placeholderTextColor="#FFFFFF99"
              multiline
              maxLength={120}
              style={[styles.editorInput, { color: text.color }]}
            />
            <View style={styles.swatches}>
              <Pressable
                onPress={() => setText({ ...text, background: !text.background })}
                accessibilityRole="switch"
                aria-checked={text.background}
                style={[styles.swatch, { backgroundColor: text.background ? '#fff' : 'transparent', borderColor: '#fff' }]}>
                <Text style={{ color: text.background ? '#000' : '#fff', fontFamily: fonts.bold }}>A</Text>
              </Pressable>
              {COLORS.map((col) => (
                <Pressable
                  key={col}
                  onPress={() => setText({ ...text, color: col })}
                  accessibilityRole="radio"
                  aria-checked={text.color === col}
                  accessibilityLabel={col}
                  style={[styles.swatch, { backgroundColor: col, borderColor: text.color === col ? '#fff' : '#FFFFFF55', borderWidth: text.color === col ? 3 : 1.5 }]}
                />
              ))}
            </View>
            <Button
              title={t('done')}
              onPress={() => {
                Keyboard.dismiss();
                setEditing(false);
              }}
              style={{ alignSelf: 'center', minWidth: 140 }}
            />
          </View>
        ) : (
          <View style={{ flex: 1 }} pointerEvents="none">
            {text?.value.trim() ? (
              <Text style={styles.hint}>{t('dragHint')}</Text>
            ) : null}
          </View>
        )}

        {!editing ? (
          <View style={styles.bottom}>
            <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 13 }}>{t('audience')}</Text>
            <View style={styles.audience} accessibilityRole="radiogroup">
              {(['everyone', 'close'] as const).map((a) => {
                const on = audience === a;
                const col = a === 'close' ? c.online : c.primary;
                return (
                  <Pressable
                    key={a}
                    onPress={() => setAudience(a)}
                    accessibilityRole="radio"
                    aria-checked={on}
                    style={[styles.audienceItem, { backgroundColor: on ? col : '#00000066', borderColor: on ? col : '#FFFFFF55' }]}>
                    <Icon name={a === 'close' ? 'star' : 'earth-outline'} size={16} color={on && a === 'close' ? '#0D0A17' : '#fff'} />
                    <Text style={{ color: on && a === 'close' ? '#0D0A17' : '#fff', fontFamily: fonts.bold, fontSize: 14 }}>
                      {a === 'close' ? t('audienceClose') : t('audienceEveryone')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Button title={t('publish')} icon="send" onPress={() => void publish()} loading={publishing} />
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  pickTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  pickBody: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  editTop: { flexDirection: 'row', justifyContent: 'space-between', padding: 12 },
  roundDark: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#00000066', alignItems: 'center', justifyContent: 'center' },
  editor: { flex: 1, justifyContent: 'center', gap: 18, paddingHorizontal: 20, backgroundColor: '#00000088' },
  editorInput: { fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 34, textAlign: 'center', minHeight: 60, outlineStyle: 'none' } as never,
  swatches: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  hint: { color: '#FFFFFFCC', textAlign: 'center', marginTop: 8, fontFamily: fonts.medium, fontSize: 12 },
  bottom: { padding: 16, gap: 10, backgroundColor: '#00000055' },
  audience: { flexDirection: 'row', gap: 10 },
  audienceItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: radius.pill, borderWidth: 1.5 },
});
