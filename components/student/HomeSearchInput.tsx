import React, { useState } from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { studentHomeTheme, studentHomeTokens as tokens } from '@/constants/studentHomeTokens';

export default function HomeSearchInput({ value, onChangeText, onFilter }: {
  value: string;
  onChangeText: (value: string) => void;
  onFilter: () => void;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentHomeTheme(colors, isDark);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, borderWidth: 1, borderRadius: tokens.radius.control, borderColor: focused ? theme.primary : theme.border, backgroundColor: theme.card }}>
        <MaterialIcons name="search" size={21} color={theme.mutedForeground} />
        <TextInput accessibilityLabel="Search jobs, skills or employers" placeholder="Job title, skill or employer" placeholderTextColor={theme.mutedForeground} value={value} onChangeText={onChangeText} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} returnKeyType="search" style={{ flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 12, fontSize: tokens.type.body, color: theme.foreground }} />
        {!!value && <TouchableOpacity onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialIcons name="close" size={18} color={theme.mutedForeground} /></TouchableOpacity>}
      </View>
      <TouchableOpacity onPress={onFilter} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Open job search and filters" style={{ width: 50, minHeight: 50, borderRadius: tokens.radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary }}>
        <MaterialIcons name="tune" size={21} color={theme.primaryForeground} />
      </TouchableOpacity>
    </View>
  );
}
