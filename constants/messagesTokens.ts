import type { ThemeColors } from '@/hooks/useDarkMode';
import { Colors } from './colors';

export const messagesTokens = {
  contentWidth: 720,
  page: 16,
  avatarSize: 52,
  type: {
    title: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
    name: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
    preview: { fontSize: 13, lineHeight: 20 },
    label: { fontSize: 12, lineHeight: 18 },
    action: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
  },
} as const;

export function messagesTheme(colors: ThemeColors, isDark: boolean) {
  return {
    background: colors.surface,
    foreground: colors.text,
    secondary: isDark ? '#A8B5C8' : '#526176',
    border: colors.border,
    accent: Colors.primary,
    accentText: isDark ? colors.text : Colors.primary,
    accentSurface: isDark ? '#3A242E' : '#FFF1F2',
    unreadSurface: isDark ? '#302632' : '#FFF7F7',
    searchSurface: isDark ? '#273449' : '#F1F5F9',
    selectedSurface: isDark ? '#422B36' : '#FFE7E9',
    avatarSurface: isDark ? '#334155' : '#EEF2F6',
    verified: isDark ? '#22C55E' : '#15803D',
    button: Colors.primary,
    onButton: '#FFFFFF',
  };
}
