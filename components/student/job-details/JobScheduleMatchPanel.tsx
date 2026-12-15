import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { ScheduleMatch } from '@/components/schedule/ScheduleMatchNotice';
import { useDarkMode } from '@/hooks/useDarkMode';
import { studentHomeTheme } from '@/constants/studentHomeTokens';
import { jobDetailsTokens as tokens } from '@/constants/jobDetailsTokens';

const messages = {
  full: { title: 'Full schedule match', icon: 'event-available', description: 'Your saved schedule covers all required work hours.' },
  partial: { title: 'Partial schedule match', icon: 'event-note', description: 'Some hours fall outside your saved availability or overlap existing work. Review them before applying.' },
  conflict: { title: 'Schedule conflict', icon: 'event-busy', description: 'These hours do not fit your saved availability or overlap existing work. Review your schedule before applying.' },
  unknown: { title: 'Schedule not compared', icon: 'event-note', description: 'Work hours or saved availability are incomplete. Check both before applying.' },
} as const;

export default function JobScheduleMatchPanel({ match, onReview }: { match?: ScheduleMatch; onReview: () => void }) {
  const { colors, isDark } = useDarkMode();
  const theme = studentHomeTheme(colors, isDark);
  if (!match) return null;
  const status = Object.prototype.hasOwnProperty.call(messages, match.status) ? match.status : 'unknown';
  const message = messages[status];
  const palette = status === 'unknown'
    ? { background: theme.muted, foreground: theme.foreground }
    : tokens.scheduleStatus[isDark ? 'dark' : 'light'][status];
  const showPercentage = status !== 'unknown' && typeof match.percentage === 'number'
    && Number.isFinite(match.percentage) && match.percentage >= 0 && match.percentage <= 100;

  return <View style={{ backgroundColor: palette.background, borderRadius: tokens.radius.control, padding: tokens.space.gap, gap: tokens.space.small, marginBottom: tokens.space.card }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.small }}>
      <MaterialIcons name={message.icon} size={20} color={palette.foreground} accessible={false} />
      <View style={{ flex: 1, gap: tokens.space.tiny }}>
        <Text style={[tokens.type.action, { color: palette.foreground }]}>{message.title}</Text>
        <Text style={[tokens.type.label, { color: palette.foreground }]}>{message.description}</Text>
        {showPercentage && <Text style={[tokens.type.label, { color: palette.foreground, fontWeight: '600' }]}>{Math.round(match.percentage!)}% of required hours covered</Text>}
      </View>
    </View>
    {status !== 'full' && <TouchableOpacity onPress={onReview} accessibilityRole="button" accessibilityLabel="Review saved availability in Profile" activeOpacity={0.7}
      style={{ ...tokens.control, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.small, alignSelf: 'flex-start' }}>
      <Text style={[tokens.type.action, { color: palette.foreground, textDecorationLine: 'underline' }]}>{status === 'unknown' ? 'Update availability' : 'Review availability'}</Text>
      <MaterialIcons name="arrow-forward" size={16} color={palette.foreground} accessible={false} />
    </TouchableOpacity>}
  </View>;
}
