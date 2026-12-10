import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Glyph } from '@/core/brand/icons';
import { Text } from '@/core/components/Text';
import { Waveform } from './Waveform';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Lecture d'un vocal. Sans fichier (données fictives), la progression est simulée. */
export function VoicePlayer({
  voice,
  fg,
  accent,
  mine = false,
}: {
  voice: { uri: string | null; durationSec: number; waveform: number[] };
  fg: string;
  muted: string;
  accent: string;
  mine?: boolean;
}) {
  const player = useAudioPlayer(voice.uri ? { uri: voice.uri } : null);
  const status = useAudioPlayerStatus(player);
  const [fake, setFake] = useState({ playing: false, at: 0 });

  useEffect(() => {
    if (voice.uri || !fake.playing) return;
    const timer = setInterval(() => {
      setFake((f) => (f.at + 0.1 >= voice.durationSec ? { playing: false, at: 0 } : { ...f, at: f.at + 0.1 }));
    }, 100);
    return () => clearInterval(timer);
  }, [voice.uri, voice.durationSec, fake.playing]);

  const playing = voice.uri ? status.playing : fake.playing;
  const duration = voice.uri && status.duration > 0 ? status.duration : voice.durationSec;
  const at = voice.uri ? status.currentTime : fake.at;

  const toggle = () => {
    if (!voice.uri) return setFake((f) => ({ ...f, playing: !f.playing }));
    if (status.playing) return player.pause();
    if (status.didJustFinish || at >= duration - 0.05) void player.seekTo(0);
    player.play();
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 250 }}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={playing ? 'Pause' : 'Écouter le message vocal'}
        hitSlop={8}
        style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: mine ? '#FFFFFF33' : '#8545EF', alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name={playing ? 'pause' : 'play'} size={24} color="#fff" />
      </Pressable>
      <Waveform bars={voice.waveform.length ? voice.waveform : Array.from({ length: 36 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(i * 1.7)))} progress={duration ? at / duration : 0} color={mine ? '#FFFFFF80' : `${fg}B3`} played={accent} height={30} />
      <Text style={{ color: fg, fontSize: 15, minWidth: 34, textAlign: 'right' }}>{playing || at > 0 ? fmt(at) : fmt(duration)}</Text>
    </View>
  );
}
