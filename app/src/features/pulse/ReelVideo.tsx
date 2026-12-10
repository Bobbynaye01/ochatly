import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Glyph } from '@/core/brand/icons';

export interface ReelVideoHandle {
  seek: (sec: number) => void;
  fullscreen: () => void;
}

/**
 * Vidéo de Reel en plein cadre. Web (la PWA) : balise <video> en boucle, lecture seulement si `active`.
 * Téléphone : pas encore de lecteur natif embarqué, la vidéo s'ouvre dans le lecteur du système.
 */
export const ReelVideo = forwardRef<
  ReelVideoHandle,
  { uri: string; active: boolean; paused: boolean; muted: boolean; onTime: (cur: number, dur: number) => void }
>(function ReelVideo({ uri, active, paused, muted, onTime }, ref) {
  const el = useRef<HTMLVideoElement | null>(null);
  useImperativeHandle(ref, () => ({
    seek: (sec) => {
      if (el.current) el.current.currentTime = sec;
    },
    fullscreen: () => void el.current?.requestFullscreen?.().catch(() => {}),
  }));
  useEffect(() => {
    const v = el.current;
    if (!v) return;
    if (active && !paused) void v.play().catch(() => {});
    else v.pause();
    if (!active) v.currentTime = 0;
  }, [active, paused]);
  if (Platform.OS !== 'web') {
    return (
      <Pressable onPress={() => void WebBrowser.openBrowserAsync(uri)} style={[StyleSheet.absoluteFill, styles.native]} accessibilityLabel="Lire la vidéo">
        <View style={styles.play}>
          <Glyph name="play" size={40} color="#fff" />
        </View>
      </Pressable>
    );
  }
  return createElement('video', {
    ref: el,
    src: uri,
    loop: true,
    playsInline: true,
    muted,
    preload: active ? 'auto' : 'metadata',
    onTimeUpdate: (e: { currentTarget: HTMLVideoElement }) => onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0),
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', backgroundColor: '#000' },
  });
});

const styles = StyleSheet.create({
  native: { backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  play: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(133,69,239,0.8)', alignItems: 'center', justifyContent: 'center' },
});
