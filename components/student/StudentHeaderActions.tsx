import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useUnreadNotifications } from '@/hooks/useUnreadNotifications';

function HeaderActions() {
  const { colors, isDark, toggleDarkMode } = useDarkMode();
  const { hasUnread } = useUnreadNotifications();

  return (
    <View className="flex-row items-center shrink-0">
      <TouchableOpacity onPress={() => { void toggleDarkMode(); }} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'} className="w-12 h-12 items-center justify-center">
        <MaterialIcons name={isDark ? 'light-mode' : 'dark-mode'} size={23} color={colors.text} style={{ transform: [{ translateX: 4 }] }} />
      </TouchableOpacity>
      <TouchableOpacity onPress={() => router.push('/notifications')} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={hasUnread ? 'Notifications, unread updates' : 'Notifications'} className="w-12 h-12 items-center justify-center">
        <MaterialIcons name="notifications-none" size={23} color={colors.text} />
        {hasUnread && <View className="absolute top-2.5 right-3 w-2 h-2 rounded-full border-2" style={{ backgroundColor: colors.primary, borderColor: colors.background }} />}
      </TouchableOpacity>
    </View>
  );
}

export default function StudentHeaderActions() {
  const focused = useIsFocused();
  // Keep notification listeners on the visible tab only.
  return focused ? <HeaderActions /> : <View style={{ width: 96, height: 48 }} />;
}
