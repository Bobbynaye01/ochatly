/**
 * Recadrage d'une photo importée (web) : on choisit le format, on déplace la photo au doigt
 * et on zoome (pincement, molette ou curseur). Le résultat est redessiné dans un canvas.
 */
import { createElement, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/core/components/Text';
import { showError } from '@/core/errors';
import { fonts } from '@/core/theme';
import type { LensResult } from './ShareSheet';

type Ratio = '9:16' | '4:5' | '1:1' | 'original';
const RATIOS: { id: Ratio; label: string }[] = [
  { id: '9:16', label: 'Story 9:16' },
  { id: '4:5', label: '4:5' },
  { id: '1:1', label: 'Carré' },
  { id: 'original', label: 'Original' },
];
const MAX_ZOOM = 5;

export function Cropper({ source, initialRatio = '9:16', onCancel, onDone }: { source: LensResult; initialRatio?: Ratio; onCancel: () => void; onDone: (r: LensResult) => void }) {
  const [ratio, setRatio] = useState<Ratio>(initialRatio);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);

  useEffect(() => {
    const el = new Image();
    el.onload = () => setImg(el);
    el.onerror = () => showError(new Error('Impossible de lire cette photo'));
    el.src = source.url;
  }, [source.url]);

  const iw = img?.naturalWidth || source.width;
  const ih = img?.naturalHeight || source.height;
  const aspect = ratio === '9:16' ? 9 / 16 : ratio === '4:5' ? 4 / 5 : ratio === '1:1' ? 1 : iw / ih;

  // Cadre : le plus grand rectangle au bon format qui tient dans la zone, avec une marge.
  const availW = Math.max(0, stage.w - 32);
  const availH = Math.max(0, stage.h - 32);
  const frame = availW / Math.max(1, availH) > aspect ? { w: availH * aspect, h: availH } : { w: availW, h: availW / aspect };
  // Échelle « couvrir » : la photo remplit toujours le cadre, le zoom part de là.
  const cover = Math.max(frame.w / iw, frame.h / ih);
  const dw = iw * cover * zoom;
  const dh = ih * cover * zoom;
  const clamp = (o: { x: number; y: number }, z = zoom) => {
    const mx = Math.max(0, (iw * cover * z - frame.w) / 2);
    const my = Math.max(0, (ih * cover * z - frame.h) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  };
  const setZoomClamped = (z: number) => {
    const nz = Math.min(MAX_ZOOM, Math.max(1, z));
    setZoom(nz);
    setOff((o) => clamp(o, nz));
  };

  // Un changement de format recentre la photo.
  useEffect(() => {
    setZoom(1);
    setOff({ x: 0, y: 0 });
  }, [ratio]);

  const left = (frame.w - dw) / 2 + off.x;
  const top = (frame.h - dh) / 2 + off.y;

  const exportCrop = async () => {
    if (!img || !frame.w) return;
    setBusy(true);
    try {
      // Sortie : 1080 px de large (ou moins si la photo est petite), au format choisi.
      const outW = Math.round(Math.min(1080, (frame.w / dw) * iw));
      const outH = Math.round(outW / aspect);
      const k = outW / frame.w;
      const cv = document.createElement('canvas');
      cv.width = outW;
      cv.height = outH;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, left * k, top * k, dw * k, dh * k);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Recadrage impossible');
      onDone({ blob, url: URL.createObjectURL(blob), kind: 'photo', width: outW, height: outH });
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };

  const surface = createElement(
    'div',
    {
      onPointerDown: (e: PointerEvent & { currentTarget: HTMLElement }) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 2) {
          const [a, b] = [...pointers.current.values()];
          pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
        }
      },
      onPointerMove: (e: PointerEvent) => {
        const prev = pointers.current.get(e.pointerId);
        if (!prev) return;
        const cur = { x: e.clientX, y: e.clientY };
        pointers.current.set(e.pointerId, cur);
        if (pointers.current.size >= 2 && pinch.current) {
          const [a, b] = [...pointers.current.values()];
          setZoomClamped(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.d)));
        } else if (pointers.current.size === 1) {
          setOff((o) => clamp({ x: o.x + cur.x - prev.x, y: o.y + cur.y - prev.y }));
        }
      },
      onPointerUp: (e: PointerEvent) => {
        pointers.current.delete(e.pointerId);
        if (pointers.current.size < 2) pinch.current = null;
      },
      onPointerCancel: (e: PointerEvent) => {
        pointers.current.delete(e.pointerId);
        pinch.current = null;
      },
      onWheel: (e: WheelEvent) => setZoomClamped(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)),
      style: { position: 'absolute', inset: 0, touchAction: 'none', cursor: 'grab', overflow: 'hidden' },
    },
    createElement(
      'div',
      {
        style: {
          position: 'absolute',
          left: (stage.w - frame.w) / 2,
          top: (stage.h - frame.h) / 2,
          width: frame.w,
          height: frame.h,
        },
      },
      img
        ? createElement('img', {
            src: source.url,
            draggable: false,
            alt: '',
            style: { position: 'absolute', left, top, width: dw, height: dh, maxWidth: 'none', userSelect: 'none', pointerEvents: 'none' },
          })
        : null,
      // Le cadre : tout ce qui dépasse est assombri, avec une grille des tiers pour composer.
      createElement(
        'div',
        {
          style: {
            position: 'absolute',
            inset: 0,
            border: '2px solid rgba(255,255,255,0.9)',
            borderRadius: 6,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.62)',
            pointerEvents: 'none',
            backgroundImage:
              'linear-gradient(to right, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.35) calc(33.33% - 0.5px), rgba(255,255,255,0.35) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.35) calc(66.66% - 0.5px), rgba(255,255,255,0.35) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)),' +
              'linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.35) calc(33.33% - 0.5px), rgba(255,255,255,0.35) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.35) calc(66.66% - 0.5px), rgba(255,255,255,0.35) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px))',
          },
        },
      ),
    ),
  );

  const slider = createElement('input', {
    type: 'range',
    min: 1,
    max: MAX_ZOOM,
    step: 0.01,
    value: zoom,
    'aria-label': 'Zoom',
    onChange: (e: { currentTarget: HTMLInputElement }) => setZoomClamped(Number(e.currentTarget.value)),
    style: { flex: 1, accentColor: '#8545EF', height: 28 },
  });

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.root}>
      <View style={styles.top}>
        <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button">
          <Text style={styles.topBtn}>Annuler</Text>
        </Pressable>
        <Text style={styles.title}>Recadrer</Text>
        <Pressable onPress={() => void exportCrop()} disabled={busy || !img} hitSlop={10} accessibilityRole="button">
          <Text style={[styles.topBtn, { color: '#AD75FF', fontFamily: fonts.bold, opacity: busy || !img ? 0.5 : 1 }]}>Suivant</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }} onLayout={(e) => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {stage.w ? surface : null}
      </View>
      <View style={styles.bottom}>
        <View style={styles.zoomRow}>
          <Text style={styles.zoomLbl}>−</Text>
          {slider}
          <Text style={styles.zoomLbl}>+</Text>
        </View>
        <View style={styles.ratios}>
          {RATIOS.map((r) => (
            <Pressable key={r.id} onPress={() => setRatio(r.id)} style={[styles.ratio, ratio === r.id && styles.ratioOn]} accessibilityRole="button" accessibilityState={{ selected: ratio === r.id }}>
              <Text style={[styles.ratioTxt, ratio === r.id && { color: '#fff' }]}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>Glisse pour déplacer, pince pour zoomer</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  topBtn: { color: '#fff', fontSize: 16, fontFamily: fonts.medium },
  title: { color: '#fff', fontSize: 16, fontFamily: fonts.bold },
  bottom: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 12 },
  zoomRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  zoomLbl: { color: '#fff', fontSize: 20, width: 16, textAlign: 'center' },
  ratios: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  ratio: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center' },
  ratioOn: { backgroundColor: '#8545EF' },
  ratioTxt: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontFamily: fonts.semibold },
  hint: { color: 'rgba(255,255,255,0.5)', fontSize: 12, textAlign: 'center' },
});
