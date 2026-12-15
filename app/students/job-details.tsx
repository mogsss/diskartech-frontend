import { startApplicationRefresh } from '@/utils/applicationRefresh';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Linking,
} from 'react-native';
import api from '@/api/axios';
import { resolveMediaUrl } from '@/utils/media';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import {
  ensureChatRoom,
  getStudentParticipantFromStorage,
  isGenericName,
  resolveOwnerFromJob,
} from '@/utils/chat';
import { sendAppNotification } from '@/utils/notifications';
import { getCreatedApplicationId } from '@/utils/notificationFeed';
import { getAppliedJobIds } from '@/utils/jobApplications';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useToast } from '@/hooks/useToast';
import { getSalaryLabel, getSalaryUnit } from '@/utils/jobRate';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DetailSection from '@/components/student/job-details/DetailSection';
import { DetailDisclosure, ExpandableDetailText } from '@/components/student/job-details/DetailDisclosure';
import JobDetailsHero from '@/components/student/job-details/JobDetailsHero';
import { studentHomeTheme } from '@/constants/studentHomeTokens';
import { jobDetailsTokens as tokens } from '@/constants/jobDetailsTokens';
import WeeklyScheduleSummary from '@/components/schedule/WeeklyScheduleSummary';
import JobScheduleMatchPanel from '@/components/student/job-details/JobScheduleMatchPanel';
import { ScheduleSlot } from '@/utils/weeklySchedule';
import { getJobDirectionsUrl } from '@/utils/jobDirections';

type ReadStatus = 'loading' | 'ready' | 'error';
const JOB_READ_TIMEOUT_MS = 15000;

export default function JobDetailsScreen() {
  const { colors, isDark } = useDarkMode();
  const theme = studentHomeTheme(colors, isDark);
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { id: routeId } = useLocalSearchParams();
  const id = Array.isArray(routeId) ? routeId[0] : routeId;
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [bookmarkStatus, setBookmarkStatus] = useState<ReadStatus>('loading');
  const [applicationStatus, setApplicationStatus] = useState<ReadStatus>('loading');
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [isApplied, setIsApplied] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [hasReported, setHasReported] = useState(false);
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const scheduleY = useRef(0);
  const [scheduleReview, setScheduleReview] = useState<{
    required_slots: ScheduleSlot[];
    availability_slots: ScheduleSlot[];
  } | null>(null);

  const [notification, setNotification] = useState<{
    visible: boolean;
    title: string;
    message: string;
    iconName?: keyof typeof MaterialIcons.glyphMap;
    iconColor?: string;
    iconBgColor?: string;
    primaryButtonText?: string;
    onPrimaryPress: () => void;
    secondaryButtonText?: string;
    onSecondaryPress?: () => void;
    onBackdropPress?: () => void;
  }>({
    visible: false,
    title: '',
    message: '',
    onPrimaryPress: () => { },
  });

  const closeNotification = () => setNotification((prev) => ({ ...prev, visible: false }));

  // Helper para i-parse ang JSON arrays (requirements, skills)
  const parseJsonField = (field: any) => {
    if (!field) return [];
    if (Array.isArray(field)) return field.filter((item): item is string => typeof item === 'string' && !!item.trim());
    try {
      const parsed = JSON.parse(field);
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
    } catch {
      return [];
    }
  };

  // Helper para kumuha ng initials ng employer o household
  const getInitials = (name: string) => {
    if (!name) return 'DT';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      const controller = new AbortController();
      const readOptions = { timeout: JOB_READ_TIMEOUT_MS, signal: controller.signal };
      let inFlight: Promise<void> | null = null;
      let bookmarkLoaded = false;
      setScheduleReview(null);
      setLoadError(null);
      setBookmarkStatus('loading');
      setApplicationStatus('loading');
      setIsBookmarked(false);
      setIsApplied(false);

      const readJob = async (isBackground: boolean) => {
        try {
          if (!isBackground) setLoading(true);
          const response = await api.get(`/jobs/${id}`, readOptions);
          if (isMounted && response.data?.status === 'success' && response.data.job) {
            const newJob = response.data.job;
            setJob((prev: any) => {
              if (JSON.stringify(prev) === JSON.stringify(newJob)) return prev;
              return newJob;
            });
            const reported = response.data.has_reported !== undefined
              ? Boolean(response.data.has_reported)
              : response.data.job?.has_reported !== undefined
                ? Boolean(response.data.job.has_reported)
                : false;
            setHasReported((prev) => (prev !== reported ? reported : prev));
          } else if (isMounted && !isBackground) {
            setJob(null);
            setLoadError('We couldn’t load this job. Please try again.');
          }
        } catch (error: any) {
          if (isMounted && !isBackground) {
            setJob(null);
            setLoadError(error.response?.status === 404 ? null : 'We couldn’t load this job. Check your connection and try again.');
          }
        } finally {
          if (isMounted && !isBackground) setLoading(false);
        }
      };

      const readBookmarks = async () => {
        try {
          const savedResponse = await api.get('/student/saved-jobs', readOptions);
          if (isMounted && savedResponse.data && savedResponse.data.status === 'success') {
            const isAlreadySaved = (savedResponse.data.jobs || []).some(
              (savedJob: any) => savedJob.id.toString() === id?.toString()
            );
            setIsBookmarked(isAlreadySaved);
            setBookmarkStatus('ready');
            bookmarkLoaded = true;
          } else if (isMounted) {
            setBookmarkStatus('error');
          }
        } catch {
          if (isMounted) setBookmarkStatus('error');
        }
      };

      const readApplications = async () => {
        try {
          const appResponse = await api.get('/student/applications', readOptions);
          if (isMounted && appResponse.data && appResponse.data.status === 'success') {
            const hasApplied = getAppliedJobIds(appResponse.data.applications || []).has(String(id));
            setIsApplied((prev) => (prev !== hasApplied ? hasApplied : prev));
            setApplicationStatus('ready');
          } else if (isMounted) {
            setApplicationStatus('error');
          }
        } catch {
          if (isMounted) setApplicationStatus('error');
        }
      };

      const fetchJobDetails = (isBackground = false): Promise<void> => {
        if (!id) {
          setLoading(false);
          setLoadError('Open this job again from Home.');
          return Promise.resolve();
        }
        if (inFlight) return inFlight;
        // Only the job request controls the page spinner; account status loads independently.
        const reads = [readJob(isBackground), readApplications()];
        if (!isBackground || !bookmarkLoaded) reads.push(readBookmarks());
        inFlight = Promise.allSettled(reads).then(() => {}).finally(() => { inFlight = null; });
        return inFlight;
      };

      fetchJobDetails(false);

      const stopRefresh = startApplicationRefresh(() => {
        if (isMounted) return fetchJobDetails(true);
      }, { topics: ['jobs', 'applications', 'profile'] });

      return () => {
        isMounted = false;
        controller.abort();
        stopRefresh();
      };
    // Retry intentionally restarts the reads even when the route ID stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, retryCount])
  );

  const handleToggleBookmark = async () => {
    if (bookmarkStatus !== 'ready') return;
    try {
      const response = await api.post('/student/toggle-save-job', { job_id: id });
      if (response.data && response.data.status === 'success') {
        const nextState = !isBookmarked;
        setIsBookmarked(nextState);
        showToast({
          type: 'success',
          title: nextState ? 'Job saved' : 'Job removed',
          message:
            response.data.message ||
            (nextState ? 'Job added to your saved bookmarks.' : 'Job removed from your saved bookmarks.'),
        });
      }
    } catch (error: any) {
      console.error('Error toggling bookmark:', error);
      showToast({
        type: 'error',
        message: 'Unable to save job at this time.',
      });
    }
  };

  const handleShareJob = async () => {
    try {
      setMenuVisible(false);
      await Share.share({
        title: job?.title || 'Job Opportunity on DiskarTech',
        message: `Check out this job opportunity: "${job?.title || 'Job'}" by ${companyName} on DiskarTech!`,
      });
    } catch (err) {
      console.error('Error sharing job:', err);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <SafeStatusBar backgroundColor={colors.background} withSpacer={false} />
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[tokens.type.body, { color: theme.mutedForeground, marginTop: tokens.space.card }]}>Loading job details…</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => router.back()} style={[styles.inlineAction, { alignSelf: 'center' }]}>
          <Text style={[tokens.type.action, { color: theme.primary }]}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!job) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <SafeStatusBar backgroundColor={colors.background} withSpacer={false} />
        <MaterialIcons name="work-off" size={40} color={colors.accent} />
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: 'bold', marginTop: 12, marginBottom: 4 }}>{loadError ? 'Unable to load job' : 'Job Not Found'}</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 14, textAlign: 'center', marginBottom: 24 }}>
          {loadError || 'This job may have been closed or is no longer available.'}
        </Text>
        {!!id && !!loadError && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry loading job" onPress={() => setRetryCount(value => value + 1)} style={[styles.inlineAction, { alignSelf: 'center' }]}>
          <MaterialIcons name="refresh" size={18} color={theme.primary} />
          <Text style={[tokens.type.action, { color: theme.primary }]}>Try again</Text>
        </TouchableOpacity>}
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          style={{ ...tokens.control, justifyContent: 'center', backgroundColor: theme.primary, paddingHorizontal: tokens.space.section, paddingVertical: tokens.space.gap }}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const companyName =
    job.household?.household_name ||
    job.employer?.employer_name ||
    job.employer?.business_name ||
    job.employer?.company_name ||
    job.company_name ||
    job.companyName ||
    job.business_name ||
    'Employer';

  const location =
    job.location ||
    job.household?.location ||
    job.employer?.location ||
    'Location upon request';

  const requirements = parseJsonField(job.requirements);
  const skills = parseJsonField(job.skills);
  let parsedDays: unknown = job.available_days;
  if (typeof parsedDays === 'string') {
    try { parsedDays = JSON.parse(parsedDays); } catch { /* Keep plain-text schedules. */ }
  }
  const workDays = Array.isArray(parsedDays)
    ? parsedDays.filter((day): day is string => typeof day === 'string' && !!day.trim()).join(', ') || 'Not specified'
    : typeof parsedDays === 'string' && parsedDays.trim() ? parsedDays : 'Not specified';
  const amount = Number(job.salary);
  const hasRate = job.salary !== null && job.salary !== undefined && String(job.salary).trim() !== '' && Number.isFinite(amount);
  const dailyRate = hasRate ? '\u20B1' + amount.toLocaleString('en-PH', { maximumFractionDigits: 2 }) : 'Not specified';
  const accentColor = theme.primary;


  const rawLogo =
    job.employer?.profile_image ||
    job.employer?.avatar ||
    job.household?.profile_image ||
    job.household?.avatar ||
    job.company_logo ||
    job.companyLogo;

  const companyLogoUrl = resolveMediaUrl(rawLogo);

  const initials = getInitials(companyName);
  const owner = job.household || job.employer;
  const isVerified = owner?.isVerified === true || owner?.isVerified === 1 || owner?.isVerified === '1';
  const requiredSlots: ScheduleSlot[] = scheduleReview?.required_slots ?? job.schedule_slots ?? [];
  const directionsUrl = getJobDirectionsUrl(job, location);
  const handleOpenDirections = async () => {
    if (!directionsUrl) return;
    try {
      await Linking.openURL(directionsUrl);
    } catch {
      showToast({ type: 'error', title: 'Could not open maps', message: 'Please try again or search the workplace address in your maps app.' });
    }
  };

  const renderSkills = (items: string[]) => (
    <View style={styles.tags}>
      {items.map((skill, index) => <View key={`${skill}-${index}`} style={[styles.tag, { backgroundColor: theme.muted }]}>
        <Text style={[tokens.type.label, { color: theme.foreground, flexShrink: 1 }]}>{skill}</Text>
      </View>)}
    </View>
  );

  const renderRequirements = (items: string[]) => (
    <View style={{ gap: tokens.space.gap }}>
      {items.map((requirement, index) => <View key={`${requirement}-${index}`} style={styles.requirement}>
        <MaterialIcons name="check-circle-outline" size={17} color={theme.primary} accessible={false} style={{ marginTop: 2 }} />
        <Text style={[tokens.type.body, { flex: 1, color: theme.mutedForeground }]}>{requirement}</Text>
      </View>)}
    </View>
  );

  const handleApplyJob = async (acknowledgeScheduleWarning = false) => {
    if (applyingRef.current || isApplied || applicationStatus !== 'ready') return;
    applyingRef.current = true;
    setApplying(true);
    try {
      let isStudentVerified = false;
      try {
        const storedProfile = await AsyncStorage.getItem('userProfile');
        if (storedProfile) {
          const parsed = JSON.parse(storedProfile);
          isStudentVerified = parsed.isVerified === 1 || parsed.isVerified === true;
        }
      } catch { }

      if (!isStudentVerified) {
        try {
          const profileRes = await api.get('/user/profile');
          const p = profileRes.data?.profile;
          if (p) {
            isStudentVerified = p.isVerified === 1 || p.isVerified === true;
            await AsyncStorage.setItem('userProfile', JSON.stringify(p));
          }
        } catch { }
      }

      if (!isStudentVerified) {
        setNotification({
          visible: true,
          title: 'Verification Required',
          message:
            'Please verify your student account first before applying. Upload your required documents (School ID / COR) in your Verification Status.',
          iconName: 'verified-user',
          iconColor: '#DC2626',
          iconBgColor: 'bg-red-50',
          primaryButtonText: 'Verify Account',
          onPrimaryPress: () => {
            closeNotification();
            router.push('/students/verification-status');
          },
          secondaryButtonText: 'Cancel',
          onSecondaryPress: closeNotification,
        });
        return;
      }

      const response = await api.post('/student/apply-job', {
        job_id: job.id,
        acknowledge_schedule_warning: acknowledgeScheduleWarning,
      });

      if (response.data && response.data.status === 'success') {
        setIsApplied(true);
        setNotification({
          visible: true,
          title: 'Application Submitted!',
          message: 'You have successfully applied for this job. You can monitor your application status anytime.',
          iconName: 'check-circle',
          iconColor: '#16A34A',
          iconBgColor: 'bg-emerald-50',
          primaryButtonText: 'View Applications',
          onPrimaryPress: () => {
            closeNotification();
            router.push('/students/(tabs)/applications');
          },
          secondaryButtonText: 'Done',
          onSecondaryPress: closeNotification,
        });

        try {
          const owner = resolveOwnerFromJob(job);
          const student = await getStudentParticipantFromStorage();
          const createdAppId = getCreatedApplicationId(response.data);
          if (!createdAppId) throw new Error('The application response did not include an application ID.');
          if (owner.owner_user_id && owner.owner_user_id !== 'unknown') {
            await sendAppNotification({
              recipientId: owner.owner_user_id,
              senderId: student.student_user_id,
              senderName: student.student_name,
              title: 'New Applicant',
              body: `${student.student_name || 'A student'} applied for "${job.title || 'Job'}".`,
              type: 'application',
              targetId: createdAppId,
              applicationId: createdAppId,
              jobId: job.id,
            });
          }
        } catch (notifErr) {
          console.error('Error sending application notification:', notifErr);
        }
      }
    } catch (error: any) {
      if (error.response?.status === 409 && error.response?.data?.requires_schedule_confirmation === true) {
        const data = error.response.data;
        setScheduleReview(data.schedule_review);
        setNotification({
          visible: true,
          title: 'Review your schedule',
          message: data.message,
          iconName: 'event-busy',
          onBackdropPress: closeNotification,
          iconColor: '#DC2626',
          iconBgColor: 'bg-red-50',
          primaryButtonText: 'Review schedule',
          onPrimaryPress: () => {
            closeNotification();
            scrollRef.current?.scrollTo({ y: Math.max(0, scheduleY.current - 12), animated: true });
          },
          secondaryButtonText: 'Continue anyway',
          onSecondaryPress: () => {
            closeNotification();
            void handleApplyJob(true);
          },
        });
        return;
      }
      if (
        error.response?.status === 403 ||
        error.response?.data?.needs_verification ||
        (error.response?.data?.message &&
          error.response.data.message.toLowerCase().includes('verify'))
      ) {
        const actionRestricted = error.response?.data?.action_restricted === true;
        setNotification({
          visible: true,
          title: actionRestricted ? 'Account Restricted' : 'Verification Required',
          message:
            error.response?.data?.message,
          iconName: actionRestricted ? 'block' : 'verified-user',
          iconColor: '#DC2626',
          iconBgColor: 'bg-red-50',
          primaryButtonText: actionRestricted ? 'Got it' : 'Verify Account',
          onPrimaryPress: () => {
            closeNotification();
            if (!actionRestricted) router.push('/students/verification-status');
          },
          secondaryButtonText: actionRestricted ? undefined : 'Cancel',
          onSecondaryPress: actionRestricted ? undefined : closeNotification,
        });
        return;
      }

      const errorMessage =
        error.response?.data?.message || 'An error occurred while applying.';
      setNotification({
        visible: true,
        title: 'Notice',
        message: errorMessage,
        iconName: 'error-outline',
        iconColor: '#DC2626',
        iconBgColor: 'bg-red-50',
        primaryButtonText: 'OK',
        onPrimaryPress: closeNotification,
      });
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  };

  const handleSendMessage = async () => {
    try {
      if (!job) return;
      const student = await getStudentParticipantFromStorage();
      let owner = resolveOwnerFromJob(job);
      if (isGenericName(owner.owner_name) && companyName && !isGenericName(companyName)) {
        owner = {
          ...owner,
          owner_name: companyName,
        };
      }
      const chatId = await ensureChatRoom({
        jobId: job.id,
        jobTitle: job.title || 'Job Position',
        owner,
        student,
      });

      router.push(`/chat?id=${chatId}` as any);
    } catch (error) {
      console.error('Error starting chat:', error);
      setNotification({
        visible: true,
        title: 'Notice',
        message: 'Unable to open chat at this time.',
        iconName: 'error-outline',
        iconColor: '#DC2626',
        iconBgColor: 'bg-red-50',
        primaryButtonText: 'OK',
        onPrimaryPress: closeNotification,
      });
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeStatusBar backgroundColor={colors.surface} style={isDark ? 'light' : 'dark'} withSpacer={false} />
      <View style={[styles.header, { paddingTop: insets.top + tokens.space.small, backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View style={styles.headerContent}>
          <View style={styles.headerLeading}>
            <TouchableOpacity
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Back"
              activeOpacity={0.7}
              style={styles.headerButton}
            >
              <MaterialIcons name="arrow-back" size={20} color={colors.text} />
            </TouchableOpacity>
            <Text style={[tokens.type.action, { flex: 1, color: theme.foreground }]}>Job details</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: tokens.space.tiny }}>
            <TouchableOpacity
              onPress={handleToggleBookmark}
              accessibilityRole="button"
              accessibilityLabel={isBookmarked ? 'Unsave job' : 'Save job'}
              accessibilityState={{ selected: isBookmarked, disabled: bookmarkStatus !== 'ready', busy: bookmarkStatus === 'loading' }}
              disabled={bookmarkStatus !== 'ready'}
              activeOpacity={0.7}
              style={[styles.headerButton, { backgroundColor: isBookmarked ? theme.accentSurface : theme.card }]}
            >
              <MaterialIcons name={isBookmarked ? 'bookmark' : 'bookmark-border'} size={21} color={isBookmarked ? accentColor : colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="More options"
              activeOpacity={0.7}
              style={[styles.headerButton, { backgroundColor: theme.card }]}
            >
              <MaterialIcons name="more-vert" size={21} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <JobDetailsHero key={`hero-${job.id}`} title={job.title || 'Job opportunity'} category={job.category || 'General'}
          companyName={companyName} logo={companyLogoUrl} initials={initials} verified={isVerified}
          rate={dailyRate} hasRate={hasRate} rateLabel={getSalaryLabel(job.salary_type)} rateUnit={getSalaryUnit(job.salary_type, 'long')} location={location}
          onDirectionsPress={directionsUrl ? handleOpenDirections : undefined} />

        <DetailSection title="About the role" icon="work-outline">
          <ExpandableDetailText key={`about-${job.id}`} text={job.description || 'No description provided for this opening.'} />
        </DetailSection>

        <View onLayout={(event) => { scheduleY.current = event.nativeEvent.layout.y; }}>
          <DetailSection title="Work schedule" icon="calendar-today" card>
            <JobScheduleMatchPanel match={job.schedule_match} onReview={() => router.push('/students/(tabs)/profile')} />
            <View>
              {scheduleReview && <Text style={[tokens.type.action, { color: theme.foreground, marginBottom: tokens.space.gap }]}>Job hours</Text>}
              {requiredSlots.length ? <DetailDisclosure key={`schedule-${job.id}`} enabled={requiredSlots.length > tokens.preview.schedule}
                forceOpen={!!scheduleReview} moreLabel="Show all work hours" lessLabel="Show fewer hours"
                preview={<WeeklyScheduleSummary slots={requiredSlots.slice(0, tokens.preview.schedule)} divided />}>
                <WeeklyScheduleSummary slots={requiredSlots} divided />
              </DetailDisclosure> : <View style={{ gap: tokens.space.card }}>
                <View>
                  <Text style={[tokens.type.label, { color: theme.mutedForeground, marginBottom: tokens.space.tiny }]}>Work days</Text>
                  <ExpandableDetailText text={workDays} lines={2} style={{ color: theme.foreground }} />
                </View>
                <View style={[styles.timeSlot, { borderTopColor: theme.border }]}>
                  <Text style={[tokens.type.label, { color: theme.mutedForeground, marginBottom: tokens.space.tiny }]}>Time slot</Text>
                  <ExpandableDetailText text={job.time_slot || 'Not specified'} lines={2} style={{ color: theme.foreground }} />
                </View>
              </View>}
              {scheduleReview && <View style={[styles.availability, { borderTopColor: theme.border }]}>
                <Text style={[tokens.type.action, { color: theme.foreground, marginBottom: tokens.space.gap }]}>Your saved availability</Text>
                {scheduleReview.availability_slots.length
                  ? <WeeklyScheduleSummary slots={scheduleReview.availability_slots} divided />
                  : <Text style={[tokens.type.body, { color: theme.mutedForeground }]}>No availability saved yet.</Text>}
                <TouchableOpacity onPress={() => router.push('/students/(tabs)/profile')} accessibilityRole="button" style={styles.inlineAction}>
                  <Text style={[tokens.type.action, { color: theme.primary }]}>Edit availability in Profile</Text>
                  <MaterialIcons name="arrow-forward" size={16} color={theme.primary} />
                </TouchableOpacity>
              </View>}
            </View>
          </DetailSection>
        </View>

        {skills.length > 0 && <DetailSection title="Skills needed" icon="auto-awesome">
          <DetailDisclosure key={`skills-${job.id}`} enabled={skills.length > tokens.preview.skills}
            moreLabel={`Show all ${skills.length} skills`} lessLabel="Show fewer skills" preview={renderSkills(skills.slice(0, tokens.preview.skills))}>
            {renderSkills(skills)}
          </DetailDisclosure>
        </DetailSection>}
        {requirements.length > 0 && <DetailSection title="Requirements" icon="checklist">
          <DetailDisclosure key={`requirements-${job.id}`} enabled={requirements.length > tokens.preview.requirements}
            moreLabel={`Show all ${requirements.length} requirements`} lessLabel="Show fewer requirements" preview={renderRequirements(requirements.slice(0, tokens.preview.requirements))}>
            {renderRequirements(requirements)}
          </DetailDisclosure>
        </DetailSection>}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, tokens.space.card), backgroundColor: theme.card, borderTopColor: theme.border }]}>
        {(applicationStatus === 'error' || bookmarkStatus === 'error') && <View style={[styles.footerContent, { alignItems: 'center', marginBottom: tokens.space.small }]}>
          <Text style={[tokens.type.label, { flex: 1, color: theme.mutedForeground }]}>Some job status details couldn’t load.</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry job status" onPress={() => setRetryCount(value => value + 1)} style={styles.inlineAction}>
            <Text style={[tokens.type.action, { color: theme.primary }]}>Retry</Text>
          </TouchableOpacity>
        </View>}
        <View style={styles.footerContent}>
          <TouchableOpacity onPress={handleSendMessage} accessibilityRole="button" accessibilityLabel="Message employer" activeOpacity={0.7}
            style={[styles.messageAction, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <MaterialIcons name="chat-bubble-outline" size={18} color={theme.primary} />
            <Text style={[tokens.type.action, { color: theme.foreground }]}>Message</Text>
          </TouchableOpacity>
          {isApplied ? <View accessibilityLabel="Application submitted" style={[styles.applyAction, { backgroundColor: theme.muted }]}>
            <MaterialIcons name="check-circle" size={18} color={theme.success} />
            <Text style={[tokens.type.action, { color: theme.success }]}>Applied</Text>
          </View> : <TouchableOpacity onPress={() => handleApplyJob()} disabled={applying || applicationStatus !== 'ready'} accessibilityState={{ disabled: applying || applicationStatus !== 'ready', busy: applying || applicationStatus === 'loading' }}
            accessibilityRole="button" accessibilityLabel="Apply now" activeOpacity={0.8}
            style={[styles.applyAction, { backgroundColor: theme.primary, opacity: applying || applicationStatus !== 'ready' ? 0.7 : 1 }]}>
            <View style={styles.applyLabelRow}>
              <View accessible={false} style={styles.applyAccessory} />
              <Text style={[tokens.type.action, { flex: 1, textAlign: 'center', color: theme.primaryForeground }]}>{applying ? 'Applying…' : applicationStatus === 'loading' ? 'Checking status…' : applicationStatus === 'error' ? 'Status unavailable' : 'Apply now'}</Text>
              <View accessible={false} style={styles.applyAccessory}>
                {applying ? <ActivityIndicator size="small" color={theme.primaryForeground} /> : <MaterialIcons name="arrow-forward" size={18} color={theme.primaryForeground} />}
              </View>
            </View>
          </TouchableOpacity>}
        </View>
      </View>

      {/* Three-dots Menu Dropdown Modal */}
      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.4)' }}
          onPress={() => setMenuVisible(false)}
        >
          <View
            style={{
              position: 'absolute',
              backgroundColor: colors.surface,
              borderRadius: 16,
              padding: 8,
              borderWidth: 1,
              borderColor: colors.border,
              width: 224,
              top: insets.top + 60,
              right: 20,
              elevation: 10,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.18,
              shadowRadius: 14,
            }}
          >
            {/* Save / Unsave Option */}
            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                handleToggleBookmark();
              }}
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, gap: 12 }}
            >
              <MaterialIcons
                name={isBookmarked ? 'bookmark' : 'bookmark-border'}
                size={20}
                color={isBookmarked ? '#DC2626' : colors.text}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>
                  {isBookmarked ? 'Saved' : 'Save Job'}
                </Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                  {isBookmarked ? 'Remove from saved' : 'Add to bookmarks'}
                </Text>
              </View>
            </TouchableOpacity>

            {/* Share Option */}
            <TouchableOpacity
              onPress={handleShareJob}
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, gap: 12 }}
            >
              <MaterialIcons name="share" size={20} color={colors.text} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Share Job</Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>Send to classmates</Text>
              </View>
            </TouchableOpacity>

            <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 4, marginHorizontal: 8 }} />

            {/* Report Option */}
            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                if (hasReported) {
                  setNotification({
                    visible: true,
                    title: 'Report Already Submitted',
                    message:
                      'You have already reported this job. Our safety and moderation team is currently reviewing your report.',
                    iconName: 'check-circle',
                    iconColor: '#16A34A',
                    iconBgColor: isDark ? 'rgba(22, 163, 74, 0.15)' : 'bg-emerald-50',
                    primaryButtonText: 'Understood',
                    onPrimaryPress: closeNotification,
                  });
                } else {
                  router.push({
                    pathname: '/students/report',
                    params: {
                      targetName: job?.title || companyName,
                      targetType: 'job',
                      jobId: String(job?.id || id || ''),
                      reportedUserId: String(job?.employer?.user_id || job?.household?.user_id || job?.user_id || ''),
                    },
                  });
                }
              }}
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, gap: 12 }}
            >
              <MaterialIcons name="outlined-flag" size={20} color={colors.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#EF4444' }}>
                  {hasReported ? 'Already Reported' : 'Report Job'}
                </Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                  {hasReported ? 'Under admin review' : 'Flag suspicious job'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <NotificationModal
        visible={notification.visible}
        title={notification.title}
        message={notification.message}
        iconName={notification.iconName}
        iconColor={notification.iconColor}
        iconBgColor={notification.iconBgColor}
        primaryButtonText={notification.primaryButtonText}
        onPrimaryPress={notification.onPrimaryPress}
        secondaryButtonText={notification.secondaryButtonText}
        onSecondaryPress={notification.onSecondaryPress}
        onRequestClose={closeNotification}
        onBackdropPress={notification.onBackdropPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: tokens.space.page, paddingBottom: tokens.space.gap, borderBottomWidth: 1 },
  headerContent: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.small, maxWidth: tokens.contentWidth - tokens.space.page * 2, width: '100%', alignSelf: 'center' },
  headerLeading: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: tokens.space.small },
  headerButton: { ...tokens.control, width: 48, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  content: { padding: tokens.space.page, paddingBottom: tokens.space.large, maxWidth: tokens.contentWidth, width: '100%', alignSelf: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.small },
  tag: { maxWidth: '100%', borderRadius: tokens.radius.badge, paddingHorizontal: tokens.space.small, paddingVertical: tokens.space.tiny },
  requirement: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.small },
  timeSlot: { borderTopWidth: 1, paddingTop: tokens.space.card },
  availability: { borderTopWidth: 1, paddingTop: tokens.space.card, marginTop: tokens.space.card },
  inlineAction: { ...tokens.control, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', alignSelf: 'flex-start', gap: tokens.space.small, marginTop: tokens.space.small },
  footer: { paddingHorizontal: tokens.space.page, paddingTop: tokens.space.gap, borderTopWidth: 1 },
  footerContent: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.small, maxWidth: tokens.contentWidth - tokens.space.page * 2, width: '100%', alignSelf: 'center' },
  messageAction: { ...tokens.control, flex: 1, minWidth: 120, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: tokens.space.small, paddingHorizontal: tokens.space.gap, paddingTop: tokens.space.gap - tokens.actionContentOffset, paddingBottom: tokens.space.gap + tokens.actionContentOffset, borderWidth: 1 },
  applyAction: { ...tokens.control, flex: 1.4, minWidth: 145, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: tokens.space.small, paddingHorizontal: tokens.space.card, paddingTop: tokens.space.gap - tokens.actionContentOffset, paddingBottom: tokens.space.gap + tokens.actionContentOffset },
  applyLabelRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: tokens.space.small },
  applyAccessory: { width: tokens.space.page, alignItems: 'center', justifyContent: 'center' },
});
