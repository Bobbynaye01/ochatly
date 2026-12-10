/**
 * Durée réelle d'une vidéo. Les WebM enregistrés dans un navigateur n'ont pas de durée dans leur en-tête
 * (`duration` vaut Infinity) : sauter très loin oblige le navigateur à lire le fichier jusqu'au bout.
 * Chrome signale parfois la fin du saut avant de connaître la durée : on ressaute, jusqu'à 6 s au total.
 */
export async function realDuration(url: string): Promise<number | undefined> {
  const v = document.createElement('video');
  v.muted = true;
  v.src = url;
  const known = () => Number.isFinite(v.duration) && v.duration > 0;
  try {
    await new Promise((r, rej) => {
      v.onloadedmetadata = r;
      v.onerror = rej;
    });
    if (!known()) {
      await new Promise<void>((r) => {
        const end = setTimeout(r, 6000);
        const jump = () => {
          if (known()) {
            clearTimeout(end);
            r();
          } else setTimeout(() => (v.currentTime = 1e7), 200);
        };
        v.addEventListener('durationchange', () => known() && jump());
        v.addEventListener('seeked', jump);
        v.currentTime = 1e7;
      });
    }
    return known() ? v.duration : undefined;
  } catch {
    return undefined;
  } finally {
    v.removeAttribute('src');
    v.load();
  }
}
