import { useState } from 'react';
import { Pressable } from 'react-native';
import { Text } from '@/core/components/Text';
import { showError } from '@/core/errors';
import { t } from '@/core/i18n';
import { fonts, radius, useTheme } from '@/core/theme';
import { social } from '@/data/social';

export function FollowButton({
  userId,
  initial = false,
  small,
  onChange,
}: {
  userId: string;
  initial?: boolean;
  small?: boolean;
  onChange?: (following: boolean, followerCount: number) => void;
}) {
  const c = useTheme();
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    const next = !following;
    setFollowing(next);
    try {
      const r = await social.follow(userId, next);
      onChange?.(r.following, r.followerCount);
    } catch (e) {
      setFollowing(!next);
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      onPress={() => void toggle()}
      disabled={busy}
      accessibilityRole="button"
      aria-pressed={following}
      style={({ pressed }) => ({
        height: small ? 34 : 42,
        paddingHorizontal: small ? 14 : 20,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: following ? 'transparent' : c.primary,
        borderWidth: 1,
        borderColor: following ? c.border : c.primary,
        opacity: pressed ? 0.85 : 1,
      })}>
      <Text variant="small" style={{ color: following ? c.text : '#fff', fontFamily: fonts.bold }}>
        {following ? t('followingBtn') : t('follow')}
      </Text>
    </Pressable>
  );
}
