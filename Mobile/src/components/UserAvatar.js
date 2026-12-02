import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

function getInitials(displayName, username) {
  const src = String(displayName || username || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export default function UserAvatar({
  avatarUrl,
  displayName,
  username,
  role,
  size = 38,
  borderColor,
}) {
  const { colors } = useTheme();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const activeBlue = colors.link || colors.primary;
  const isAdmin = role === 'admin';
  const radius = size / 2;
  const cleanUrl = avatarUrl ? String(avatarUrl).trim() : '';

  if (cleanUrl && !imgError) {
    return (
      <Image
        source={{ uri: cleanUrl }}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: 1.5,
          borderColor: borderColor || colors.border,
          backgroundColor: colors.surfaceVariant,
        }}
      />
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: 1.5,
          borderColor: borderColor || colors.border,
          backgroundColor: isAdmin ? colors.dangerLight : colors.primaryLight,
        },
      ]}
    >
      <Text
        style={{
          fontSize: Math.max(11, Math.round(size * 0.36)),
          fontWeight: '700',
          color: isAdmin ? colors.danger : activeBlue,
        }}
      >
        {getInitials(displayName, username)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

