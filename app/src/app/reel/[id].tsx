import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Glyph } from '@/core/brand/icons';
import { Mascot } from '@/core/brand/Mascot';
import { Text } from '@/core/components/Text';
import { useAsync } from '@/core/components/useAsync';
import { reelsApi, type Reel } from '@/data/reels';
import { ReelComments } from '@/features/pulse/ReelComments';
import { ReelItem } from '@/features/pulse/ReelItem';

/** Un Reel seul (lien partagé). */
export default function ReelPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(() => reelsApi.get(id), id);
  const [h, setH] = useState(0);
  const [comments, setComments] = useState<Reel | null>(null);
  const [muted, setMuted] = useState(true);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: '#000' }}>
      <View style={{ flex: 1 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {data.data && h ? (
          <ReelItem
            reel={data.data}
            height={h}
            active
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onComments={setComments}
            onTag={(q) => router.push({ pathname: '/pulse', params: { q } })}
            onRemoved={() => router.replace('/pulse')}
          />
        ) : data.status === 'error' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <Mascot size={100} mood="sad" />
            <Text style={{ color: '#B5ACC4' }}>Ce Reel n’est plus disponible.</Text>
          </View>
        ) : null}
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/pulse'))} accessibilityLabel="Retour" style={{ position: 'absolute', top: 12, left: 12, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
          <Glyph name="back" size={26} color="#fff" />
        </Pressable>
      </View>
      <ReelComments reel={comments} onClose={() => setComments(null)} onCount={() => {}} />
    </SafeAreaView>
  );
}
