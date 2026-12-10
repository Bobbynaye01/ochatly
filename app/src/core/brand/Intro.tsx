import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';
import { NATIVE_DRIVER } from '@/core/animation';
import { prefersReducedMotion } from '@/core/motion';
import { fonts } from '@/core/theme';
import { VIEWBOX } from './art';
import { ORIGINS, Parts } from './Mascot';

/**
 * Animation de lancement « Ochatly Intro » (≈ 2,2 s, touchable pour passer) :
 * lumière ambiante → la mascotte apparaît et rebondit → ouvre les yeux et sourit →
 * vrai clin d'œil + étincelle violette → l'écharpe bouge → « Ochatly » s'écrit lettre
 * par lettre → le point violet s'illumine → fondu vers l'app (chargée pendant ce temps).
 * Une fois par session. « Réduire les animations » : image fixe 0,5 s puis fondu.
 */

const VB = `${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`;
const LETTERS = 'Ochatly'.split('');
const KEY = 'ochatly-intro-shown';

let shownThisRun = false;
export function shouldPlayIntro(): boolean {
  if (shownThisRun) return false;
  if (Platform.OS === 'web') {
    try {
      if (sessionStorage.getItem(KEY)) return false;
    } catch {
      /* navigation privée : on joue l'intro */
    }
  }
  return true;
}
function markShown() {
  shownThisRun = true;
  if (Platform.OS === 'web') {
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* ignoré */
    }
  }
}

const t = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic)) =>
  Animated.timing(v, { toValue, duration, easing, useNativeDriver: NATIVE_DRIVER });

function L({ children, style }: { children: React.ReactNode; style?: object }) {
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox={VB}>
        {children}
      </Svg>
    </Animated.View>
  );
}

export function Intro({ onDone }: { onDone: () => void }) {
  const [v] = useState(() => ({
    glow: new Animated.Value(0),
    body: new Animated.Value(0),
    eyes: new Animated.Value(0.08),
    smile: new Animated.Value(0),
    wink: new Animated.Value(0),
    spark: new Animated.Value(0),
    tail: new Animated.Value(0),
    letters: LETTERS.map(() => new Animated.Value(0)),
    dot: new Animated.Value(0),
    out: new Animated.Value(0),
  }));
  const reduce = prefersReducedMotion();

  useEffect(() => {
    markShown();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone();
    };
    if (reduce) {
      // Image fixe, puis fondu.
      [v.glow, v.body, v.eyes, v.smile, v.wink, v.dot].forEach((x) => x.setValue(1));
      v.letters.forEach((x) => x.setValue(1));
      const a = Animated.sequence([Animated.delay(450), t(v.out, 1, 220)]);
      a.start(finish);
      return () => a.stop();
    }
    const a = Animated.sequence([
      Animated.parallel([
        t(v.glow, 1, 420),
        Animated.sequence([
          Animated.delay(120),
          Animated.spring(v.body, { toValue: 1, friction: 4.2, tension: 70, useNativeDriver: NATIVE_DRIVER }),
        ]),
        Animated.sequence([Animated.delay(520), t(v.eyes, 1, 150)]),
        Animated.sequence([Animated.delay(560), Animated.spring(v.smile, { toValue: 1, friction: 5, tension: 90, useNativeDriver: NATIVE_DRIVER })]),
        Animated.sequence([
          Animated.delay(880),
          t(v.wink, 1, 110),
          Animated.delay(10),
        ]),
        Animated.sequence([
          Animated.delay(920),
          t(v.spark, 1, 260, Easing.out(Easing.back(2.4))),
          Animated.delay(260),
          t(v.spark, 2, 260, Easing.in(Easing.quad)),
        ]),
        Animated.sequence([
          Animated.delay(600),
          t(v.tail, 1, 260, Easing.inOut(Easing.sin)),
          t(v.tail, -1, 420, Easing.inOut(Easing.sin)),
          t(v.tail, 0.5, 360, Easing.inOut(Easing.sin)),
          t(v.tail, 0, 300, Easing.inOut(Easing.sin)),
        ]),
        Animated.sequence([
          Animated.delay(1050),
          Animated.stagger(
            55,
            v.letters.map((x) => Animated.spring(x, { toValue: 1, friction: 6, tension: 120, useNativeDriver: NATIVE_DRIVER })),
          ),
        ]),
        Animated.sequence([Animated.delay(1560), t(v.dot, 1, 240, Easing.out(Easing.back(3)))]),
      ]),
      Animated.delay(180),
      t(v.out, 1, 320, Easing.in(Easing.quad)),
    ]);
    a.start(finish);
    return () => a.stop();
  }, [reduce, v, onDone]);

  const size = 150;
  return (
    <Animated.View
      style={[
        styles.root,
        {
          opacity: v.out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        },
      ]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onDone} accessibilityLabel="Passer l'animation" />
      <Animated.View pointerEvents="none" style={[styles.glow, { opacity: v.glow, transform: [{ scale: v.glow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]} />
      <Animated.View
        pointerEvents="none"
        style={{
          alignItems: 'center',
          transform: [{ scale: v.out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
        }}>
        <Animated.View
          accessibilityRole="image"
          accessibilityLabel="Ochatly"
          style={{
            width: size,
            height: (size * VIEWBOX.h) / VIEWBOX.w,
            opacity: v.body.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transformOrigin: ORIGINS.base,
            transform: [
              { translateY: v.body.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
              { scale: v.body.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) },
            ],
          }}>
          <L>
            <Parts.Head />
          </L>
          <L style={{ transformOrigin: ORIGINS.eyes, transform: [{ scaleY: v.eyes }] }}>
            <Parts.EyeLeft />
          </L>
          <L style={{ transformOrigin: ORIGINS.eyes, transform: [{ scaleY: v.eyes }], opacity: v.wink.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            <Parts.EyeRight />
          </L>
          <L style={{ opacity: v.wink, transformOrigin: ORIGINS.eyes, transform: [{ scaleY: v.wink.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
            <Parts.Wink />
          </L>
          <L style={{ transformOrigin: ORIGINS.mouth, transform: [{ scale: v.smile.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }] }}>
            <Parts.Smile />
          </L>
          <L>
            <Parts.Scarf />
          </L>
          <L style={{ transformOrigin: ORIGINS.tail, transform: [{ rotate: v.tail.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '11deg'] }) }] }}>
            <Parts.Tail />
          </L>
          <L
            style={{
              opacity: v.spark.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
              transformOrigin: ORIGINS.spark,
              transform: [
                { scale: v.spark.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1.15, 0.4] }) },
                { rotate: v.spark.interpolate({ inputRange: [0, 2], outputRange: ['0deg', '90deg'] }) },
              ],
            }}>
            <Parts.Spark />
          </L>
        </Animated.View>
        <View style={styles.word}>
          {LETTERS.map((ch, i) => (
            <Animated.Text
              key={i}
              style={[
                styles.letter,
                {
                  opacity: v.letters[i],
                  transform: [
                    { translateY: v.letters[i].interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
                    { scale: v.letters[i].interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) },
                  ],
                },
              ]}>
              {ch}
            </Animated.Text>
          ))}
          <Animated.View
            style={[
              styles.dot,
              {
                opacity: v.dot,
                transform: [{ scale: v.dot.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) }],
              },
            ]}
          />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 10000,
    backgroundColor: '#0D0A17',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 520,
    height: 520,
    borderRadius: 260,
    backgroundColor: '#8545EF',
    opacity: 0.18,
    ...Platform.select({ web: { filter: 'blur(90px)' } as object, default: {} }),
  },
  word: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 18 },
  letter: { fontFamily: fonts.extrabold, fontSize: 44, lineHeight: 50, letterSpacing: -1.4, color: '#F8F7FC' },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#8545EF',
    marginLeft: 3,
    marginBottom: 10,
    ...Platform.select({ web: { boxShadow: '0 0 14px 4px rgba(173,117,255,.85)' } as object, default: {} }),
  },
});
