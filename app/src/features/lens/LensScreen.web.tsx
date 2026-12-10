/**
 * Lens (PWA) — maquette 04. Caméra réelle (getUserMedia), filtres et effets de visage rendus
 * en direct dans un canvas (engine.ts), photo par toucher, vidéo par appui long, retardateur,
 * flash, format, beauté, galerie, puis éditeur et partage.
 */
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Wordmark } from '@/core/brand/Wordmark';
import { Text } from '@/core/components/Text';
import { showError } from '@/core/errors';
import { toast } from '@/core/toast';
import { fonts } from '@/core/theme';
import { Cropper } from './Cropper';
import { LensEditor } from './Editor';
import { LensRenderer, loadFaceTracker, needsFace, recorderMime, type Layers } from './engine';
import { CATEGORIES, LENSES, type Category, type LensItem } from './filters';
import { realDuration } from './duration';
import { ShareSheet, type LensResult } from './ShareSheet';

type Ratio = 'auto' | '9:16' | '3:4' | '1:1';
const SIZES: Record<Exclude<Ratio, 'auto'>, [number, number]> = { '9:16': [720, 1280], '3:4': [720, 960], '1:1': [720, 720] };
const NEXT_RATIO: Record<Ratio, Ratio> = { auto: '9:16', '9:16': '3:4', '3:4': '1:1', '1:1': 'auto' };

/**
 * Format « Plein » : on garde l'image de la caméra presque entière.
 * Avant, la sortie était toujours en 9:16 : une webcam 16:9 (ordinateur) ou 4:3 (iPhone) était
 * recadrée au centre et le visage apparaissait coupé, trop zoomé. On prend maintenant le format
 * de l'écran seulement si le recadrage reste léger ; sinon, le format de la caméra elle-même.
 */
function autoSize(src: { w: number; h: number } | null, screen: { width: number; height: number }): { size: [number, number]; fill: boolean } {
  const scr = screen.width / Math.max(1, screen.height);
  const cam = src && src.w && src.h ? src.w / src.h : scr;
  const keep = Math.min(cam / scr, scr / cam);
  const fill = keep >= 0.7;
  const a = fill ? scr : cam;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { size: a < 1 ? [even(1280 * a), 1280] : [1280, even(1280 / a)], fill };
}
const TIMERS = [0, 3, 10] as const;
const MAX_VIDEO_SEC = 60;

type Picks = Record<Category, string | null>;

export function LensScreen() {
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const params = useLocalSearchParams<{ for?: string; remix?: string }>();
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [ratio, setRatio] = useState<Ratio>('auto');
  const screen = useWindowDimensions();
  const [srcSize, setSrcSize] = useState<{ w: number; h: number } | null>(null);
  const auto = autoSize(srcSize, screen);
  const [outW, outH] = ratio === 'auto' ? auto.size : SIZES[ratio];
  const fit = ratio === 'auto' && auto.fill ? 'cover' : 'contain';
  const [timer, setTimer] = useState<(typeof TIMERS)[number]>(0);
  const [flash, setFlash] = useState(false);
  const [beauty, setBeauty] = useState(false);
  const [mirror, setMirror] = useState(true);
  const [category, setCategory] = useState<Category>('ar');
  const [picks, setPicks] = useState<Picks>({ filters: null, ar: null, faces: null, mood: null });
  const [search, setSearch] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [mode, setMode] = useState<'photo' | 'video'>('photo');
  const [cameraError, setError] = useState<string | null>(null);
  const [webgl] = useState(() => !!document.createElement('canvas').getContext('webgl'));
  const error = webgl ? cameraError : 'Ton navigateur ne prend pas en charge WebGL : les filtres en direct sont indisponibles. Tu peux importer une photo depuis la galerie.';
  const [faceStatus, setFaceStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [countdown, setCountdown] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [whiteFlash, setWhiteFlash] = useState(false);
  const [edit, setEdit] = useState<{ source: LensResult; imported: boolean; original?: LensResult } | null>(null);
  // Photo de la galerie en attente de recadrage (avant l'éditeur).
  const [crop, setCrop] = useState<LensResult | null>(null);
  const [share, setShare] = useState<LensResult | null>(null);
  const [ring] = useState(() => new Animated.Value(0));

  const host = useRef<HTMLDivElement | null>(null);
  const renderer = useRef<LensRenderer | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const tracker = useRef<Awaited<ReturnType<typeof loadFaceTracker>> | null>(null);
  const rec = useRef<{ r: MediaRecorder; chunks: Blob[]; started: number; audio: MediaStream | null } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const layers: Layers = useMemo(
    () => ({
      filter: picks.filters ? (LENSES.find((l) => l.id === picks.filters) ?? null) : null,
      ar: picks.ar ? (LENSES.find((l) => l.id === picks.ar) ?? null) : null,
      face: picks.faces ? (LENSES.find((l) => l.id === picks.faces) ?? null) : null,
      mood: picks.mood ? (LENSES.find((l) => l.id === picks.mood) ?? null) : null,
      beauty,
    }),
    [picks, beauty],
  );
  const live = useRef({ layers, mirror: true, facing: 'user' as 'user' | 'environment' });
  useEffect(() => {
    live.current = { layers, mirror: mirror && facing === 'user', facing };
  }, [layers, mirror, facing]);

  // Suivi du visage chargé à la demande (premier effet de visage choisi).
  const wantsFace = needsFace(layers);
  const ensureTracker = () => {
    if (tracker.current || faceStatus === 'loading') return;
    setFaceStatus('loading');
    loadFaceTracker().then(
      (t) => {
        tracker.current = t;
        setFaceStatus('ready');
      },
      () => setFaceStatus('error'),
    );
  };

  // Caméra : démarrée quand l'onglet est visible et qu'on n'édite pas, arrêtée sinon.
  const active = focused && !edit;
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let raf = 0;
    const v = document.createElement('video');
    v.playsInline = true;
    v.muted = true;
    v.setAttribute('playsinline', '');
    Object.assign(v.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none', left: '0', top: '0' });
    document.body.appendChild(v);
    video.current = v;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        v.srcObject = s;
        await v.play();
        // Dimensions réelles de la caméra (elles changent quand on tourne le téléphone).
        const readSize = () => v.videoWidth && setSrcSize({ w: v.videoWidth, h: v.videoHeight });
        readSize();
        v.addEventListener('resize', readSize);
        setError(null);
        let lastTs = -1;
        let landmarks: { x: number; y: number }[] | null = null;
        const loop = () => {
          const r = renderer.current;
          if (r && v.readyState >= 2) {
            const now = performance.now();
            const { layers: L, mirror: m } = live.current;
            if (needsFace(L) && tracker.current && now - lastTs > 30) {
              lastTs = now;
              try {
                landmarks = tracker.current.detectForVideo(v, now).faceLandmarks[0] ?? null;
              } catch {
                landmarks = null;
              }
            }
            r.render(v, L, { mirror: m, time: now, landmarks: needsFace(L) ? landmarks : null });
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        const name = (e as { name?: string }).name;
        setError(
          name === 'NotAllowedError'
            ? 'Accès à la caméra refusé. Autorise la caméra pour Ochatly dans les réglages du navigateur.'
            : name === 'NotFoundError'
              ? 'Aucune caméra détectée sur cet appareil.'
              : 'Impossible d’ouvrir la caméra.',
        );
      }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      v.remove();
    };
  }, [active, facing]);

  // Canvas de sortie, au format choisi.
  useEffect(() => {
    if (!webgl) return;
    if (!renderer.current) renderer.current = new LensRenderer(outW, outH);
    else renderer.current.resize(outW, outH);
    const out = renderer.current.out;
    Object.assign(out.style, { width: '100%', height: '100%', objectFit: fit, display: 'block' });
    if (host.current && out.parentElement !== host.current) host.current.appendChild(out);
  }, [outW, outH, fit, edit, webgl]);

  const setTorch = async (on: boolean) => {
    const track = stream.current?.getVideoTracks()[0];
    const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
    if (track && caps.torch) await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {});
  };

  const withCountdown = async () => {
    for (let n = timer; n > 0; n--) {
      setCountdown(n);
      await new Promise((r) => setTimeout(r, 1000));
    }
    setCountdown(0);
  };

  const takePhoto = async () => {
    const r = renderer.current;
    if (!r || error) return;
    await withCountdown();
    if (flash) {
      if (facing === 'user') {
        setWhiteFlash(true);
        await new Promise((res) => setTimeout(res, 180));
      } else {
        await setTorch(true);
        await new Promise((res) => setTimeout(res, 350));
      }
    }
    const blob = await new Promise<Blob | null>((res) => r.out.toBlob(res, 'image/jpeg', 0.92));
    setWhiteFlash(false);
    if (flash && facing === 'environment') void setTorch(false);
    if (!blob) return showError(new Error('Capture impossible'));
    setEdit({ source: { blob, url: URL.createObjectURL(blob), kind: 'photo', width: r.out.width, height: r.out.height }, imported: false });
  };

  const startVideo = async () => {
    const r = renderer.current;
    if (!r || error || rec.current) return;
    await withCountdown();
    let audio: MediaStream | null = null;
    try {
      audio = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      toast('Micro indisponible : vidéo sans son');
    }
    if (flash && facing === 'environment') void setTorch(true);
    const s = r.out.captureStream(30);
    audio?.getAudioTracks().forEach((t) => s.addTrack(t));
    const mime = recorderMime();
    const mr = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.start(250);
    rec.current = { r: mr, chunks, started: Date.now(), audio };
    setRecording(true);
    setRecSec(0);
    ring.setValue(0);
    Animated.timing(ring, { toValue: 1, duration: MAX_VIDEO_SEC * 1000, easing: Easing.linear, useNativeDriver: false }).start();
  };

  const stopVideo = useCallback(async () => {
    const cur = rec.current;
    if (!cur) return;
    rec.current = null;
    ring.stopAnimation();
    await new Promise((res) => {
      cur.r.onstop = res;
      cur.r.stop();
    });
    cur.audio?.getTracks().forEach((t) => t.stop());
    void setTorch(false);
    setRecording(false);
    const durationSec = (Date.now() - cur.started) / 1000;
    if (durationSec < 0.8) return toast('Maintiens le bouton pour filmer');
    const blob = new Blob(cur.chunks, { type: cur.r.mimeType.split(';')[0] || 'video/webm' });
    const r = renderer.current!;
    setEdit({ source: { blob, url: URL.createObjectURL(blob), kind: 'video', width: r.out.width, height: r.out.height, durationSec }, imported: false });
  }, [ring]);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => {
      const cur = rec.current;
      if (!cur) return;
      const s = (Date.now() - cur.started) / 1000;
      setRecSec(s);
      if (s >= MAX_VIDEO_SEC) void stopVideo();
    }, 250);
    return () => clearInterval(id);
  }, [recording, stopVideo]);

  const openGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 1, videoMaxDuration: 180 });
    const a = res.canceled ? null : res.assets[0];
    if (!a) return;
    const file = (a as { file?: File }).file;
    const blob = file ?? (await (await fetch(a.uri)).blob());
    const kind = (a.type ?? (blob.type.startsWith('video') ? 'video' : 'image')) === 'video' ? 'video' : 'photo';
    // Durée lue sur la vidéo elle-même : `a.duration` n'a pas la même unité selon les navigateurs
    // (secondes sur le web, millisecondes sur téléphone) ; une vidéo de 11,9 s devenait 0,0119 s.
    let durationSec: number | undefined;
    let { width, height } = a;
    if (kind === 'video') {
      const v = document.createElement('video');
      v.src = a.uri;
      await new Promise((r) => (v.onloadedmetadata = r));
      width = v.videoWidth;
      height = v.videoHeight;
      durationSec = await realDuration(a.uri);
    }
    const picked: LensResult = { blob, url: a.uri, kind, width: width || 1080, height: height || 1920, durationSec };
    if (kind === 'photo') setCrop(picked);
    else setEdit({ source: picked, imported: true });
  };

  // Déclencheur : toucher = photo, appui long = vidéo (mode Photo) ; en mode Vidéo, toucher démarre/arrête.
  const onPressIn = () => {
    if (mode !== 'photo' || timer) return;
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      void startVideo();
    }, 350);
  };
  const onPressOut = () => {
    if (mode !== 'photo') return;
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
      void takePhoto();
    } else if (rec.current) void stopVideo();
  };
  const onPress = () => {
    if (mode === 'video') void (recording ? stopVideo() : startVideo());
    else if (timer) void takePhoto();
  };

  const toggle = (item: LensItem) => {
    if (item.face || item.warp) ensureTracker();
    setPicks((p) => ({ ...p, [item.category]: p[item.category] === item.id ? null : item.id === 'none' ? null : item.id }));
  };
  const list = search !== null && search.trim() ? LENSES.filter((l) => l.name.toLowerCase().includes(search.trim().toLowerCase())) : LENSES.filter((l) => l.category === category);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (crop && !edit) {
    return (
      <Cropper
        source={crop}
        initialRatio={params.for === 'post' ? '4:5' : '9:16'}
        onCancel={() => setCrop(null)}
        onDone={(r) => setEdit({ source: r, imported: true, original: crop })}
      />
    );
  }

  if (edit) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <LensEditor
          source={edit.source}
          imported={edit.imported}
          onCancel={() => {
            // Retour au recadrage pour une photo importée, sinon à la caméra.
            if (edit.original) setCrop(edit.original);
            setEdit(null);
          }}
          onDone={(r) => {
            setShare(r);
          }}
        />
        <ShareSheet
          result={share}
          initial={params.for}
          remixOf={params.remix}
          onClose={() => {
            setShare(null);
            setEdit(null);
            setCrop(null);
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#0D0A17' }}>
      {createElement('div', { ref: host, style: { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0D0A17' } })}
      {error ? (
        <View style={styles.error}>
          <Mascot size={110} mood="sad" />
          <Text style={{ color: '#fff', textAlign: 'center', fontSize: 16, lineHeight: 22 }}>{error}</Text>
          <Pressable onPress={() => void openGallery()} style={styles.errBtn} accessibilityRole="button">
            <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>Choisir dans la galerie</Text>
          </Pressable>
        </View>
      ) : null}
      {whiteFlash ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }]} /> : null}
      {countdown ? (
        <View style={styles.countdown} pointerEvents="none">
          <Text style={{ color: '#fff', fontSize: 120, fontFamily: fonts.extrabold }}>{countdown}</Text>
        </View>
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={close} style={styles.round} accessibilityRole="button" accessibilityLabel="Fermer">
          <Glyph name="close" size={20} color="#fff" />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Wordmark size={24} color="#fff" />
        </View>
        <Pressable onPress={() => setFlash((f) => !f)} style={[styles.round, flash && { backgroundColor: '#8545EF' }]} accessibilityRole="button" accessibilityLabel={flash ? 'Flash activé' : 'Flash désactivé'}>
          <Glyph name="flash" size={19} color="#fff" />
        </Pressable>
        <Pressable onPress={() => setSettings((s) => !s)} style={styles.round} accessibilityRole="button" accessibilityLabel="Réglages">
          <Glyph name="settings" size={19} color="#fff" />
        </Pressable>
      </View>
      {settings ? (
        <View style={[styles.settings, { top: insets.top + 58 }]}>
          <Pressable onPress={() => setMirror((m) => !m)} style={styles.setRow} accessibilityRole="switch" aria-checked={mirror}>
            <Text style={{ color: '#fff', flex: 1 }}>Effet miroir (caméra avant)</Text>
            <Text style={{ color: mirror ? '#AD75FF' : '#B5ACC4', fontFamily: fonts.semibold }}>{mirror ? 'Oui' : 'Non'}</Text>
          </Pressable>
          <Pressable onPress={() => setMode((m) => (m === 'photo' ? 'video' : 'photo'))} style={styles.setRow} accessibilityRole="button">
            <Text style={{ color: '#fff', flex: 1 }}>Mode du déclencheur</Text>
            <Text style={{ color: '#AD75FF', fontFamily: fonts.semibold }}>{mode === 'photo' ? 'Photo (appui long : vidéo)' : 'Vidéo (toucher pour filmer)'}</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.side, { top: insets.top + 62 }]}>
        <Pressable onPress={() => setTimer((t) => TIMERS[(TIMERS.indexOf(t) + 1) % TIMERS.length])} style={styles.sideBtn} accessibilityRole="button" accessibilityLabel={`Retardateur ${timer ? `${timer} secondes` : 'désactivé'}`}>
          <Glyph name="timer" size={22} color={timer ? '#AD75FF' : '#fff'} />
          <Text style={styles.sideText}>{timer ? `${timer} s` : 'Off'}</Text>
        </Pressable>
        <Pressable onPress={() => setRatio((r) => NEXT_RATIO[r])} style={styles.sideBtn} accessibilityRole="button" accessibilityLabel={`Format ${ratio === 'auto' ? 'plein' : ratio}`}>
          <Glyph name="ratio" size={22} color="#fff" />
          <Text style={styles.sideText}>{ratio === 'auto' ? 'Plein' : ratio}</Text>
        </Pressable>
        <Pressable onPress={() => setBeauty((b) => !b)} style={[styles.sideBtn, beauty && { backgroundColor: '#8545EF' }]} accessibilityRole="switch" aria-checked={beauty} accessibilityLabel="Beauté">
          <Glyph name="beauty" size={22} color="#fff" />
          <Text style={styles.sideText}>Beauté</Text>
        </Pressable>
      </View>

      {recording ? (
        <View style={[styles.recBadge, { top: insets.top + 80 }]}>
          <View style={styles.recDot} />
          <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>
            {Math.floor(recSec / 60)}:{String(Math.floor(recSec % 60)).padStart(2, '0')}
          </Text>
        </View>
      ) : null}

      <View style={styles.bottom}>
        {wantsFace && faceStatus === 'loading' ? <Text style={styles.hint}>Chargement du suivi du visage…</Text> : null}
        {wantsFace && faceStatus === 'error' ? <Text style={styles.hint}>Le suivi du visage n’a pas pu démarrer sur cet appareil.</Text> : null}
        <View style={styles.handle} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
          {CATEGORIES.map((cat) => (
            <Pressable
              key={cat.key}
              onPress={() => {
                setCategory(cat.key);
                setSearch(null);
              }}
              style={[styles.cat, category === cat.key && search === null && { backgroundColor: '#8545EF', borderColor: '#8545EF' }]}
              accessibilityRole="tab"
              aria-selected={category === cat.key}>
              <Text style={{ color: '#fff', fontSize: 13, fontFamily: category === cat.key ? fonts.semibold : fonts.medium }}>{cat.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          {search !== null ? (
            <View style={styles.searchBox}>
              <Glyph name="search" size={20} color="#fff" />
              <TextInput value={search} onChangeText={setSearch} autoFocus placeholder="Chercher un effet" placeholderTextColor="#B5ACC4" style={styles.searchInput as object} onBlur={() => !search && setSearch(null)} />
            </View>
          ) : (
            <Pressable onPress={() => setSearch('')} style={styles.lensItem} accessibilityRole="button" accessibilityLabel="Chercher un effet">
              <Glyph name="search" size={20} color="#fff" />
            </Pressable>
          )}
          {list.map((l) => {
            const on = picks[l.category] === l.id || (l.id === 'none' && !picks.filters);
            return (
              <Pressable key={l.id} onPress={() => toggle(l)} style={[styles.lensItem, on && styles.lensOn]} accessibilityRole="button" aria-selected={on} accessibilityLabel={l.name}>
                <Text style={{ fontSize: 22 }}>{l.icon}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.actions}>
          <Pressable onPress={() => void openGallery()} style={{ alignItems: 'center', gap: 4, width: 76 }} accessibilityRole="button" accessibilityLabel="Galerie">
            <View style={styles.gallery}>
              <Glyph name="image" size={22} color="#fff" />
            </View>
            <Text style={styles.actionText}>Galerie</Text>
          </Pressable>
          <Pressable
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={mode === 'video' ? (recording ? 'Arrêter la vidéo' : 'Filmer') : 'Prendre une photo (maintenir pour filmer)'}
            style={styles.shutterWrap}>
            <Animated.View style={[styles.shutterRing, recording && { borderColor: '#FF5C7A', transform: [{ scale: 1.12 }] }]} />
            <View style={[styles.shutter, recording && { backgroundColor: '#FF5C7A', width: 44, height: 44, borderRadius: 14 }, mode === 'video' && !recording && { backgroundColor: '#FF5C7A' }]} />
            {recording ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.progress, { width: ring.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
              />
            ) : null}
          </Pressable>
          <Pressable onPress={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} style={{ alignItems: 'center', gap: 4, width: 76 }} accessibilityRole="button" accessibilityLabel="Retourner la caméra">
            <View style={styles.flip}>
              <Glyph name="flip" size={22} color="#fff" />
            </View>
            <Text style={styles.actionText}>Retourner</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(30,22,45,0.65)', alignItems: 'center', justifyContent: 'center' },
  settings: { position: 'absolute', right: 16, width: 300, backgroundColor: 'rgba(23,19,34,0.96)', borderRadius: 18, padding: 6, borderWidth: 1, borderColor: '#2E2742' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  side: { position: 'absolute', right: 10, gap: 10 },
  sideBtn: { width: 48, paddingVertical: 7, borderRadius: 14, backgroundColor: 'rgba(30,22,45,0.65)', alignItems: 'center', gap: 4 },
  sideText: { color: '#fff', fontSize: 11 },
  recBadge: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF5C7A' },
  error: { position: 'absolute', left: 30, right: 30, top: '28%', alignItems: 'center', gap: 14 },
  errBtn: { backgroundColor: '#8545EF', paddingHorizontal: 20, height: 46, borderRadius: 23, justifyContent: 'center' },
  countdown: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: 14, paddingTop: 28, gap: 8, backgroundImage: 'linear-gradient(to bottom, rgba(13,10,23,0), rgba(13,10,23,0.85) 45%)' } as object,
  hint: { color: '#fff', alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, fontSize: 13 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  cats: { gap: 8, paddingHorizontal: 16, marginHorizontal: 'auto' } as object,
  cat: { paddingHorizontal: 14, height: 30, borderRadius: 15, backgroundColor: 'rgba(40,32,60,0.75)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', justifyContent: 'center' },
  carousel: { gap: 10, paddingHorizontal: 16, alignItems: 'center' },
  lensItem: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(40,32,60,0.8)', borderWidth: 1.5, borderColor: 'rgba(173,117,255,0.45)', alignItems: 'center', justifyContent: 'center' },
  lensOn: { width: 54, height: 54, borderRadius: 27, borderWidth: 3, borderColor: '#AD75FF', backgroundColor: 'rgba(60,40,100,0.9)' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 16, backgroundColor: 'rgba(40,32,60,0.9)', width: 220 },
  searchInput: { flex: 1, color: '#fff', fontSize: 16, outlineStyle: 'none' } as object,
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 10 },
  gallery: { width: 46, height: 46, borderRadius: 12, borderWidth: 2, borderColor: '#fff', backgroundColor: 'rgba(60,45,90,0.7)', alignItems: 'center', justifyContent: 'center' },
  flip: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(40,32,60,0.8)', alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#fff', fontSize: 12 },
  shutterWrap: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  shutterRing: { position: 'absolute', width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', boxShadow: '0 0 30px rgba(133,69,239,.7)' } as object,
  shutter: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#9A5CFF' },
  progress: { position: 'absolute', bottom: 0, left: 0, height: 4, borderRadius: 2, backgroundColor: '#FF5C7A' },
});
