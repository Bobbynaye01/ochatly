/**
 * Éditeur Lens (web) : texte, autocollants, dessin, filtres (pour un média importé), découpe vidéo.
 * L'export redessine tout dans un canvas : le fichier final contient les ajouts.
 */
import { createElement, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph, type GlyphName } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { showError } from '@/core/errors';
import { fonts } from '@/core/theme';
import { realDuration } from './duration';
import { LensRenderer, recorderMime, type Layers } from './engine';
import { LENSES } from './filters';
import type { LensResult } from './ShareSheet';

type Item = { id: number; kind: 'text' | 'sticker'; value: string; color: string; bg: boolean; x: number; y: number; size: number };
type Tool = null | 'text' | 'stickers' | 'draw' | 'filters' | 'trim' | 'music';

const COLORS = ['#FFFFFF', '#000000', '#AD75FF', '#FF5C7A', '#FFC24B', '#4CD98A', '#36C2FF'];
const STICKERS = ['😂', '😍', '🔥', '💜', '✨', '🎉', '😎', '🥹', '👑', '🌸', '🦋', '⭐', '📍', '🎵', '☕', '🌙', '💯', '🙏', '👀', '🫶'];
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

/** Geste en cours, par élément déplacé. */
const gestures = new WeakMap<HTMLElement, { x0: number; y0: number; px: number; py: number; moved: boolean }>();

/** Un ajout déplaçable (texte ou autocollant), position en fractions du cadre. Gestes : pointeur (souris ou doigt). */
function Draggable({ item, box, onMove, onPress }: { item: Item; box: { w: number; h: number }; onMove: (x: number, y: number) => void; onPress: () => void }) {
  const fs = item.size * box.w;
  return createElement(
    'div',
    {
      onPointerDown: (e: PointerEvent & { currentTarget: HTMLElement }) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        gestures.set(e.currentTarget, { x0: item.x, y0: item.y, px: e.clientX, py: e.clientY, moved: false });
      },
      onPointerMove: (e: PointerEvent & { currentTarget: HTMLElement }) => {
        const d = gestures.get(e.currentTarget);
        if (!d) return;
        const dx = e.clientX - d.px;
        const dy = e.clientY - d.py;
        if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
        onMove(Math.min(0.98, Math.max(0.02, d.x0 + dx / box.w)), Math.min(0.98, Math.max(0.02, d.y0 + dy / box.h)));
      },
      onPointerUp: (e: PointerEvent & { currentTarget: HTMLElement }) => {
        const d = gestures.get(e.currentTarget);
        gestures.delete(e.currentTarget);
        if (d && !d.moved) onPress();
      },
      style: {
        position: 'absolute',
        left: item.x * box.w,
        top: item.y * box.h,
        transform: 'translate(-50%, -50%)',
        cursor: 'grab',
        touchAction: 'none',
        userSelect: 'none',
        whiteSpace: 'pre',
        fontSize: fs,
        lineHeight: `${fs * 1.25}px`,
        color: item.color,
        fontFamily: item.kind === 'text' ? 'Inter, system-ui, sans-serif' : EMOJI_FONT,
        fontWeight: item.kind === 'text' ? 700 : 400,
        background: item.bg ? 'rgba(0,0,0,0.55)' : 'transparent',
        padding: item.bg ? `0 ${fs * 0.35}px` : 0,
        borderRadius: fs * 0.3,
      },
    },
    item.value,
  );
}

export function LensEditor({ source, imported, onCancel, onDone }: { source: LensResult; imported: boolean; onCancel: () => void; onDone: (r: LensResult) => void }) {
  const [tool, setTool] = useState<Tool>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [color, setColor] = useState('#FFFFFF');
  const [filter, setFilter] = useState('none');
  const [trim, setTrim] = useState<[number, number]>([0, source.durationSec ?? 0]);
  // Durée mesurée ici si l'import n'a pas pu la lire (WebM sans durée, caméra encore active à l'import).
  const [measured, setMeasured] = useState<number | undefined>(undefined);
  const durationSec = source.durationSec ?? measured;
  useEffect(() => {
    if (source.kind !== 'video' || source.durationSec) return;
    let live = true;
    void realDuration(source.url).then((d) => {
      if (!live || !d) return;
      setMeasured(d);
      setTrim([0, d]);
    });
    return () => {
      live = false;
    };
  }, [source]);
  const [busy, setBusy] = useState<string | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [drawEl, setDrawEl] = useState<HTMLCanvasElement | null>(null);
  const [previewEl, setPreviewEl] = useState<HTMLCanvasElement | null>(null);
  const [mediaEl, setMediaEl] = useState<HTMLImageElement | HTMLVideoElement | null>(null);
  const [drawn, setDrawn] = useState(false);
  const nextId = useRef(1);

  const aspect = source.width / source.height;
  const box = stage.w && stage.h ? (stage.w / stage.h > aspect ? { w: stage.h * aspect, h: stage.h } : { w: stage.w, h: stage.w / aspect }) : { w: 0, h: 0 };
  const lens = LENSES.find((l) => l.id === filter);
  const layers: Layers = { filter: lens?.category === 'filters' && lens.id !== 'none' ? lens : null, ar: null, face: null, mood: null, beauty: false };
  const hasFilter = !!layers.filter;

  // Aperçu filtré (média importé) : rendu continu dans un canvas.
  useEffect(() => {
    if (!hasFilter || !previewEl) return;
    const media = mediaEl;
    if (!media) return;
    const W = Math.min(1080, source.width);
    const H = Math.round(W / aspect);
    const r = new LensRenderer(W, H);
    const ctx = previewEl.getContext('2d')!;
    let raf = 0;
    const loop = () => {
      r.render(media, layers, { mirror: false, time: performance.now() });
      ctx.drawImage(r.out, 0, 0);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, hasFilter, previewEl, mediaEl]);

  // Dessin à main levée sur un canvas posé sur le média.
  useEffect(() => {
    const cv = drawEl;
    if (!cv || !box.w || tool !== 'draw') return;
    const ctx = cv.getContext('2d')!;
    let down = false;
    const pos = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
    };
    const onDown = (e: PointerEvent) => {
      down = true;
      const p = pos(e);
      ctx.strokeStyle = color;
      ctx.lineWidth = cv.width * 0.012;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      cv.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      setDrawn(true);
    };
    const onUp = () => (down = false);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    return () => {
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
    };
  }, [tool, color, box.w, box.h, drawEl]);

  const addText = () => {
    const id = nextId.current++;
    setItems((xs) => [...xs, { id, kind: 'text', value: 'Texte', color, bg: true, x: 0.5, y: 0.4, size: 0.07 }]);
    setEditing(id);
    setTool('text');
  };
  const addSticker = (e: string) => {
    setItems((xs) => [...xs, { id: nextId.current++, kind: 'sticker', value: e, color: '#fff', bg: false, x: 0.5, y: 0.5, size: 0.16 }]);
    setTool(null);
  };
  const update = (id: number, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  /** Dessine textes, autocollants et dessin sur un canvas de sortie W×H. */
  const drawOverlays = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
    if (drawEl && drawn) ctx.drawImage(drawEl, 0, 0, W, H);
    for (const it of items) {
      const fs = it.size * W;
      ctx.save();
      ctx.font = it.kind === 'text' ? `700 ${fs}px Inter, system-ui, sans-serif` : `${fs}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const x = it.x * W;
      const y = it.y * H;
      if (it.bg) {
        const m = ctx.measureText(it.value);
        const pw = m.width + fs * 0.7;
        const ph = fs * 1.25;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath();
        ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, fs * 0.3);
        ctx.fill();
      }
      ctx.fillStyle = it.color;
      ctx.fillText(it.value, x, y);
      ctx.restore();
    }
  };

  const exportPhoto = async (): Promise<LensResult> => {
    const img = mediaEl as HTMLImageElement;
    const scale = Math.min(1, 1440 / Math.max(source.width, source.height));
    const W = Math.round(source.width * scale);
    const H = Math.round(source.height * scale);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d')!;
    if (hasFilter) {
      const r = new LensRenderer(W, H);
      r.render(img, layers, { mirror: false, time: 0 });
      ctx.drawImage(r.out, 0, 0);
    } else ctx.drawImage(img, 0, 0, W, H);
    drawOverlays(ctx, W, H);
    const blob = await new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('EXPORT'))), 'image/jpeg', 0.92));
    return { blob, url: URL.createObjectURL(blob), kind: 'photo', width: W, height: H };
  };

  const exportVideo = async (): Promise<LensResult> => {
    const dur = durationSec ?? 0;
    const [a, b] = trim;
    if (!items.length && !drawn && !hasFilter && a <= 0.05 && b >= dur - 0.05) return { ...source, durationSec };
    const v = document.createElement('video');
    v.src = source.url;
    v.playsInline = true;
    v.crossOrigin = 'anonymous';
    await new Promise((res) => (v.onloadedmetadata = res));
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const W = Math.round(v.videoWidth * scale);
    const H = Math.round(v.videoHeight * scale);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d')!;
    const r = hasFilter ? new LensRenderer(W, H) : null;
    const stream = cv.captureStream(30);
    // Son d'origine conservé (Web Audio → piste du flux enregistré).
    const AC = (window as unknown as { AudioContext: typeof AudioContext }).AudioContext;
    const ac = new AC();
    const dest = ac.createMediaStreamDestination();
    ac.createMediaElementSource(v).connect(dest);
    for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
    const mime = recorderMime();
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    v.currentTime = a;
    await new Promise((res) => (v.onseeked = res));
    rec.start(250);
    await v.play();
    await new Promise<void>((resolve) => {
      const step = () => {
        if (v.currentTime >= b || v.ended) return resolve();
        if (r) {
          r.render(v, layers, { mirror: false, time: performance.now() });
          ctx.drawImage(r.out, 0, 0);
        } else ctx.drawImage(v, 0, 0, W, H);
        drawOverlays(ctx, W, H);
        setBusy(`Préparation de la vidéo… ${Math.round(((v.currentTime - a) / Math.max(0.1, b - a)) * 100)} %`);
        requestAnimationFrame(step);
      };
      step();
    });
    v.pause();
    await new Promise((res) => {
      rec.onstop = res;
      rec.stop();
    });
    void ac.close();
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    return { blob, url: URL.createObjectURL(blob), kind: 'video', width: W, height: H, durationSec: b - a };
  };

  const finish = async () => {
    setBusy('Préparation…');
    setTool(null);
    try {
      onDone(source.kind === 'photo' ? await exportPhoto() : await exportVideo());
    } catch (e) {
      showError(e);
    } finally {
      setBusy(null);
    }
  };

  const editingItem = items.find((x) => x.id === editing);
  const tools: { key: Tool; icon: GlyphName; label: string; show: boolean }[] = [
    { key: 'text', icon: 'text', label: 'Texte', show: true },
    { key: 'stickers', icon: 'sticker', label: 'Stickers', show: true },
    { key: 'draw', icon: 'draw', label: 'Dessin', show: true },
    { key: 'filters', icon: 'sparkles', label: 'Effets', show: imported },
    { key: 'trim', icon: 'scissors', label: 'Couper', show: source.kind === 'video' },
    { key: 'music', icon: 'music', label: 'Musique', show: true },
  ];

  return (
    <SafeAreaView style={StyleSheet.absoluteFill} edges={['top', 'bottom']}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flex: 1 }} onLayout={(e) => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {box.w ? (
            <View style={{ position: 'absolute', left: (stage.w - box.w) / 2, top: (stage.h - box.h) / 2, width: box.w, height: box.h, overflow: 'hidden', borderRadius: 18 }}>
              {source.kind === 'photo'
                ? createElement('img', { ref: setMediaEl, src: source.url, crossOrigin: 'anonymous', style: { width: '100%', height: '100%', objectFit: 'cover', display: hasFilter ? 'none' : 'block' } })
                : createElement('video', {
                    ref: setMediaEl,
                    src: source.url,
                    autoPlay: true,
                    loop: true,
                    playsInline: true,
                    muted: true,
                    onTimeUpdate: (e: { currentTarget: HTMLVideoElement }) => {
                      const v = e.currentTarget;
                      if (v.currentTime < trim[0] || v.currentTime > trim[1]) v.currentTime = trim[0];
                    },
                    style: { width: '100%', height: '100%', objectFit: 'cover', display: hasFilter ? 'none' : 'block' },
                  })}
              {hasFilter ? createElement('canvas', { ref: setPreviewEl, width: Math.min(1080, source.width), height: Math.round(Math.min(1080, source.width) / aspect), style: { position: 'absolute', inset: 0, width: '100%', height: '100%' } }) : null}
              {createElement('canvas', { ref: setDrawEl, width: Math.round(box.w * 2), height: Math.round(box.h * 2), style: { position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', pointerEvents: tool === 'draw' ? 'auto' : 'none' } })}
              {items.map((it) => (
                <Draggable
                  key={it.id}
                  item={it}
                  box={box}
                  onMove={(x, y) => update(it.id, { x, y })}
                  onPress={() => {
                    if (it.kind === 'text') {
                      setEditing(it.id);
                      setTool('text');
                    }
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.topBar}>
          <Pressable onPress={onCancel} style={styles.round} accessibilityLabel="Annuler">
            <Glyph name="close" size={26} color="#fff" />
          </Pressable>
          <View style={{ flex: 1 }} />
          <View style={{ gap: 12 }}>
            {tools
              .filter((t) => t.show)
              .map((t) => (
                <Pressable
                  key={t.label}
                  onPress={() => (t.key === 'text' ? addText() : setTool(tool === t.key ? null : t.key))}
                  style={[styles.tool, tool === t.key && { backgroundColor: '#8545EF' }]}
                  accessibilityRole="button"
                  accessibilityLabel={t.label}>
                  <Glyph name={t.icon} size={24} color="#fff" />
                  <Text style={styles.toolLabel}>{t.label}</Text>
                </Pressable>
              ))}
          </View>
        </View>

        <View style={styles.panel}>
          {tool === 'text' && editingItem ? (
            <View style={{ gap: 10 }}>
              <TextInput
                value={editingItem.value}
                onChangeText={(v) => update(editingItem.id, { value: v })}
                autoFocus
                maxLength={120}
                style={[styles.textInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {COLORS.map((col) => (
                  <Pressable key={col} onPress={() => update(editingItem.id, { color: col })} style={[styles.swatch, { backgroundColor: col, borderWidth: editingItem.color === col ? 3 : 1 }]} accessibilityLabel={`Couleur ${col}`} />
                ))}
                <Pressable onPress={() => update(editingItem.id, { bg: !editingItem.bg })} style={styles.chip}>
                  <Text style={{ color: '#fff' }}>Fond</Text>
                </Pressable>
                <Pressable onPress={() => update(editingItem.id, { size: Math.min(0.16, editingItem.size + 0.01) })} style={styles.chip} accessibilityLabel="Plus grand">
                  <Text style={{ color: '#fff' }}>A+</Text>
                </Pressable>
                <Pressable onPress={() => update(editingItem.id, { size: Math.max(0.03, editingItem.size - 0.01) })} style={styles.chip} accessibilityLabel="Plus petit">
                  <Text style={{ color: '#fff' }}>A−</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setItems((xs) => xs.filter((x) => x.id !== editingItem.id));
                    setEditing(null);
                    setTool(null);
                  }}
                  accessibilityLabel="Supprimer le texte">
                  <Glyph name="trash" size={22} color="#FF5C7A" />
                </Pressable>
              </View>
            </View>
          ) : null}
          {tool === 'stickers' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {STICKERS.map((e) => (
                <Pressable key={e} onPress={() => addSticker(e)} style={styles.sticker} accessibilityLabel={`Autocollant ${e}`}>
                  <Text style={{ fontSize: 30 }}>{e}</Text>
                </Pressable>
              ))}
              {items.some((x) => x.kind === 'sticker') ? (
                <Pressable onPress={() => setItems((xs) => xs.filter((x) => x.kind !== 'sticker'))} style={styles.chip}>
                  <Text style={{ color: '#fff' }}>Tout retirer</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {tool === 'draw' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {COLORS.map((col) => (
                <Pressable key={col} onPress={() => setColor(col)} style={[styles.swatch, { backgroundColor: col, borderWidth: color === col ? 3 : 1 }]} accessibilityLabel={`Couleur ${col}`} />
              ))}
              <Pressable
                onPress={() => {
                  drawEl?.getContext('2d')?.clearRect(0, 0, drawEl.width, drawEl.height);
                  setDrawn(false);
                }}
                style={styles.chip}>
                <Text style={{ color: '#fff' }}>Effacer</Text>
              </Pressable>
            </View>
          ) : null}
          {tool === 'filters' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {LENSES.filter((l) => l.category === 'filters').map((l) => (
                <Pressable key={l.id} onPress={() => setFilter(l.id)} style={{ alignItems: 'center', gap: 4 }} accessibilityLabel={l.name}>
                  <View style={[styles.lensDot, filter === l.id && { borderColor: '#AD75FF', borderWidth: 3 }]}>
                    <Text style={{ fontSize: 26 }}>{l.icon}</Text>
                  </View>
                  <Text style={{ color: '#fff', fontSize: 12 }}>{l.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {tool === 'trim' && durationSec
            ? (() => {
                const dur = durationSec;
                const range = (i: 0 | 1) =>
                  createElement('input', {
                    type: 'range',
                    min: 0,
                    max: dur,
                    step: 0.1,
                    value: trim[i],
                    'aria-label': i === 0 ? 'Début' : 'Fin',
                    onChange: (e: { currentTarget: HTMLInputElement }) => {
                      const v = Number(e.currentTarget.value);
                      setTrim((t) => (i === 0 ? [Math.min(v, t[1] - 0.5), t[1]] : [t[0], Math.max(v, t[0] + 0.5)]));
                    },
                    style: { width: '100%', accentColor: '#8545EF' },
                  });
                return (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: '#fff' }}>
                      Début {trim[0].toFixed(1)} s · Fin {trim[1].toFixed(1)} s · Durée {(trim[1] - trim[0]).toFixed(1)} s
                    </Text>
                    {range(0)}
                    {range(1)}
                  </View>
                );
              })()
            : null}
          {tool === 'music' ? (
            <Text style={{ color: '#B5ACC4', lineHeight: 20 }}>
              Musique : la bibliothèque de morceaux sous licence n’est pas encore connectée (il faut un contrat de licence musicale). Ta vidéo garde son son original.
            </Text>
          ) : null}
          <Pressable onPress={() => void finish()} disabled={!!busy} style={styles.next} accessibilityRole="button">
            {busy ? (
              <>
                <ActivityIndicator color="#fff" />
                <Text style={{ color: '#fff', fontFamily: fonts.semibold }}>{busy}</Text>
              </>
            ) : (
              <>
                <Text style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: 17 }}>Suivant</Text>
                <Glyph name="send" size={20} color="#fff" weight={2} />
              </>
            )}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'flex-start' },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(30,22,45,0.7)', alignItems: 'center', justifyContent: 'center' },
  tool: { width: 64, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(30,22,45,0.7)', alignItems: 'center', gap: 2 },
  toolLabel: { color: '#fff', fontSize: 11 },
  panel: { padding: 14, gap: 12, backgroundColor: 'rgba(13,10,23,0.96)' },
  textInput: { height: 48, borderRadius: 14, backgroundColor: '#221D30', color: '#fff', paddingHorizontal: 14, fontSize: 18, fontFamily: fonts.semibold },
  swatch: { width: 28, height: 28, borderRadius: 14, borderColor: '#fff' },
  chip: { paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: '#2A2340', justifyContent: 'center' },
  sticker: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  lensDot: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#221D30', borderWidth: 1, borderColor: '#3A3150', alignItems: 'center', justifyContent: 'center' },
  next: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', height: 54, borderRadius: 27, backgroundColor: '#8545EF' },
});
