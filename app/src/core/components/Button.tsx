import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { blueShadow, radius, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  style?: ViewStyle;
}) {
  const c = useTheme();
  const primary = variant === 'primary';
  const fg = primary ? c.onPrimary : variant === 'ghost' ? c.primaryLight : c.text;
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        primary && { backgroundColor: c.primary, ...(disabled ? null : blueShadow(0.8)) },
        variant === 'secondary' && { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
        { opacity: disabled ? 0.45 : pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={20} color={fg} />}
          <Text variant="bodyStrong" style={{ color: fg }}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 56, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
