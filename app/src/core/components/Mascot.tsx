import { useEffect, useState } from 'react';
import { Animated, Easing, View, type ImageStyle } from 'react-native';
import { NATIVE_DRIVER } from '@/core/animation';

const IMAGES = {
  mascot: {
    open: require('@/assets/brand/mascotte_yeux_ouverts.png'),
    wink: require('@/assets/brand/mascotte_clin.png'),
  },
  logo: {
    open: require('@/assets/brand/logo_yeux_ouverts.png'),
    wink: require('@/assets/brand/logo_clin.png'),
  },
};

/**
 * La mascotte (ou le logo) yeux ouverts, qui fait un clin d'œil après `winkAt` ms
 * (fondu de 120 ms) et GARDE le clin d'œil. `winkAt` absent : pas de clin d'œil.
 */
export function Winker({
  kind = 'mascot',
  size,
  winkAt,
  style,
}: {
  kind?: 'mascot' | 'logo';
  size: number;
  winkAt?: number;
  style?: ImageStyle;
}) {
  const [wink] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (winkAt === undefined) return;
    const anim = Animated.timing(wink, { toValue: 1, duration: 120, delay: winkAt, useNativeDriver: NATIVE_DRIVER });
    anim.start();
    return () => anim.stop();
  }, [winkAt, wink]);
  const img = IMAGES[kind];
  const s: ImageStyle = { width: size, height: size, position: 'absolute', ...style };
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="Oh Chatly">
      <Animated.Image source={img.open} style={[s, { opacity: wink.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} />
      <Animated.Image source={img.wink} style={[s, { opacity: wink }]} />
    </View>
  );
}

/** Mascotte qui entre en rebondissant puis flotte doucement (8 px, 3,2 s). */
export function FloatingMascot({ size, winkAt }: { size: number; winkAt?: number }) {
  const [enter] = useState(() => new Animated.Value(0));
  const [float] = useState(() => new Animated.Value(0));
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 5, tension: 60, useNativeDriver: NATIVE_DRIVER }).start(() => setEntered(true));
  }, [enter]);
  useEffect(() => {
    if (!entered) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(float, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [entered, float]);
  return (
    <Animated.View
      style={{
        opacity: enter,
        transform: [
          { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
        ],
      }}>
      <Winker size={size} winkAt={winkAt} />
    </Animated.View>
  );
}
