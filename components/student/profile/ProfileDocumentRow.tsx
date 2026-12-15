import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { studentProfileTheme, studentProfileTokens as tokens } from '@/constants/studentProfileTokens';

export default function ProfileDocumentRow({ title, actionTitle, filename, icon, statusLabel, statusColor, statusIcon, uploaded, locked, busy, divided, onView, onUpload }: {
  title: string; actionTitle: string; filename?: string | null; icon: keyof typeof MaterialIcons.glyphMap;
  statusLabel: string; statusColor: string; statusIcon: keyof typeof MaterialIcons.glyphMap;
  uploaded: boolean; locked: boolean; busy: boolean; divided: boolean; onView: () => void; onUpload: () => void;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentProfileTheme(colors, isDark);
  return <View style={{ paddingVertical: tokens.space.gap, ...(divided ? { borderTopWidth: 1, borderTopColor: theme.border } : {}) }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.small }}>
      <View style={{ width: 40, height: 44, borderRadius: 10, backgroundColor: theme.muted, alignItems: 'center', justifyContent: 'center' }}>
        <MaterialIcons name={icon} size={22} color={theme.mutedForeground} accessible={false} />
      </View>
      <View style={{ flex: 1, gap: tokens.space.tiny }}>
        <Text style={[tokens.type.section, { color: theme.foreground }]}>{title}</Text>
        <Text numberOfLines={1} style={[tokens.type.label, { color: theme.mutedForeground }]}>{filename || 'No file uploaded'}</Text>
      </View>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.small, marginTop: tokens.space.small }}>
      <View style={{ flex: 1, minWidth: 100, flexDirection: 'row', alignItems: 'center', gap: tokens.space.tiny }}>
        <MaterialIcons name={statusIcon} size={14} color={statusColor} accessible={false} />
        <Text style={[tokens.type.label, { flexShrink: 1, color: statusColor }]}>{statusLabel}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.space.tiny }}>
        {uploaded && <TouchableOpacity accessibilityRole="button" accessibilityLabel={`View ${actionTitle}`} onPress={onView} activeOpacity={0.75} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="visibility" size={18} color={theme.primary} accessible={false} /></TouchableOpacity>}
        {!locked && <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${uploaded ? 'Replace' : 'Upload'} ${actionTitle}`} onPress={onUpload} disabled={busy} accessibilityState={{ disabled: busy }} activeOpacity={0.75} style={{ ...tokens.control, flexDirection: 'row', alignItems: 'center', gap: tokens.space.tiny, paddingHorizontal: tokens.space.small, opacity: busy ? 0.5 : 1 }}>
          <MaterialIcons name={uploaded ? 'sync' : 'file-upload'} size={16} color={theme.primary} accessible={false} /><Text style={[tokens.type.action, { color: theme.primary }]}>{uploaded ? 'Replace' : 'Upload'}</Text>
        </TouchableOpacity>}
      </View>
    </View>
  </View>;
}
