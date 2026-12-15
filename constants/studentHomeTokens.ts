import type { ThemeColors } from '@/hooks/useDarkMode';

/** Native equivalents of shadcn's semantic surface/foreground pairs. */
export const studentHomeTokens = {
  space: { page: 20, section: 24, card: 16, gap: 12 },
  radius: { card: 16, control: 12, badge: 6 },
  type: { title: 26, section: 17, body: 14, label: 12, salary: 22 },
};

export function studentHomeTheme(colors: ThemeColors, isDark: boolean) {
  return {
    background: colors.background,
    card: colors.surface,
    foreground: colors.text,
    mutedForeground: colors.textSecondary,
    border: colors.border,
    muted: isDark ? '#263449' : '#EEF2F6',
    primary: colors.primary,
    primaryForeground: '#FFFFFF',
    accent: colors.primary,
    accentSurface: isDark ? '#422029' : '#FEF2F2',
    success: isDark ? '#86EFAC' : '#166534',
  };
}
