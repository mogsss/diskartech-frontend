import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { getSalaryLabel, getSalaryUnit } from '@/utils/jobRate';
import ApplicationSection from '@/components/student/application-details/ApplicationSection';
import WeeklyScheduleSummary from '@/components/schedule/WeeklyScheduleSummary';
import ScheduleMatchNotice from '@/components/schedule/ScheduleMatchNotice';
import { scheduleDraft, weeklyHours } from '@/utils/weeklySchedule';

interface JobOverviewCardProps {
  job: any;
  appliedDate?: string;
  cleanDays: string;
  embedded?: boolean;
}

function parseList(value: unknown): string[] {
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch { return value.trim() ? [value.trim()] : []; }
  }
  if (typeof parsed === 'string') return parsed.trim() ? [parsed.trim()] : [];
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
}

export default function JobOverviewCard({ job, cleanDays, embedded }: JobOverviewCardProps) {
  const { colors, isDark } = useDarkMode();
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [descriptionOverflows, setDescriptionOverflows] = useState(false);
  if (!job) return null;
  const amount = Number(job.salary);
  const hasRate = job.salary !== null && job.salary !== undefined && String(job.salary).trim() !== '' && Number.isFinite(amount);
  const requirements = parseList(job.requirements);
  const skills = parseList(job.skills);
  const days = parseList(job.available_days ?? cleanDays).join(', ') || 'Not specified';
  const schedule = scheduleDraft(job.schedule_slots, parseList(job.available_days ?? cleanDays), job.time_slot || '');
  const hours = weeklyHours(schedule.slots).toLocaleString('en-PH', { maximumFractionDigits: 1 });
  const scheduleSummary = schedule.days.length
    ? `${schedule.days.length} work ${schedule.days.length === 1 ? 'day' : 'days'}${schedule.slots.length ? ` · ${hours} hrs/week` : ''}`
    : days;
  const description = job.description || 'No description provided for this opening.';
  const accent = isDark ? '#FF6666' : colors.primary;
  return (
    <ApplicationSection title="Job details" icon="work-outline" embedded={embedded}>
      <View className="mb-4">
        <Text className="text-[11px] mb-1" style={{ color: colors.textSecondary }}>{getSalaryLabel(job.salary_type)}</Text>
        <View className="flex-row items-baseline gap-2">
          <Text className="text-2xl font-bold tracking-tight" style={{ color: colors.text, flexShrink: 1 }}>{hasRate ? '\u20B1' + amount.toLocaleString('en-PH', { maximumFractionDigits: 2 }) : 'Not specified'}</Text>
          {hasRate && <Text className="text-xs" style={{ color: colors.textSecondary }}>{getSalaryUnit(job.salary_type, 'long')}</Text>}
        </View>
      </View>
      <View className="border-t pt-4" style={{ borderTopColor: colors.border }}>
        <TouchableOpacity onPress={() => setScheduleExpanded(value => !value)} activeOpacity={0.75}
          accessibilityRole="button" accessibilityLabel="Work schedule" accessibilityState={{ expanded: scheduleExpanded }}
          accessibilityHint="Show or hide the work hours for each day" className="flex-row items-center gap-3" style={{ minHeight: 48 }}>
          <View className="flex-1">
            <Text className="text-sm font-semibold mb-1" style={{ color: colors.text }}>Work schedule</Text>
            <Text className="text-xs leading-5" style={{ color: colors.textSecondary }}>{scheduleSummary}</Text>
          </View>
          <MaterialIcons name={scheduleExpanded ? 'expand-less' : 'expand-more'} size={22} color={accent} />
        </TouchableOpacity>
        <ScheduleMatchNotice match={job.schedule_match} />
        {scheduleExpanded && <View className="mt-3">
          {schedule.slots.length > 0 ? <WeeklyScheduleSummary slots={schedule.slots} divided /> :
          <View className="gap-3">
            <View>
              <Text className="text-[11px] mb-1" style={{ color: colors.textSecondary }}>Work days</Text>
              <Text className="text-sm font-medium leading-5" style={{ color: colors.text }}>{days}</Text>
            </View>
            <View>
              <Text className="text-[11px] mb-1" style={{ color: colors.textSecondary }}>Time slot</Text>
              <Text className="text-sm font-medium leading-5" style={{ color: colors.text }}>{job.time_slot || 'Not specified'}</Text>
            </View>
          </View>
          }
        </View>}
      </View>
      <View className="border-t pt-4 mt-4" style={{ borderTopColor: colors.border }}>
        <Text className="text-sm font-semibold mb-2" style={{ color: colors.text }}>About the role</Text>
        <View>
          <Text className="text-sm leading-6" style={{ color: colors.text }} numberOfLines={descriptionExpanded ? undefined : 4} ellipsizeMode="tail">{description}</Text>
          <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 }}>
            <Text className="text-sm leading-6" onTextLayout={event => setDescriptionOverflows(event.nativeEvent.lines.length > 4)}>{description}</Text>
          </View>
        </View>
        {descriptionOverflows && <TouchableOpacity onPress={() => setDescriptionExpanded(value => !value)} activeOpacity={0.75}
          accessibilityRole="button" accessibilityLabel={descriptionExpanded ? 'See less about the role' : 'See more about the role'}
          accessibilityState={{ expanded: descriptionExpanded }} className="flex-row items-center gap-1 self-start" style={{ minHeight: 44 }}>
          <Text className="text-xs font-semibold" style={{ color: accent }}>{descriptionExpanded ? 'See less' : 'See more'}</Text>
          <MaterialIcons name={descriptionExpanded ? 'expand-less' : 'expand-more'} size={18} color={accent} />
        </TouchableOpacity>}
      </View>
      {requirements.length > 0 && (
        <View className="border-t pt-4 mt-4" style={{ borderTopColor: colors.border }}>
          <Text className="text-sm font-semibold mb-3" style={{ color: colors.text }}>Requirements</Text>
          <View className="gap-3">
            {requirements.map((requirement, index) => (
              <View key={index} className="flex-row items-start gap-2.5">
                <MaterialIcons name="check-circle-outline" size={16} color={accent} style={{ marginTop: 2 }} />
                <Text className="flex-1 text-sm leading-5" style={{ color: colors.text }}>{requirement}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      {skills.length > 0 && (
        <View className="border-t pt-4 mt-4" style={{ borderTopColor: colors.border }}>
          <Text className="text-sm font-semibold mb-3" style={{ color: colors.text }}>Skills needed</Text>
          <View className="flex-row flex-wrap gap-2">
            {skills.map((skill, index) => (
              <View key={index} className="rounded-lg px-3 py-2" style={{ maxWidth: '100%', backgroundColor: isDark ? colors.background : '#F1F5F9' }}>
                <Text className="text-xs font-medium leading-4" style={{ color: colors.text, flexShrink: 1 }}>{skill}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </ApplicationSection>
  );
}
