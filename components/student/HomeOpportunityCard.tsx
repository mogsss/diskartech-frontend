import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Avatar from '@/components/ui/Avatar';
import ScheduleMatchNotice from '@/components/schedule/ScheduleMatchNotice';
import { useDarkMode } from '@/hooks/useDarkMode';
import { getSalaryUnit } from '@/utils/jobRate';
import { studentHomeTheme, studentHomeTokens as tokens } from '@/constants/studentHomeTokens';
import type { HomeJob } from './HomeJobCard';

export default function HomeOpportunityCard({ job, onPress, onBookmark }: {
  job: HomeJob; onPress: () => void; onBookmark: () => void;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentHomeTheme(colors, isDark);
  const tags = job.skills.length ? job.skills : job.requirements;
  return (
    <View style={{ marginBottom: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card, borderRadius: tokens.radius.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: tokens.space.card, paddingRight: 8, paddingTop: 12 }}>
        <Avatar uri={job.companyLogo} name={job.companyName} size={44} borderRadius={tokens.radius.control}
          fallbackBackgroundColor={theme.muted} fallbackTextColor={theme.foreground}
          initialsStyle={{ fontSize: tokens.type.body, fontWeight: '600' }} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: tokens.type.label, color: theme.mutedForeground }}>{job.companyName}</Text>
          {job.verified && <MaterialIcons name="verified" size={14} color={theme.success} accessibilityLabel="Verified employer" />}
        </View>
        <TouchableOpacity onPress={onBookmark} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={job.bookmarked ? `Unsave ${job.jobTitle}` : `Save ${job.jobTitle}`} accessibilityState={{ selected: job.bookmarked }} style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: tokens.radius.control, backgroundColor: job.bookmarked ? theme.accentSurface : 'transparent' }}>
          <MaterialIcons name={job.bookmarked ? 'bookmark' : 'bookmark-border'} size={21} color={job.bookmarked ? theme.accent : theme.mutedForeground} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`View ${job.jobTitle} at ${job.companyName}`} style={{ padding: tokens.space.card, paddingTop: 8 }}>
        <Text numberOfLines={2} style={{ fontSize: 18, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3, color: theme.foreground }}>{job.jobTitle}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 }}>
          <View style={{ backgroundColor: theme.muted, borderRadius: tokens.radius.badge, paddingHorizontal: 8, paddingVertical: 4, maxWidth: '100%' }}><Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '500', color: theme.mutedForeground }}>{job.category}</Text></View>
          {job.featured && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: theme.accentSurface, borderRadius: tokens.radius.badge, paddingHorizontal: 8, paddingVertical: 4 }}><MaterialIcons name="workspace-premium" size={13} color={theme.accent} /><Text style={{ fontSize: 11, fontWeight: '600', color: theme.accent }}>Featured</Text></View>}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 5, marginTop: 14, marginBottom: 12 }}>
          <Text style={{ fontSize: tokens.type.salary, fontWeight: '700', letterSpacing: -0.6, color: theme.foreground }}>{job.salary}</Text>
          <Text style={{ fontSize: tokens.type.label, color: theme.mutedForeground }}>{getSalaryUnit(job.salary_type)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 7, alignItems: 'flex-start' }}>
          <MaterialIcons name="location-on" size={16} color={theme.mutedForeground} />
          <Text numberOfLines={2} style={{ flex: 1, fontSize: tokens.type.label, lineHeight: 18, color: theme.mutedForeground }}>{job.location}{job.distance ? ` · ${job.distance}` : ''}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 7, alignItems: 'flex-start', marginTop: 7 }}>
          <MaterialIcons name="schedule" size={16} color={theme.accent} />
          <Text numberOfLines={2} style={{ flex: 1, fontSize: tokens.type.label, lineHeight: 18, color: theme.mutedForeground }}>{job.schedule}</Text>
        </View>
        <ScheduleMatchNotice match={job.scheduleMatch} />
        {tags.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
          {tags.slice(0, 2).map((tag, index) => <View key={`${tag}-${index}`} style={{ maxWidth: '100%', borderWidth: 1, borderColor: theme.border, borderRadius: tokens.radius.badge, paddingHorizontal: 7, paddingVertical: 3 }}><Text numberOfLines={1} style={{ fontSize: 11, color: theme.mutedForeground }}>{tag}</Text></View>)}
          {tags.length > 2 && <Text style={{ fontSize: 11, lineHeight: 22, color: theme.mutedForeground }}>+{tags.length - 2} more</Text>}
        </View>}
      </TouchableOpacity>
      <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingLeft: tokens.space.card, paddingRight: 8, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <View style={{ flex: 1, minWidth: 90 }}>
          {job.isApplied ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><MaterialIcons name="check-circle-outline" size={14} color={theme.success} /><Text style={{ fontSize: tokens.type.label, fontWeight: '500', color: theme.success }}>Applied</Text></View> : <Text style={{ fontSize: tokens.type.label, color: theme.mutedForeground }}>{job.applicants} {job.applicants === 1 ? 'applicant' : 'applicants'}</Text>}
        </View>
        <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`View details for ${job.jobTitle}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10 }}><Text style={{ fontSize: tokens.type.label, fontWeight: '600', color: theme.accent }}>View details</Text><MaterialIcons name="arrow-forward" size={16} color={theme.accent} /></TouchableOpacity>
      </View>
    </View>
  );
}
