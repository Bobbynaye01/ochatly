import { Text as RNText, type TextProps } from 'react-native';
import { type as typeScale, useTheme } from '../theme';

type Variant = keyof typeof typeScale;
type Tone = 'default' | 'secondary' | 'muted' | 'primary' | 'online' | 'alert' | 'onPrimary';

/** Texte de l'app : police Inter, tailles du cahier des charges, sens d'écriture automatique. */
export function Text({
  variant = 'body',
  tone = 'default',
  style,
  ...props
}: TextProps & { variant?: Variant; tone?: Tone }) {
  const c = useTheme();
  const color = {
    default: c.text,
    secondary: c.textSecondary,
    muted: c.textMuted,
    primary: c.primary,
    online: c.online,
    alert: c.alert,
    onPrimary: c.onPrimary,
  }[tone];
  return <RNText {...props} style={[typeScale[variant], { color, textAlign: 'auto' }, style]} />;
}
