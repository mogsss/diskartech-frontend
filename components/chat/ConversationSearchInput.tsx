import React, { useState } from 'react';
import { TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { messagesTheme } from '@/constants/messagesTokens';

export default function ConversationSearchInput({ value, onChangeText, onSearch, editable = true }: {
  value: string; onChangeText: (value: string) => void; onSearch: () => void; editable?: boolean;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = messagesTheme(colors, isDark);
  const [focused, setFocused] = useState(false);
  return <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingLeft: 14,
    paddingRight: value ? 2 : 14, gap: 10, backgroundColor: theme.searchSurface,
    borderWidth: 1, borderColor: focused ? theme.accent : 'transparent', opacity: editable ? 1 : 0.6 }}>
    <MaterialIcons name="search" size={22} color={focused ? theme.accent : theme.secondary} accessible={false} />
    <TextInput value={value} onChangeText={onChangeText} editable={editable} accessibilityLabel="Search conversations"
      placeholder="Search name or message" placeholderTextColor={theme.secondary}
      autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={onSearch}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={{ flex: 1, minWidth: 0, minHeight: 50, paddingVertical: 12, paddingHorizontal: 0, fontSize: 16, lineHeight: 24, color: theme.foreground }} />
    {!!value && <TouchableOpacity onPress={() => onChangeText('')} disabled={!editable} activeOpacity={0.7}
      accessibilityRole="button" accessibilityLabel="Clear conversation search" accessibilityState={{ disabled: !editable }}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialIcons name="close" size={19} color={theme.secondary} accessible={false} />
    </TouchableOpacity>}
  </View>;
}
