import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { NATIVE_DRIVER } from '@/core/animation';
import { useReducedMotion } from '@/core/motion';
import { COLORS, origin, PATHS, VIEWBOX } from './art';

/**
 * Humeurs de la mascotte (le vrai dessin, découpé en calques animables) :
 * - idle : cligne naturellement des yeux de temps en temps (chargement, attente) ;
 * - wink : clin d'œil gardé (logo) ;
 * - wave : salue (balancement + clin d'œil) — écran de bienvenue ;
 * - happy / celebrate : rebondit, sourit, étincelle — inscription réussie, palier de flamme ;
 * - sad : sourire inversé — erreur de connexion ;
 * - party : chapeau de fête — anniversaire ;
 * - invite : penche la tête, clin d'œil — liste vide.
 */
export type MascotMood = 'idle' | 'wink' | 'wave' | 'happy' | 'celebrate' | 'sad' | 'party' | 'invite';

const VB = `${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`;
const RATIO = VIEWBOX.h / VIEWBOX.w;

function Layer({ children, style }: { children: React.ReactNode; style?: Animated.WithAnimatedValue<ViewStyle> }) {
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox={VB}>
        {children}
      </Svg>
    </Animated.View>
  );
}

const ink = COLORS.ink;

/** Calques statiques réutilisés par l'intro (Intro.tsx) avec ses propres animations. */
export const Parts = {
  Head: () => (
    <>
      <Defs>
        <RadialGradient id="ochatlyFace" cx="40%" cy="32%" r="75%">
          <Stop offset="0" stopColor={COLORS.faceFrom} />
          <Stop offset="1" stopColor={COLORS.faceTo} />
        </RadialGradient>
      </Defs>
      <Path d={PATHS.head} fill="url(#ochatlyFace)" stroke={COLORS.outline} strokeWidth={9} />
      <Path d={PATHS.shine} fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.95} />
    </>
  ),
  EyeLeft: () => (
    <>
      <Ellipse {...PATHS.eyeLeft} fill={ink} />
      <Circle {...PATHS.eyeLeftGlint} fill="#fff" />
    </>
  ),
  EyeRight: () => (
    <>
      <Ellipse {...PATHS.eyeRight} fill={ink} />
      <Circle {...PATHS.eyeRightGlint} fill="#fff" />
    </>
  ),
  Wink: () => <Path d={PATHS.wink} fill="none" stroke={ink} strokeWidth={7} strokeLinecap="round" />,
  Smile: () => (
    <>
      <Path d={PATHS.smile} fill={ink} />
      <Path d={PATHS.tongue} fill={COLORS.tongue} />
    </>
  ),
  Frown: () => <Path d={PATHS.frown} fill="none" stroke={ink} strokeWidth={6.5} strokeLinecap="round" />,
  Scarf: () => (
    <>
      <Path d={PATHS.scarfBottom} fill={COLORS.scarfShade} />
      <Path d={PATHS.scarfTop} fill={COLORS.scarf} />
      {PATHS.scarfFolds.map((d) => (
        <Path key={d} d={d} fill="none" stroke={COLORS.scarfLine} strokeWidth={1.8} strokeLinecap="round" />
      ))}
    </>
  ),
  Tail: () => (
    <>
      <Path d={PATHS.tail} fill={COLORS.scarf} />
      <Path d={PATHS.tailFold} fill="none" stroke={COLORS.scarfLine} strokeWidth={1.6} strokeLinecap="round" />
      {PATHS.fringe.map((d) => (
        <Path key={d} d={d} stroke={COLORS.scarfLine} strokeWidth={1.8} strokeLinecap="round" />
      ))}
    </>
  ),
  Spark: () => <Path d={PATHS.spark} fill={COLORS.spark} />,
  Hat: () => (
    <G>
      <Path d={PATHS.hat} fill="#FFB547" />
      {PATHS.hatStripes.map((d) => (
        <Path key={d} d={d} stroke="#FF5C7A" strokeWidth={6} strokeLinecap="round" />
      ))}
      <Circle {...PATHS.hatPompom} fill="#AD75FF" />
    </G>
  ),
};

export const ORIGINS = {
  eyes: origin(100, 92),
  mouth: origin(104, 112),
  tail: origin(128, 165),
  spark: origin(156, 67),
  base: origin(100, 170),
};

const loop = (anim: Animated.CompositeAnimation) => Animated.loop(anim);
const timing = (v: Animated.Value, toValue: number, duration: number, easing = Easing.inOut(Easing.quad), delay = 0) =>
  Animated.timing(v, { toValue, duration, easing, delay, useNativeDriver: NATIVE_DRIVER });

/** La mascotte Ochatly, vectorielle et animée. `size` : largeur en points. */
export function Mascot({
  size,
  mood = 'idle',
  animated = true,
  style,
  label = 'Ochatly',
}: {
  size: number;
  mood?: MascotMood;
  animated?: boolean;
  style?: ViewStyle;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const live = animated && !reduce;
  const [blink] = useState(() => new Animated.Value(1));
  const [bob] = useState(() => new Animated.Value(0));
  const [tilt] = useState(() => new Animated.Value(0));
  const [tail] = useState(() => new Animated.Value(0));
  const [spark] = useState(() => new Animated.Value(0));
  const winking = mood === 'wink' || mood === 'wave' || mood === 'happy' || mood === 'celebrate' || mood === 'party' || mood === 'invite';

  // Clignement naturel : intervalle irrégulier (2,5 à 5 s), 140 ms.
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const next = () => {
      timer = setTimeout(
        () => {
          if (stopped) return;
          Animated.sequence([timing(blink, 0.08, 70), timing(blink, 1, 90)]).start(next);
        },
        2500 + Math.random() * 2500,
      );
    };
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [live, blink]);

  // Écharpe : léger balancement continu.
  useEffect(() => {
    if (!live) return;
    const a = loop(Animated.sequence([timing(tail, 1, 1400, Easing.inOut(Easing.sin)), timing(tail, -1, 1400, Easing.inOut(Easing.sin))]));
    a.start();
    return () => a.stop();
  }, [live, tail]);

  // Mouvement propre à l'humeur.
  useEffect(() => {
    if (!live) return;
    let a: Animated.CompositeAnimation | null = null;
    if (mood === 'wave') {
      a = loop(
        Animated.sequence([
          timing(tilt, 1, 220),
          timing(tilt, -1, 320),
          timing(tilt, 1, 320),
          timing(tilt, 0, 220),
          Animated.delay(1600),
        ]),
      );
    } else if (mood === 'happy' || mood === 'celebrate' || mood === 'party') {
      const hop = Animated.sequence([timing(bob, -1, 260, Easing.out(Easing.quad)), timing(bob, 0, 380, Easing.bounce)]);
      a = Animated.parallel([
        mood === 'celebrate' ? loop(Animated.sequence([hop, Animated.delay(900)])) : hop,
        loop(Animated.sequence([timing(spark, 1, 450, Easing.out(Easing.back(2))), timing(spark, 0, 350), Animated.delay(1400)])),
      ]);
    } else if (mood === 'invite') {
      a = loop(Animated.sequence([timing(tilt, 0.6, 600), Animated.delay(900), timing(tilt, 0, 600), Animated.delay(1400)]));
    } else if (mood === 'idle' || mood === 'wink' || mood === 'sad') {
      // Flottement très doux.
      a = loop(Animated.sequence([timing(bob, -0.25, 1600, Easing.inOut(Easing.sin)), timing(bob, 0, 1600, Easing.inOut(Easing.sin))]));
    }
    a?.start();
    return () => a?.stop();
  }, [live, mood, bob, tilt, spark]);

  const h = size * RATIO;
  return (
    <View style={[{ width: size, height: h }, style]} accessibilityRole="image" accessibilityLabel={label}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transformOrigin: ORIGINS.base,
            transform: [
              { translateY: bob.interpolate({ inputRange: [-1, 0], outputRange: [-size * 0.12, 0] }) },
              { rotate: tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) },
            ],
          },
        ]}>
        <Layer>
          <Parts.Head />
        </Layer>
        <Layer style={{ transformOrigin: ORIGINS.eyes, transform: [{ scaleY: blink }] }}>
          <Parts.EyeLeft />
          {!winking && <Parts.EyeRight />}
        </Layer>
        {winking && (
          <Layer>
            <Parts.Wink />
          </Layer>
        )}
        <Layer>{mood === 'sad' ? <Parts.Frown /> : <Parts.Smile />}</Layer>
        <Layer>
          <Parts.Scarf />
        </Layer>
        <Layer
          style={{
            transformOrigin: ORIGINS.tail,
            transform: [{ rotate: tail.interpolate({ inputRange: [-1, 1], outputRange: ['-5deg', '6deg'] }) }],
          }}>
          <Parts.Tail />
        </Layer>
        {mood === 'party' && (
          <Layer>
            <Parts.Hat />
          </Layer>
        )}
        {(mood === 'happy' || mood === 'celebrate' || mood === 'party') && (
          <Layer style={{ opacity: spark, transformOrigin: ORIGINS.spark, transform: [{ scale: spark }] }}>
            <Parts.Spark />
          </Layer>
        )}
      </Animated.View>
    </View>
  );
}
