import React, { useState } from 'react';
import { Text, TextInput, TextInputProps, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import type { useRegistrationKeyboard } from '@/hooks/useRegistrationKeyboard';
import { studentProfileTheme } from '@/constants/studentProfileTokens';

export type ProfileInput = 'companyName' | 'firstName' | 'middleName' | 'lastName' | 'phone' | 'school' | 'detailedAddress';
export type ProfileInputNavigation = ReturnType<typeof useRegistrationKeyboard<ProfileInput>>['inputNavigation'];

export function ProfileField({ label, required, inputRef, onFocus, onBlur, variant = 'default', ...input }: TextInputProps & { label: string; required?: boolean; inputRef?: (input: TextInput | null) => void; variant?: 'default' | 'student' | 'compact' }) {
  const { colors, isDark } = useDarkMode();
  const theme = studentProfileTheme(colors, isDark);
  const compact = variant !== 'default';
  const accentText = isDark ? colors.accent : colors.primary;
  const [focused, setFocused] = useState(false);
  return (
    <View className="gap-2">
      <Text className="text-xs font-semibold leading-5" style={{ color: colors.text, ...(compact ? { fontSize: 13, lineHeight: 20, fontWeight: '500' as const } : {}) }}>
        {label}{required && <Text style={{ color: accentText }}> *</Text>}
      </Text>
      <TextInput
        ref={inputRef}
        {...input}
        accessibilityLabel={`${label}${required ? ', required' : ''}`}
        autoCorrect={false}
        placeholderTextColor={compact ? theme.mutedForeground : colors.textSecondary}
        onFocus={event => { setFocused(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); onBlur?.(event); }}
        className={compact ? undefined : `rounded-xl border px-4 text-sm ${input.multiline ? 'min-h-24 py-3 leading-6' : 'h-14 py-3'}`}
        style={{
          color: colors.text,
          backgroundColor: compact ? theme.card : isDark ? colors.background : '#F8FAFC',
          borderColor: focused ? (compact ? theme.navigationAccent : accentText) : colors.border,
          textAlignVertical: input.multiline ? 'top' : 'center',
          opacity: input.editable === false ? 0.65 : 1,
          ...(compact ? { minHeight: input.multiline ? 96 : 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14, lineHeight: 22 } : {}),
        }}
      />
    </View>
  );
}

export function FormSection({ title, description, icon, children, headerOutside = false }: {
  title: string; description: string; icon: keyof typeof MaterialIcons.glyphMap;
  children: React.ReactNode; headerOutside?: boolean;
}) {
  const { colors } = useDarkMode();
  const header = <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 16 }}>
    <MaterialIcons name={icon} size={22} color={colors.primary} accessible={false} style={{ marginTop: 1 }} />
    <View style={{ flex: 1, gap: 4 }}>
      <Text accessibilityRole="header" style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: colors.text }}>{title}</Text>
      <Text style={{ fontSize: 12, lineHeight: 18, color: colors.textSecondary }}>{description}</Text>
    </View>
  </View>;
  const cardStyle = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 20, padding: 16 };
  return headerOutside ? <View>{header}<View style={[cardStyle, { gap: 16 }]}>{children}</View></View>
    : <View style={cardStyle}>{header}<View style={{ gap: 16 }}>{children}</View></View>;
}
