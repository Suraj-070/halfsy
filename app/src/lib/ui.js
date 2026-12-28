import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView } from 'react-native';
import Animated, { FadeIn, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';

// Outfit for Latin text. Nepali keeps the system font, which has proper bold Devanagari.
let latin = true;
let scale = 1; // larger in simple mode
export const setTextScale = (value) => { scale = value; };
export const setFontLang = (lang) => { latin = lang !== 'ne'; };
const FACES = { 400: 'Outfit_400Regular', 500: 'Outfit_500Medium', 600: 'Outfit_600SemiBold', 700: 'Outfit_700Bold' };
export const face = (weight = 400) => (latin ? { fontFamily: FACES[weight === 'bold' ? 700 : weight] || FACES[400], fontWeight: 'normal' } : { fontWeight: String(weight) });

export const tap = () => { if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
export const confirm = (title, ok) => (Platform.OS === 'web'
  ? globalThis.confirm(title) && ok()
  : Alert.alert(title, '', [{ text: 'Cancel', style: 'cancel' }, { text: 'OK', style: 'destructive', onPress: ok }]));

const PATHS = {
  bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', insights: 'M5 20V12M12 20V4M19 20v-6',
  calendar: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4', repeat: 'M17 3l3 3-3 3M20 6H8a4 4 0 00-4 4M7 21l-3-3 3-3M4 18h12a4 4 0 004-4', photo: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 100-6 3 3 0 000 6z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', rooms: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 010 6M17 14c2.5.5 4 2.5 4 6', profile: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.5 3.5-7 8-7s8 2.5 8 7',
  rent: 'M4 11l8-7 8 7v9H4z', food: 'M6 3v6a2 2 0 004 0V3M8 3v18M17 21V3c-2 1-3 4-3 8h3', bills: 'M13 3L5 13h6l-1 8 8-11h-6z', study: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5', travel: 'M3 14l18-9-5 16-4-7z', other: 'M5 12h.01M12 12h.01M19 12h.01', add: 'M12 5v14M5 12h14', settle: 'M5 12l5 5 9-10',
};
export const Icon = ({ name, size = 22, color = C.text }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><Path d={PATHS[name] || PATHS.other} /></Svg>
);
export const Logo = ({ size = 32 }) => (
  <Svg width={size} height={size} viewBox="10 10 80 80">
    <Circle cx="50" cy="50" r="40" fill="#6A58F0" />
    <G transform="translate(10 10) scale(0.8)">
      <Path d="M40 15.42A36 36 0 0 0 40 84.58L40 58L46 58L52 42L40 42Z" fill="#fff" />
      <Path d="M60 15.42A36 36 0 0 1 60 84.58L60 58L50 58L56 42L60 42Z" fill="#7CF2C4" />
    </G>
  </Svg>
);
export function Screen({ children, top = true, footer }) {
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding" enabled={!!footer && Platform.OS !== 'web'} keyboardVerticalOffset={footer ? 90 : 0}>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.screen, { paddingTop: (top ? inset.top : 0) + 14, paddingBottom: inset.bottom + 32 }]}>
        {children}
      </ScrollView>
      {footer && <View style={[s.screen, { paddingTop: 8, paddingBottom: inset.bottom + 12 }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}
const move = LinearTransition.duration(220);
// Cards glide when the list around them changes.
export const Card = ({ children, style, i = 0 }) => (
  <Animated.View entering={FadeIn.duration(180)} layout={move} style={[s.card, style]}>{children}</Animated.View>
);
// Anything tappable springs in slightly under the finger.
export function Press({ children, style, outer, onPress, disabled, ...p }) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const to = (v) => { scale.value = withSpring(v, { damping: 18, stiffness: 320 }); };
  return (
    <Pressable accessibilityRole="button" {...p} style={outer} disabled={disabled} onPress={onPress} onPressIn={() => to(0.96)} onPressOut={() => to(1)}>
      <Animated.View style={[style, anim]}>{children}</Animated.View>
    </Pressable>
  );
}
export function Bar({ part, color = C.violet }) {
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(part, { duration: 600 }); }, [part]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <View style={{ height: 8, borderRadius: 4, backgroundColor: C.chip }}><Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: color }, anim]} /></View>;
}
// Pulsing placeholders while a screen loads.
export function Skeleton({ rows = 3 }) {
  const o = useSharedValue(0.4);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 700 }), -1, true); }, []);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View accessibilityLabel="Loading" style={[{ gap: 12 }, anim]}>
      {Array.from({ length: rows }, (_, i) => <View key={i} style={{ height: 68, borderRadius: 20, backgroundColor: C.card }} />)}
    </Animated.View>
  );
}
export function useCountUp(target, ms = 600) {
  const [value, setValue] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const from = last.current, start = Date.now();
    let frame;
    const step = () => {
      const k = Math.min(1, (Date.now() - start) / ms);
      last.current = Math.round(from + (target - from) * (1 - (1 - k) ** 3));
      setValue(last.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}
export const H = ({ children }) => <Text maxFontSizeMultiplier={1.4} style={[s.h, face(700)]}>{children}</Text>;
export function T({ children, muted, style }) {
  const flat = StyleSheet.flatten([{ color: muted ? C.muted : C.text, fontSize: muted ? 13 : 15 }, style]);
  // Headline numbers are already big, so only reading sizes grow.
  const size = flat.fontSize < 28 ? flat.fontSize * scale : flat.fontSize;
  return <Text maxFontSizeMultiplier={1.4} style={[flat, { fontSize: size }, face(flat.fontWeight || 400)]}>{children}</Text>;
}
export const Err = ({ children }) => (children ? <Text accessibilityRole="alert" style={{ color: C.red }}>{children}</Text> : null);
export const Btn = ({ title, onPress, quiet, disabled, small }) => (
  <Press disabled={disabled} onPress={() => { tap(); onPress(); }}
    style={[s.btn, small && s.small, quiet && { backgroundColor: C.chip }, disabled && { opacity: 0.6 }]}>
    <Text maxFontSizeMultiplier={1.4} style={[s.btnText, face(600), quiet && { color: C.text }, small && { fontSize: 13 }]}>{title}</Text>
  </Press>
);
export const Chips = ({ options, value, onChange, label = (x) => x }) => (
  <Animated.View layout={move} style={s.chips}>
    {options.map((o) => {
      const on = Array.isArray(value) ? value.includes(o) : value === o;
      return (
        <Press key={o} accessibilityState={{ selected: on }} onPress={() => { tap(); onChange(o); }} style={[s.chip, on && { backgroundColor: C.violet }]}>
          <Text maxFontSizeMultiplier={1.4} style={[{ color: on ? '#fff' : C.text, fontSize: 14 }, face(600)]}>{label(o)}</Text>
        </Press>
      );
    })}
  </Animated.View>
);
// Tabs inside a screen, with a highlight that slides to the chosen one.
export function Segmented({ options, value, onChange, label }) {
  const [width, setWidth] = useState(0);
  const each = width / options.length;
  const x = useSharedValue(0);
  useEffect(() => { x.value = withSpring(options.indexOf(value) * each, { damping: 22, stiffness: 260 }); }, [value, each]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={{ backgroundColor: C.chip, borderRadius: 24, padding: 4 }}>
      <View style={{ flexDirection: 'row' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: each, borderRadius: 20, backgroundColor: C.violet }, anim]} />}
        {options.map((o) => (
          <Pressable key={o} accessibilityRole="tab" accessibilityState={{ selected: o === value }} onPress={() => { tap(); onChange(o); }} style={{ flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[{ color: o === value ? '#fff' : C.muted, fontSize: 13 }, face(600)]}>{label(o)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
// A settings-style line that opens something.
export const Row = ({ icon, title, sub, onPress }) => (
  <Press onPress={() => { tap(); onPress(); }} style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
    {icon && <Icon name={icon} color={C.lilac} />}
    <View style={{ flex: 1 }}><T style={{ fontWeight: '600' }}>{title}</T>{!!sub && <T muted>{sub}</T>}</View>
    <T muted style={{ fontSize: 22 }}>›</T>
  </Press>
);
export const Head = ({ title, action, onPress }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
    <H>{title}</H>
    {action && <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 16 }}><T style={{ color: C.lilac, fontWeight: '600' }}>{action}</T></Pressable>}
  </View>
);
export const Field = ({ label, ...p }) => (
  <View style={{ gap: 6 }}>
    <T muted>{label}</T>
    <TextInput accessibilityLabel={label} placeholderTextColor={C.muted} style={[s.input, face(400)]} {...p} />
  </View>
);
const makeStyles = () => StyleSheet.create({
  screen: { paddingHorizontal: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { backgroundColor: C.card, borderRadius: 24, padding: 16, gap: 10 },
  h: { color: C.text, fontSize: 19, marginTop: 8 },
  btn: { backgroundColor: C.violet, borderRadius: 18, minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  small: { minHeight: 44, paddingHorizontal: 14 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: C.chip, borderRadius: 22, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 16, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, minHeight: 48, fontSize: 16 },
});
// Styles read the palette when built, so they are rebuilt when the theme changes.
let s, built;
export function restyle(mode = 'dark') { if (built !== mode) { s = makeStyles(); built = mode; } }
restyle();
