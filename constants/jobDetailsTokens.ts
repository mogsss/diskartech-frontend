import { studentHomeTokens } from './studentHomeTokens';

/** Extends the Student Home scale so both ends of the job flow share a system. */
export const jobDetailsTokens = {
  ...studentHomeTokens,
  space: { ...studentHomeTokens.space, page: 20, section: 24, titlePanel: 28, small: 8, tiny: 4, large: 24 },
  summary: {
    padding: 20,
    overhang: 12,
    avatarSize: 44,
    actionHeight: 52,
    badgeForeground: { light: '#B91C1C', dark: '#FFFFFF' },
    employer: { fontSize: 14, lineHeight: 22, fontWeight: '600' },
    label: { fontSize: 13, lineHeight: 20 },
    action: { fontSize: 14, lineHeight: 22, fontWeight: '600' },
  },
  radius: { ...studentHomeTokens.radius, card: 12, control: 10 },
  type: {
    title: { fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.4 },
    section: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
    body: { fontSize: 13, lineHeight: 21 },
    label: { fontSize: 12, lineHeight: 18 },
    action: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
    rate: { fontSize: 24, lineHeight: 32, fontWeight: '600', letterSpacing: -0.4 },
  },
  control: { minHeight: 48, borderRadius: 10 },
  actionContentOffset: 2,
  motion: { feedback: 150, easing: [0.23, 1, 0.32, 1] },
  scheduleStatus: {
    light: {
      full: { background: '#F0FDF4', foreground: '#166534' },
      partial: { background: '#FFFBEB', foreground: '#92400E' },
      conflict: { background: '#FEF2F2', foreground: '#B91C1C' },
    },
    dark: {
      full: { background: '#17352A', foreground: '#86EFAC' },
      partial: { background: '#3B2E16', foreground: '#FCD34D' },
      conflict: { background: '#42232A', foreground: '#FCA5A5' },
    },
  },
  contentWidth: 640,
  preview: { lines: 4, skills: 4, requirements: 3, schedule: 3 },
} as const;
