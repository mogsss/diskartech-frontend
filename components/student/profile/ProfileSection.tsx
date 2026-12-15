import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { studentProfileTheme, studentProfileTokens as tokens } from '@/constants/studentProfileTokens';
import { Colors } from '@/constants/colors';

export default function ProfileSection({ title, icon, description, children, action, onAction, actionLabel, collapsible = false, defaultExpanded = true, accentTitle = false }: {
  title: string; icon: keyof typeof MaterialIcons.glyphMap; description?: string; children: React.ReactNode;
  action?: string; onAction?: () => void; actionLabel?: string; collapsible?: boolean; defaultExpanded?: boolean;
  accentTitle?: boolean;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentProfileTheme(colors, isDark);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const open = !collapsible || expanded;
  const heading = <>
    <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialIcons name={icon} size={22} color={Colors.primary} accessible={false} />
    </View>
    <View style={{ flex: 1, gap: tokens.space.tiny }}>
      <Text accessibilityRole="header" style={[tokens.type.section, { color: accentTitle ? Colors.primary : theme.foreground }]}>{title}</Text>
      {!!description && <Text style={[tokens.type.label, { color: theme.mutedForeground }]}>{description}</Text>}
    </View>
    {collapsible && <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={20} color={colors.textSecondary} accessible={false} />}
  </>;
  const headingStyle = { flex: 1, minHeight: 48, flexDirection: 'row' as const, alignItems: 'center' as const, gap: tokens.space.small };
  return <View style={{ borderBottomWidth: 1, borderColor: theme.border, paddingBottom: tokens.space.small, marginBottom: tokens.space.section }}>
    <View style={{ paddingHorizontal: 0, paddingTop: 0, paddingBottom: open ? tokens.space.gap : tokens.space.card, flexDirection: 'row', alignItems: 'center', gap: tokens.space.small }}>
      {collapsible ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${expanded ? 'Hide' : 'Show'} ${title}`} accessibilityState={{ expanded }} aria-expanded={expanded} activeOpacity={0.75} onPress={() => setExpanded(!expanded)} style={headingStyle}>{heading}</TouchableOpacity> : <View style={headingStyle}>{heading}</View>}
      {onAction && <TouchableOpacity accessibilityRole="button" accessibilityLabel={actionLabel || `${action} ${title}`} onPress={onAction} activeOpacity={0.75} style={{ ...tokens.control, minWidth: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: tokens.space.small }}>
        <Text style={[tokens.type.action, { color: Colors.primary }]}>{action}</Text>
      </TouchableOpacity>}
    </View>
    {open && <View style={{ paddingHorizontal: 0, paddingBottom: tokens.space.card, paddingTop: tokens.space.tiny }}>{children}</View>}
  </View>;
}
