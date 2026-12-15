import type { ThemeColors } from '@/hooks/useDarkMode';
import { Colors } from './colors';

export const employerDashboardTokens = {
  contentWidth: 720,
  page: 12,
  radius: 20,
  type: {
    name: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5 },
    section: { fontSize: 17, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 },
    body: { fontSize: 14, lineHeight: 22 },
    label: { fontSize: 12, lineHeight: 18 },
    action: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
    value: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
  },
} as const;

export function employerDashboardTheme(colors: ThemeColors, isDark: boolean) {
  return {
    background: colors.background,
    surface: colors.surface,
    foreground: colors.text,
    secondary: isDark ? '#A8B5C8' : '#526176',
    border: colors.border,
    primary: Colors.primary,
    onPrimary: '#FFFFFF',
    actionText: isDark ? '#FF6666' : Colors.primary,
    accentSurface: isDark ? '#3A242E' : '#FFF1F2',
    accentBorder: isDark ? '#793C46' : '#FECDD3',
    muted: isDark ? '#263449' : '#F1F5F9',
    success: isDark ? '#22C55E' : '#15803D',
    successSurface: isDark ? '#17372F' : '#F0FDF4',
  };
}
