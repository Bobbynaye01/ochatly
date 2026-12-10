import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { fonts, radius, useTheme } from '../theme';
import { Text } from './Text';

/** Champ de saisie : bordure bleue et halo quand il est actif. */
export function TextField({
  label,
  labelHint,
  left,
  right,
  error,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { label?: string; labelHint?: string; left?: ReactNode; right?: ReactNode; error?: boolean }) {
  const c = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? c.alert : focused ? c.primary : c.border;
  return (
    <View style={{ gap: 8 }}>
      {label ? (
        <Text variant="small" tone="secondary">
          {label}
          {labelHint ? <Text variant="small" tone="muted">{`  ${labelHint}`}</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.box,
          { backgroundColor: c.surface, borderColor },
          focused && !error && haloStyle(c.primary),
        ]}>
        {left}
        <TextInput
          placeholderTextColor={c.textMuted}
          selectionColor={c.primary}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { color: c.text, textAlign: 'auto' }, style]}
        />
        {right}
      </View>
    </View>
  );
}

function haloStyle(color: string) {
  return Platform.select({
    web: { boxShadow: `0 0 0 4px ${color}33` },
    default: { shadowColor: color, shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 3 },
  });
}

const styles = StyleSheet.create({
  box: {
    minHeight: 54,
    borderRadius: radius.field,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 16, paddingVertical: 14, outlineStyle: 'none' } as never,
});
