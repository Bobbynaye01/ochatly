import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { fonts, radius, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

/** Bloc de réglages avec un titre facultatif et une note en dessous. */
export function SettingsGroup({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <Text variant="tiny" tone="muted" style={styles.title}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.divider }]}>{children}</View>
      {note ? (
        <Text variant="tiny" tone="muted" style={{ paddingHorizontal: 4 }}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

function IconBox({ icon, color }: { icon: IconName; color: string }) {
  return (
    <View style={[styles.iconBox, { backgroundColor: `${color}22` }]}>
      <Icon name={icon} size={19} color={color} />
    </View>
  );
}

/** Ligne qui ouvre un écran (ou fait une action). */
export function NavRow({
  icon,
  color,
  label,
  body,
  value,
  onPress,
  danger,
  first,
}: {
  icon: IconName;
  color?: string;
  label: string;
  body?: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
  first?: boolean;
}) {
  const c = useTheme();
  const col = danger ? c.alert : (color ?? c.primaryLight);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider }, pressed && { backgroundColor: c.bar }]}>
      <IconBox icon={icon} color={col} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" style={danger ? { color: c.alert } : undefined}>
          {label}
        </Text>
        {body ? (
          <Text variant="small" tone="muted">
            {body}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="small" tone="secondary">
          {value}
        </Text>
      ) : null}
      {!danger ? <Icon name="chevron-forward" size={18} color={c.textMuted} /> : null}
    </Pressable>
  );
}

/** Interrupteur on/off. */
export function ToggleRow({
  icon,
  color,
  label,
  body,
  value,
  onChange,
  first,
}: {
  icon?: IconName;
  color?: string;
  label: string;
  body?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  first?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={[styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider }]}>
      {icon ? <IconBox icon={icon} color={color ?? c.primaryLight} /> : null}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {body ? (
          <Text variant="small" tone="muted">
            {body}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ false: c.border, true: c.primary }}
        thumbColor="#FFFFFF"
        {...({ activeThumbColor: '#FFFFFF' } as object)}
      />
    </View>
  );
}

/** Choix exclusif dans une liste (boutons radio). */
export function ChoiceGroup<T extends string>({
  title,
  options,
  value,
  onChange,
  note,
}: {
  title: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  note?: string;
}) {
  const c = useTheme();
  return (
    <SettingsGroup title={title} note={note}>
      <View accessibilityRole="radiogroup">
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              aria-checked={on}
              style={({ pressed }) => [styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider }, pressed && { backgroundColor: c.bar }]}>
              <Text variant="bodyStrong" style={{ flex: 1, color: on ? c.text : c.textSecondary, fontFamily: on ? fonts.bold : fonts.medium }}>
                {o.label}
              </Text>
              <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.primary : c.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </SettingsGroup>
  );
}

/** Sélecteur en pastilles (langue, thème). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const c = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            aria-checked={on}
            style={[styles.segment, on && { backgroundColor: c.primary }]}>
            <Text variant="small" style={{ color: on ? '#fff' : c.textSecondary, fontFamily: fonts.bold }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { textTransform: 'uppercase', letterSpacing: 0.8, fontFamily: fonts.bold, paddingHorizontal: 4 },
  group: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 56, paddingVertical: 8 },
  iconBox: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', borderRadius: radius.button, borderWidth: 1, padding: 4 },
  segment: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
