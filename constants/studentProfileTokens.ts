import { studentHomeTheme, studentHomeTokens } from './studentHomeTokens';
import type { ThemeColors } from '@/hooks/useDarkMode';
import { Colors } from './colors';

export const studentProfileTokens = {
  ...studentHomeTokens,
  space: { ...studentHomeTokens.space, card: 20, section: 24, small: 8, tiny: 4 },
  radius: { card: 24, control: 14, badge: 8 },
  type: {
    name: { fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6 },
    section: { fontSize: 17, lineHeight: 25, fontWeight: '600', letterSpacing: -0.25 },
    body: { fontSize: 15, lineHeight: 23 },
    label: { fontSize: 13, lineHeight: 20 },
    action: { fontSize: 14, lineHeight: 22, fontWeight: '600' },
    eyebrow: { fontSize: 11, lineHeight: 18, fontWeight: '700', letterSpacing: 1.6 },
  },
  control: { minHeight: 48, borderRadius: 14 },
  contentWidth: 640,
  status: {
    light: { warning: '#92400E', danger: '#B91C1C', success: '#166534' },
    dark: { warning: '#FCD34D', danger: '#FCA5A5', success: '#86EFAC' },
  },
} as const;

export function studentProfileTheme(colors: ThemeColors, isDark: boolean) {
  return {
    ...studentHomeTheme(colors, isDark),
    primary: isDark ? '#FF6666' : '#DA1C2E',
    actionBackground: '#E5252A',
    navigationAccent: isDark ? colors.accent : Colors.primary,
    primaryForeground: '#FFFFFF',
    mutedForeground: isDark ? '#A8B5C8' : '#526176',
    accentSurface: isDark ? '#3A242E' : '#FFF1F2',
    positiveSurface: isDark ? '#17372F' : '#ECFDF5',
    verifiedIcon: isDark ? '#22C55E' : '#166534',
  };
}
