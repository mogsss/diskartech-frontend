import { startApplicationRefresh } from '@/utils/applicationRefresh';
import Avatar from '@/components/ui/Avatar';
import EmployerTabBarSpacer from '@/components/employer/EmployerTabBarSpacer';
import { getSalaryUnit } from '@/utils/jobRate';
import JobDetailsModal from '@/components/employer/modals/JobDetailsModal';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, BackHandler, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import SideDrawerMenu from '@/components/ui/modals/SideDrawerMenu';
import DrawerMenuButton from '@/components/ui/DrawerMenuButton';
import api, { STORAGE_URL } from '@/api/axios';
import { useDarkMode } from '@/hooks/useDarkMode';
import AccountHeaderActions from '@/components/common/AccountHeaderActions';
import { getLoggedInUserId } from '@/utils/chat';
import { subscribeToAppNotifications } from '@/utils/notifications';
import { employerDashboardTheme, employerDashboardTokens as tokens } from '@/constants/employerDashboardTokens';

type IconName = keyof typeof MaterialIcons.glyphMap;

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : (parts[0]?.slice(0, 2).toUpperCase() || 'ST');
}

function avatarUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  return /^https?:\/\//i.test(value) ? value : STORAGE_URL + value.replace(/^\/?storage\//, '').replace(/^\//, '');
}

function applicantCount(job: any) {
  const count = Number(job.applications_count ?? (Array.isArray(job.applications) ? job.applications.length : 0));
  return Number.isFinite(count) ? Math.max(0, count) : 0;
}

function dailyRate(value: unknown) {
  if ((typeof value !== 'number' && typeof value !== 'string') || !String(value).trim()) return 'Rate not set';
  const amount = Number(value);
  return Number.isFinite(amount) ? '\u20B1' + amount.toLocaleString('en-PH', { maximumFractionDigits: 2 }) : 'Rate not set';
}

function jobIsActive(job: any) {
  return !['closed', 'inactive', 'archived', '0', 'false'].includes(String(job.status ?? '').trim().toLowerCase());
}

export default function SharedDashboardScreen() {
  const { colors, isDark } = useDarkMode();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const isHousehold = type === 'household';
  const role = isHousehold ? 'household' : 'business';
  const verificationRoute = `/employer/verification-status?type=${role}` as const;
  const jobsRoute = `/employer/(tabs)/jobs?type=${role}` as const;
  const theme = employerDashboardTheme(colors, isDark);
  const accent = theme.actionText;
  const accentSurface = theme.accentSurface;
  const subtle = theme.muted;
  const success = theme.success;

  const [notificationConfig, setNotificationConfig] = useState<{
    visible: boolean; title: string; message: string;
    iconName?: IconName; iconColor?: string; iconBgColor?: string;
    primaryButtonText?: string; onPrimaryPress: () => void;
    secondaryButtonText?: string; onSecondaryPress?: () => void;
  }>({ visible: false, title: '', message: '', onPrimaryPress: () => {} });
  const [displayName, setDisplayName] = useState(isHousehold ? 'Household Employer' : 'Business Employer');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isDrawerVisible, setDrawerVisible] = useState(false);
  const [postedJobs, setPostedJobs] = useState<any[]>([]);
  const [selectedJob, setSelectedJob] = useState<any | null>(null);
  const [isDetailsModalVisible, setIsDetailsModalVisible] = useState(false);
  const [recentApplicants, setRecentApplicants] = useState<any[]>([]);
  const [totalApplicantsCount, setTotalApplicantsCount] = useState(0);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [jobsError, setJobsError] = useState(false);

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => subscription.remove();
  }, []));

  const fetchDashboardData = useCallback(async (isBackground = false) => {
    const applyProfile = (profile: any) => {
      setIsVerified(profile.isVerified === true || profile.isVerified === 1 || profile.isVerified === '1');
      setRejectionReason(profile.rejection_reason || null);
      setAvatarUri(avatarUrl(profile.avatar || profile.avatar_url || profile.profile_picture) || null);
      const name = isHousehold ? profile.household_name || profile.name : profile.employer_name || profile.business_name || profile.name;
      if (typeof name === 'string' && name.trim()) setDisplayName(name.trim());
    };
    try {
      try {
        const storedProfile = await AsyncStorage.getItem('userProfile');
        const cached = storedProfile ? JSON.parse(storedProfile) : null;
        if (cached && typeof cached === 'object') {
          applyProfile(cached);
          if (!isBackground) setLoadingProfile(false);
        }
      } catch { console.warn('Unable to read the cached dashboard profile.'); }

      const [profileResult, jobsResult, applicantsResult] = await Promise.allSettled([
        api.get('/dashboard-data'),
        api.get('/employer/jobs'),
        api.get('/employer/applicants'),
      ]);
      if (profileResult.status === 'fulfilled' && profileResult.value.data?.status === 'success' && profileResult.value.data.profile) {
        const profile = profileResult.value.data.profile;
        applyProfile(profile);
        try { await AsyncStorage.setItem('userProfile', JSON.stringify(profile)); }
        catch { console.warn('Unable to cache the dashboard profile.'); }
      }
      if (jobsResult.status !== 'fulfilled' || jobsResult.value.data?.status !== 'success' || !Array.isArray(jobsResult.value.data.jobs)) {
        setJobsError(true);
        return;
      }
      const jobs = jobsResult.value.data.jobs;
      const applicantsById = new Map<string, any>();
      let total = 0;
      jobs.forEach((job: any) => {
        total += applicantCount(job);
        if (!Array.isArray(job.applications)) return;
        job.applications.forEach((application: any) => {
          const student = application.student || application.user || {};
          const name = student.student_name || student.name || student.fullname || 'Student Applicant';
          applicantsById.set(String(application.id), {
            id: application.id, name, position: job.title,
            status: String(application.status || 'pending').trim().toLowerCase(),
            avatar: avatarUrl(student.avatar || student.profile_picture),
            initials: getInitials(name),
            createdAt: new Date(application.created_at || 0).getTime() || 0,
          });
        });
      });
      if (applicantsResult.status === 'fulfilled' && Array.isArray(applicantsResult.value.data?.applicants)) {
        const jobsById = new Map(jobs.map((job: any) => [String(job.id), job]));
        applicantsById.clear();
        applicantsResult.value.data.applicants.forEach((application: any) => {
          const student = application.student || application.user || {};
          const job = application.job || jobsById.get(String(application.job_id)) || {};
          const name = student.student_name || student.name || student.fullname || 'Student Applicant';
          applicantsById.set(String(application.id), {
            id: application.id, name, position: job.title || 'Job application',
            status: String(application.status || 'pending').trim().toLowerCase(),
            avatar: avatarUrl(student.avatar || student.profile_picture),
            initials: getInitials(name),
            createdAt: new Date(application.created_at || 0).getTime() || 0,
          });
        });
        total = applicantsById.size;
      }
      const applicants = [...applicantsById.values()];
      applicants.sort((a, b) => b.createdAt - a.createdAt);
      setPostedJobs(jobs);
      setRecentApplicants(applicants);
      setTotalApplicantsCount(total);
      setJobsError(false);
    } catch (error) {
      setJobsError(true);
      if (!isBackground) console.warn('Unable to load dashboard data:', error);
    } finally {
      if (!isBackground) {
        setLoadingProfile(false);
        setLoadingJobs(false);
        setRefreshing(false);
      }
    }
  }, [isHousehold]);

  useFocusEffect(useCallback(() => {
    let active = true;
    let stopNotifications: (() => void) | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refreshLiveDashboard = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        if (active) void fetchDashboardData(true);
      }, 250);
    };

    fetchDashboardData();
    void getLoggedInUserId().then((userId) => {
      if (!active || !userId || userId === 'unknown') return;
      stopNotifications = subscribeToAppNotifications(userId, (notification) => {
        if (notification?.type === 'application') refreshLiveDashboard();
      });
    }).catch(() => { /* The WebSocket remains the primary live update path. */ });

    const stopRealtime = startApplicationRefresh(refreshLiveDashboard, { topics: ['applications', 'jobs', 'profile'] });
    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      stopNotifications?.();
      stopRealtime();
    };
  }, [fetchDashboardData]));

  const onRefresh = () => { setRefreshing(true); fetchDashboardData(); };
  const closeNotification = () => setNotificationConfig((current) => ({ ...current, visible: false }));
  const handlePost = () => {
    if (isVerified) { router.push(`/employer/job-posting?type=${role}`); return; }
    setNotificationConfig({
      visible: true, title: 'Verification Required',
      message: 'Upload required documents and wait for account approval before posting a job.',
      iconName: 'verified-user', iconColor: colors.primary, iconBgColor: 'bg-red-50',
      primaryButtonText: 'View verification', secondaryButtonText: 'Cancel',
      onPrimaryPress: () => { closeNotification(); router.push(verificationRoute); },
      onSecondaryPress: closeNotification,
    });
  };
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Manila' }).format(now));
  const dashboardDate = now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
  const greeting = isHousehold
    ? hour >= 5 && hour < 12 ? 'Magandang umaga' : hour >= 12 && hour < 18 ? 'Magandang hapon' : 'Magandang gabi'
    : hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';
  const pendingApplicantsCount = recentApplicants.filter((app) => app.status === 'pending').length;
  const stats = [
    { label: isHousehold ? 'Openings' : 'Jobs posted', value: postedJobs.length, route: jobsRoute, accessibilityLabel: 'View all job listings' },
    { label: 'Applicants', value: totalApplicantsCount, route: '/employer/applicants-list', accessibilityLabel: 'View all applicants' },
    { label: 'Hired', value: recentApplicants.filter((app) => app.status === 'accepted').length, route: '/employer/applicants-list', accessibilityLabel: 'View hiring applications' },
  ];
  const shortcuts: { label: string; icon: IconName; route: string }[] = [
    { label: 'Messages', icon: 'chat-bubble-outline', route: `/employer/(tabs)/messages?type=${role}` },
    { label: 'Verification', icon: 'verified-user', route: verificationRoute },
  ];
  const applicationStatus = (status: string) => {
    const info: Record<string, { label: string; color: string; background: string }> = {
      pending: { label: 'Pending', color: isDark ? '#FCD34D' : '#B45309', background: isDark ? '#422F16' : '#FFFBEB' },
      viewed: { label: 'Viewed', color: isDark ? '#93C5FD' : '#1D4ED8', background: isDark ? '#172F4D' : '#EFF6FF' },
      shortlisted: { label: 'Shortlisted', color: isDark ? '#C7D2FE' : '#4338CA', background: isDark ? '#2A2850' : '#EEF2FF' },
      interview: { label: 'Interview', color: isDark ? '#67E8F9' : '#0E7490', background: isDark ? '#163B45' : '#ECFEFF' },
      accepted: { label: 'Accepted', color: success, background: isDark ? '#143B32' : '#F0FDF4' },
      completed: { label: 'Completed', color: success, background: isDark ? '#143B32' : '#F0FDF4' },
      rejected: { label: 'Rejected', color: accent, background: accentSurface },
      terminated: { label: 'Terminated', color: accent, background: accentSurface },
      cancelled: { label: 'Cancelled', color: colors.textSecondary, background: subtle },
    };
    return info[status] || { label: status || 'Unknown', color: colors.textSecondary, background: subtle };
  };

  if (loadingProfile) return (
    <View className="flex-1 items-center justify-center" style={{ backgroundColor: colors.background }}>
      <SafeStatusBar />
      <ActivityIndicator size="large" color={colors.primary} />
      <Text className="text-sm mt-4" style={{ color: colors.textSecondary }}>Loading your dashboard...</Text>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <SafeStatusBar backgroundColor={theme.background} darkBackgroundColor={theme.background} />
      <View style={styles.header}>
        <DrawerMenuButton onPress={() => setDrawerVisible(true)} />
        <Text style={{ flex: 1, fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4, color: theme.foreground }}>Dashboard</Text>
        <AccountHeaderActions />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} tintColor={theme.primary} />}>
        <View style={styles.identity}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 4 }}>
            <Text style={[tokens.type.label, { color: theme.secondary }]}>{greeting}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary }]}>{dashboardDate}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text accessibilityRole="header" style={[tokens.type.name, { flexShrink: 1, color: theme.foreground }]}>{displayName}</Text>
            {isVerified && <TouchableOpacity onPress={() => router.push(verificationRoute)} activeOpacity={0.75}
              accessibilityRole="button" accessibilityLabel="View verified account status" style={styles.iconButton}>
              <MaterialIcons name="verified" size={23} color={theme.success} accessible={false} />
            </TouchableOpacity>}
          </View>
          <Text style={[tokens.type.body, { color: theme.secondary }]}>{isHousehold ? 'Manage the help you need at home.' : 'Manage jobs and student applications.'}</Text>
        </View>

        <View style={styles.mainActions}>
          <TouchableOpacity onPress={handlePost} activeOpacity={0.8} accessibilityRole="button"
            accessibilityLabel={isHousehold ? 'Post an opening' : 'Post a new job'} style={[styles.postButton, { backgroundColor: theme.primary }]}>
            <MaterialIcons name="add" size={22} color={theme.onPrimary} accessible={false} />
            <Text style={[tokens.type.action, { flexShrink: 1, color: theme.onPrimary }]}>{isHousehold ? 'Post an opening' : 'Post a job'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/employer/applicants-list')} activeOpacity={0.75}
            accessibilityRole="button" accessibilityLabel="Open applicants" style={[styles.applicantsButton, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <MaterialIcons name="people-outline" size={21} color={theme.primary} accessible={false} />
            <Text style={[tokens.type.action, { flexShrink: 1, color: theme.foreground }]}>Applicants</Text>
          </TouchableOpacity>
        </View>

        {!isVerified && <TouchableOpacity onPress={() => router.push(verificationRoute)} activeOpacity={0.75}
          accessibilityRole="button" accessibilityLabel={rejectionReason ? 'Review rejected verification documents' : 'View account verification'}
          style={[styles.notice, { backgroundColor: theme.accentSurface, borderColor: theme.accentBorder }]}>
          <MaterialIcons name={rejectionReason ? 'error-outline' : 'verified-user'} size={22} color={theme.primary} accessible={false} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[tokens.type.action, { color: theme.actionText }]}>{rejectionReason ? 'Update verification documents' : 'Verify your account to start posting'}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary }]}>{rejectionReason || 'View your verification status and required documents.'}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={theme.primary} accessible={false} />
        </TouchableOpacity>}

        <View style={[styles.metrics, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {stats.map((stat, index) => <TouchableOpacity key={stat.label} onPress={() => router.push(stat.route as any)} activeOpacity={0.75}
            accessibilityRole="button" accessibilityLabel={stat.accessibilityLabel} style={[styles.metric, index > 0 ? { borderLeftWidth: 1, borderLeftColor: theme.border } : undefined]}>
            <Text style={[tokens.type.value, { color: theme.foreground, fontVariant: ['tabular-nums'] }]}>{loadingJobs || jobsError ? '\u2014' : stat.value}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary, textAlign: 'center' }]}>{stat.label}</Text>
          </TouchableOpacity>)}
        </View>

        {!loadingJobs && !jobsError && pendingApplicantsCount > 0 && <TouchableOpacity onPress={() => router.push('/employer/applicants-list')}
          accessibilityRole="button" accessibilityLabel={`Review ${pendingApplicantsCount} pending applications`} activeOpacity={0.75}
          style={[styles.reviewQueue, { backgroundColor: theme.accentSurface, borderLeftColor: theme.primary }]}>
          <MaterialIcons name="pending-actions" size={25} color={theme.primary} accessible={false} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[tokens.type.action, { color: theme.actionText }]}>{pendingApplicantsCount} {pendingApplicantsCount === 1 ? 'application to review' : 'applications to review'}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary }]}>Review student applications and respond.</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={theme.primary} accessible={false} />
        </TouchableOpacity>}

        <View style={styles.shortcuts}>{shortcuts.map(item => <TouchableOpacity key={item.label} onPress={() => router.push(item.route as any)}
          activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={item.label}
          style={[styles.shortcut, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <MaterialIcons name={item.icon} size={21} color={theme.primary} accessible={false} />
          <Text style={[tokens.type.action, { flexShrink: 1, color: theme.foreground }]}>{item.label}</Text>
          <MaterialIcons name="chevron-right" size={18} color={theme.secondary} accessible={false} />
        </TouchableOpacity>)}</View>

        {jobsError && <TouchableOpacity onPress={onRefresh} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Retry dashboard update"
          style={[styles.notice, { backgroundColor: theme.accentSurface, borderColor: theme.accentBorder }]}>
          <MaterialIcons name="refresh" size={22} color={theme.primary} accessible={false} />
          <Text style={[tokens.type.label, { flex: 1, color: theme.actionText }]}>Could not update your dashboard. Tap to retry.</Text>
        </TouchableOpacity>}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={[tokens.type.section, { flex: 1, color: theme.foreground }]}>Recent applicants</Text>
            <TouchableOpacity onPress={() => router.push('/employer/applicants-list')} activeOpacity={0.75}
              accessibilityRole="button" accessibilityLabel="View all applicants" style={styles.viewAll}>
              <Text style={[tokens.type.action, { color: theme.actionText }]}>View all</Text>
              <MaterialIcons name="chevron-right" size={18} color={theme.primary} accessible={false} />
            </TouchableOpacity>
          </View>
          {loadingJobs ? <ActivityIndicator color={theme.primary} style={{ marginVertical: 24 }} /> : recentApplicants.length ? recentApplicants.slice(0, 3).map((app, index) => {
            const status = applicationStatus(app.status);
            return <TouchableOpacity key={app.id} onPress={() => router.push(`/employer/applicant-details?applicationId=${app.id}`)} activeOpacity={0.75}
              accessibilityRole="button" accessibilityLabel={`View application from ${app.name}`}
              style={[styles.applicantRow, index > 0 ? { borderTopWidth: 1, borderTopColor: theme.border } : undefined]}>
              <Avatar uri={app.avatar} name={app.name} size={42} fallbackBackgroundColor={theme.muted} fallbackTextColor={theme.foreground} initialsStyle={{ fontSize: 15, fontWeight: '600' }} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={[tokens.type.body, { fontWeight: '600', color: theme.foreground }]} numberOfLines={1}>{app.name}</Text>
                <Text style={[tokens.type.label, { color: theme.secondary }]} numberOfLines={2}>{app.position}</Text>
                <View style={[styles.statusBadge, { backgroundColor: status.background }]}>
                  <Text style={[tokens.type.label, { fontWeight: '500', color: status.color }]}>{status.label}</Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={21} color={theme.primary} accessible={false} />
            </TouchableOpacity>;
          }) : <View style={styles.empty}>
            <MaterialIcons name={jobsError ? 'wifi-off' : 'people-outline'} size={28} color={theme.primary} accessible={false} />
            <Text style={[tokens.type.body, { fontWeight: '600', color: theme.foreground }]}>{jobsError ? 'Applicants unavailable' : 'No applicants yet'}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary, textAlign: 'center' }]}>{jobsError ? 'Pull down to refresh and try again.' : 'Applications from students will appear here.'}</Text>
          </View>}
        </View>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={[tokens.type.section, { flex: 1, color: theme.foreground }]}>{isHousehold ? 'Posted openings' : 'Posted jobs'}</Text>
            <TouchableOpacity onPress={() => router.push(jobsRoute)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="View all job listings" style={styles.viewAll}>
              <Text style={[tokens.type.action, { color: theme.actionText }]}>View all</Text>
              <MaterialIcons name="chevron-right" size={18} color={theme.primary} accessible={false} />
            </TouchableOpacity>
          </View>
          {loadingJobs ? <ActivityIndicator color={theme.primary} style={{ marginVertical: 24 }} /> : postedJobs.length ? postedJobs.slice(0, 3).map((job, index) => {
            const active = jobIsActive(job);
            const label = active ? 'Active' : String(job.status).toLowerCase() === 'archived' ? 'Archived' : String(job.status).toLowerCase() === 'inactive' ? 'Inactive' : 'Closed';
            const rate = dailyRate(job.salary);
            const count = applicantCount(job);
            return <TouchableOpacity key={job.id} onPress={() => { setSelectedJob(job); setIsDetailsModalVisible(true); }} activeOpacity={0.75}
              accessibilityRole="button" accessibilityLabel={`View details for ${job.title}`}
              style={[styles.jobRow, index > 0 ? { borderTopWidth: 1, borderTopColor: theme.border } : undefined]}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <MaterialIcons name={isHousehold ? 'home-work' : 'work-outline'} size={22} color={theme.primary} accessible={false} style={{ marginTop: 2 }} />
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Text style={[tokens.type.body, { fontWeight: '600', color: theme.foreground }]} numberOfLines={2}>{job.title}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 4 }}>
                    <Text style={[tokens.type.body, { fontWeight: '700', color: rate === 'Rate not set' ? theme.secondary : theme.success }]}>{rate}</Text>
                    {rate !== 'Rate not set' && <Text style={[tokens.type.label, { color: theme.secondary }]}>{getSalaryUnit(job.salary_type)}</Text>}
                  </View>
                </View>
                <MaterialIcons name="chevron-right" size={21} color={theme.primary} accessible={false} />
              </View>
              <View style={styles.jobMeta}>
                <View style={[styles.statusBadge, { backgroundColor: active ? theme.successSurface : theme.muted }]}>
                  <Text style={[tokens.type.label, { fontWeight: '500', color: active ? theme.success : theme.secondary }]}>{label}</Text>
                </View>
                <Text style={[tokens.type.label, { color: theme.secondary }]}>{count} {count === 1 ? 'applicant' : 'applicants'}</Text>
              </View>
            </TouchableOpacity>;
          }) : <View style={styles.empty}>
            <MaterialIcons name={jobsError ? 'wifi-off' : 'work-outline'} size={28} color={theme.primary} accessible={false} />
            <Text style={[tokens.type.body, { fontWeight: '600', color: theme.foreground }]}>{jobsError ? 'Listings unavailable' : 'Your first opening starts here'}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary, textAlign: 'center' }]}>{jobsError ? 'Pull down to refresh and try again.' : 'Use the Post button above to find student help.'}</Text>
          </View>}
        </View>
        <EmployerTabBarSpacer />
      </ScrollView>

      <JobDetailsModal visible={isDetailsModalVisible} job={selectedJob} onClose={() => { setIsDetailsModalVisible(false); setSelectedJob(null); }} onJobUpdated={() => fetchDashboardData(true)} />
      <NotificationModal visible={notificationConfig.visible} title={notificationConfig.title} message={notificationConfig.message} iconName={notificationConfig.iconName} iconColor={notificationConfig.iconColor} iconBgColor={notificationConfig.iconBgColor} primaryButtonText={notificationConfig.primaryButtonText} onPrimaryPress={notificationConfig.onPrimaryPress} secondaryButtonText={notificationConfig.secondaryButtonText} onSecondaryPress={notificationConfig.onSecondaryPress} buttonLayout="row" />
      <SideDrawerMenu visible={isDrawerVisible} onClose={() => setDrawerVisible(false)} user={{ name: displayName, role, avatarUri, avatarInitials: getInitials(displayName), isVerified, rejectionReason }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  content: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: tokens.page, paddingTop: 12, paddingBottom: 16 },
  identity: { paddingHorizontal: 4, gap: 5, marginBottom: 20 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  mainActions: { flexDirection: 'row', alignItems: 'stretch', gap: 8, marginBottom: 16 },
  postButton: { flex: 1.25, minHeight: 50, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  applicantsButton: { flex: 1, minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  notice: { borderWidth: 1, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  metrics: { borderWidth: 1, borderRadius: tokens.radius, flexDirection: 'row', paddingVertical: 16, marginBottom: 16 },
  metric: { flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, gap: 4 },
  reviewQueue: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16, borderLeftWidth: 3, marginBottom: 16, minHeight: 72 },
  shortcuts: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  shortcut: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  card: { padding: 16, borderWidth: 1, borderRadius: tokens.radius, marginBottom: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  viewAll: { minHeight: 48, minWidth: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  applicantRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, minHeight: 76 },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3, maxWidth: '100%' },
  empty: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 8, gap: 8 },
  jobRow: { paddingVertical: 16, gap: 12 },
  jobMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 32 },
});
