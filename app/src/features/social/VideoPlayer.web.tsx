import { createElement } from 'react';

/** Vidéo d'une publication (navigateur) : lecture à la demande, jamais en automatique. */
export function VideoPlayer({ uri, height }: { uri: string; height: number }) {
  return createElement('video', {
    src: uri,
    controls: true,
    playsInline: true,
    preload: 'metadata',
    style: { width: '100%', height, borderRadius: 14, backgroundColor: '#000', objectFit: 'contain' },
  });
}
