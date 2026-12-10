import { del, head, put } from '@vercel/blob';
import { mkdirSync } from 'fs';
import { unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';

/**
 * Stockage des photos et vidéos envoyées.
 * - Par défaut : dossier local UPLOAD_DIR (serveur classique, image Docker).
 * - Si BLOB_READ_WRITE_TOKEN est défini (hébergement Vercel, sans disque durable) : Vercel Blob.
 */
export const uploadDir = () => resolve(process.env.UPLOAD_DIR ?? 'uploads');
export const usesBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const blobPath = (key: string) => `media/${key}`;

export function prepareStorage() {
  if (!usesBlob()) mkdirSync(uploadDir(), { recursive: true });
}

export async function saveFile(key: string, data: Buffer, mime: string) {
  if (usesBlob()) {
    await put(blobPath(key), data, {
      access: 'public',
      contentType: mime,
      addRandomSuffix: false,
      cacheControlMaxAge: 31_536_000,
    });
  } else {
    await writeFile(join(uploadDir(), key), data);
  }
}

/** Adresse publique du fichier sur Vercel Blob (null en stockage local). */
export async function blobUrl(key: string): Promise<string | null> {
  if (!usesBlob()) return null;
  return (await head(blobPath(key))).url;
}

/** Fichier déposé directement par le navigateur : adresse et taille réelle (null s'il manque). */
export async function blobInfo(
  key: string,
): Promise<{ url: string; size: number } | null> {
  if (!usesBlob()) return null;
  const h = await head(blobPath(key)).catch(() => null);
  return h ? { url: h.url, size: h.size } : null;
}

export async function removeFiles(keys: string[]) {
  if (!keys.length) return;
  if (usesBlob()) {
    await del(keys.map(blobPath)).catch(() => undefined);
    return;
  }
  await Promise.all(
    keys.map((k) => unlink(join(uploadDir(), k)).catch(() => undefined)),
  );
}
