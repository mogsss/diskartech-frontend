import React from 'react';
import { Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { jobDetailsTokens as tokens } from '@/constants/jobDetailsTokens';

export default function DetailSection({ title, icon, children, badge, card = false }: {
  title: string; icon: keyof typeof MaterialIcons.glyphMap; children: React.ReactNode; badge?: React.ReactNode; card?: boolean;
}) {
  const { colors } = useDarkMode();
  return <View style={card
    ? { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: tokens.radius.card, borderCurve: 'continuous', padding: tokens.space.card, marginTop: tokens.space.section }
    : { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: tokens.space.section, marginTop: tokens.space.section }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.small, marginBottom: tokens.space.gap }}>
      <MaterialIcons name={icon} size={17} color={colors.primary} accessible={false} />
      <Text accessibilityRole="header" style={[tokens.type.section, { flex: 1, color: colors.text }]}>{title}</Text>
      {badge}
    </View>
    {children}
  </View>;
}
