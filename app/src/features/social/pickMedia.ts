import * as ImagePicker from 'expo-image-picker';
import type { PickedFile } from '@/data/social';

/** Choisit photos (et vidéos si `video`) dans la galerie ; renvoie [] si annulé. */
export async function pickMedia(opts: { video?: boolean; multiple?: number; square?: boolean } = {}): Promise<PickedFile[]> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: opts.video ? ['images', 'videos'] : ['images'],
    allowsMultipleSelection: (opts.multiple ?? 1) > 1,
    selectionLimit: opts.multiple ?? 1,
    allowsEditing: !!opts.square,
    aspect: opts.square ? [1, 1] : undefined,
    quality: 0.8,
    videoMaxDuration: 120,
  });
  if (res.canceled) return [];
  return res.assets.map((a) => ({
    uri: a.uri,
    mimeType: a.mimeType ?? (a.type === 'video' ? 'video/mp4' : 'image/jpeg'),
    file: (a as ImagePicker.ImagePickerAsset & { file?: File }).file,
    name: a.fileName ?? undefined,
  }));
}
