import { startApplicationRefresh } from '@/utils/applicationRefresh';
import HomeJobCard from '@/components/student/HomeOpportunityCard';
import StudentTabBarSpacer from '@/components/student/StudentTabBarSpacer';
import StudentHeaderActions from '@/components/student/StudentHeaderActions';
import { Colors } from '@/constants/colors';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import { useDarkMode } from '@/hooks/useDarkMode';
import { router, useFocusEffect } from 'expo-router';
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
  RefreshControl,
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  TextInput,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import api from '@/api/axios';
import { resolveMediaUrl } from '@/utils/media';
import { matchJobWithQuery } from '@/utils/fuzzySearch';
import { getAppliedJobIds } from '@/utils/jobApplications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SideDrawerMenu from '@/components/ui/modals/SideDrawerMenu';
import NotificationModal from '@/components/ui/modals/NotificationModal';

const salaryFilters = ['₱50-₱75/day', '₱75-₱100/day', '₱100-₱150/day', '₱150+/day'];
const distanceFilters = ['< 1 km', '< 3 km', '< 5 km', 'Any'];
const scheduleFilters = ['Flexible', 'Morning', 'Afternoon', 'Evening', 'Whole Day', 'Midnight', 'Weekends'];
const defaultCategories = ['Food Service', 'Retail', 'Tutoring', 'Delivery', 'Admin', 'Freelance'];

const parseJsonField = (field: any) => {
  if (!field) return [];
  if (Array.isArray(field)) return field;
  try {
    const parsed = JSON.parse(field);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<any>>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [bookmarkErrorVisible, setBookmarkErrorVisible] = useState(false);
  const [loadError, setLoadError] = useState(false);

  // States para sa mga karagdagang filters
  const [selectedSalary, setSelectedSalary] = useState<string | null>(null);
  const [selectedDistance, setSelectedDistance] = useState<string | null>(null);
  const [selectedSchedule, setSelectedSchedule] = useState<string | null>(null);

  // States para sa API data
  const [allJobs, setAllJobs] = useState<any[]>([]);
  const [savedJobs, setSavedJobs] = useState<any[]>([]);
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isDrawerVisible, setDrawerVisible] = useState(false);
  const [studentProfile, setStudentProfile] = useState<{
    name: string;
    avatarUri?: string | null;
    avatarInitials?: string;
    isVerified?: boolean;
    rejectionReason?: string | null;
  }>({
    name: 'Student',
  });

  useEffect(() => {
    AsyncStorage.getItem('userProfile').then((stored) => {
      if (stored) {
        try {
          const profile = JSON.parse(stored);
          const fullName = profile.student_name || 'Student';
          const nameParts = fullName.trim().split(' ');
          const initials = nameParts.length >= 2
            ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
            : fullName.substring(0, 2).toUpperCase();
          const avatarUrl = resolveMediaUrl(profile.avatar_url ?? profile.avatar ?? profile.profile_picture);
          setStudentProfile({
            name: fullName,
            avatarUri: avatarUrl,
            avatarInitials: initials,
            isVerified: profile.isVerified === 1 || profile.isVerified === true,
            rejectionReason: profile.rejection_reason || null,
          });
        } catch {
          console.warn('Unable to read the stored student profile.');
        }
      }
    }).catch(() => console.warn('Unable to load the student profile.'));
  }, []);

  const getCleanSchedule = (job: any) => {
    if (!job.time_slot) return 'Flexible';
    const days = parseJsonField(job.available_days);
    return days.length ? `${days.join(', ')} · ${job.time_slot}` : job.time_slot;
  };

  const formatDistance = (rawDist: any) => {
    if (rawDist == null || isNaN(parseFloat(rawDist))) return '';
    const dist = parseFloat(rawDist);
    if (dist < 0.1) return '< 100m away';
    if (dist < 1) return `${Math.round(dist * 1000)}m away`;
    return `${dist.toFixed(1)} km away`;
  };


  const fetchJobsData = useCallback(async () => {
    setLoadError(false);
    try {
      const response = await api.get('/student/all-jobs');
      if (response.data && response.data.status === 'success') {
        setAllJobs(response.data.jobs);
      } else {
        setLoadError(true);
      }

      // Kunin ang saved jobs para malaman kung alin ang naka-pula
      const savedResponse = await api.get('/student/saved-jobs');
      if (savedResponse.data && savedResponse.data.status === 'success') {
        setSavedJobs(savedResponse.data.jobs);
      }

      // Kunin ang student applications para malaman kung alin ang applied na
      const appResponse = await api.get('/student/applications');
      if (appResponse.data && appResponse.data.status === 'success') {
        setAppliedJobIds(getAppliedJobIds(appResponse.data.applications || []));
      }
    } catch (error) {
      console.error('Error fetching jobs for search:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchJobsData();
      return startApplicationRefresh(fetchJobsData, { topics: ['jobs', 'applications', 'profile'] });
    }, [fetchJobsData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchJobsData();
    setRefreshing(false);
  };

  // Function para i-toggle ang bookmark direkta sa Search screen
  const handleToggleBookmark = async (jobId: string) => {
    try {
      const response = await api.post('/student/toggle-save-job', { job_id: jobId });
      if (response.data && response.data.status === 'success') {
        // I-refresh ang saved jobs para mag-update agad ang pulang icon
        const savedResponse = await api.get('/student/saved-jobs');
        if (savedResponse.data && savedResponse.data.status === 'success') {
          setSavedJobs(savedResponse.data.jobs);
        }
      }
    } catch (error: any) {
      console.error('Error toggling bookmark:', error);
      setBookmarkErrorVisible(true);
    }
  };

  // Pinagsamang filtering at fuzzy matching logic para sa totoong API data
  const { filteredJobs, isShowingClosest } = useMemo(() => {
    if (!allJobs || allJobs.length === 0) {
      return { filteredJobs: [], isShowingClosest: false };
    }

    // 1. Unang i-filter ayon sa Category, Schedule, Salary, at Distance
    const baseFiltered = allJobs.filter((job) => {
      const matchesCategory = selectedCategory
        ? job.category?.trim().toLowerCase() === selectedCategory.toLowerCase()
        : true;

      const timeSlot = String(job.time_slot || '').toLowerCase();
      const days = parseJsonField(job.available_days).map((day: string) => String(day).toLowerCase());
      const matchesSchedule = !selectedSchedule ? true
        : selectedSchedule === 'Weekends' ? days.some((day: string) => day.startsWith('sat') || day.startsWith('sun'))
          : selectedSchedule === 'Flexible' ? !timeSlot || timeSlot.includes('flexible')
            : timeSlot.includes(selectedSchedule.toLowerCase()) || days.some((day: string) => day.includes(selectedSchedule.toLowerCase()));

      let matchesSalary = true;
      if (selectedSalary) {
        const sal = parseFloat(job.salary) || 0;
        if (selectedSalary === '₱50-₱75/day') matchesSalary = sal >= 50 && sal <= 75;
        else if (selectedSalary === '₱75-₱100/day') matchesSalary = sal >= 75 && sal <= 100;
        else if (selectedSalary === '₱100-₱150/day') matchesSalary = sal >= 100 && sal <= 150;
        else if (selectedSalary === '₱150+/day') matchesSalary = sal >= 150;
        // These filters compare daily rates; hourly amounts are a different basis.
        matchesSalary = matchesSalary && job.salary_type !== 'hour';
      }

      let matchesDistance = true;
      if (selectedDistance && selectedDistance !== 'Any') {
        const dist = parseFloat(job.distance);
        matchesDistance = Number.isFinite(dist) && dist >= 0;
        if (matchesDistance) {
          if (selectedDistance === '< 1 km') matchesDistance = dist < 1;
          else if (selectedDistance === '< 3 km') matchesDistance = dist < 3;
          else if (selectedDistance === '< 5 km') matchesDistance = dist < 5;
        }
      }

      return matchesCategory && matchesSchedule && matchesSalary && matchesDistance;
    });

    if (!searchQuery.trim()) {
      return { filteredJobs: baseFiltered, isShowingClosest: false };
    }

    // 2. Fuzzy / Typo matching gamit ang query proximity at field weights
    const scoredJobs = baseFiltered.map((job) => {
      const companyName = job.household?.household_name || job.employer?.employer_name || 'Employer';
      const locationName = job.household?.location || job.employer?.location || 'Pinamalayan';
      const skills = parseJsonField(job.skills);
      const requirements = parseJsonField(job.requirements);

      const match = matchJobWithQuery(searchQuery, [
        { value: job.title, weight: 1.0 },       // Job Title ang pinaka-mataas na priority (100%)
        { value: job.category, weight: 0.85 },   // Category
        { value: companyName, weight: 0.8 },     // Employer / Household name
        { value: skills, weight: 0.75 },         // Skills
        { value: requirements, weight: 0.7 },   // Requirements
        { value: locationName, weight: 0.65 },   // Location
        { value: job.description, weight: 0.6 }, // Description
      ]);

      return {
        job,
        score: match.score,
        matches: match.matches,
        isApproximate: match.isApproximate,
      };
    });

    // PURE QUERY RELEVANCE: Kung ano ang pinakamalapit na result sa query, iyon ang nasa ibabaw!
    const matchedJobs = scoredJobs
      .filter((item) => item.matches)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.job);

    if (matchedJobs.length > 0) {
      return { filteredJobs: matchedJobs, isShowingClosest: false };
    }

    // 3. Fallback: kung walang direct match, ipakita ang mga pinakamalapit na resulta sa query (score > 0.05)
    const closestJobs = scoredJobs
      .filter((item) => item.score > 0.05)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((item) => item.job);

    if (closestJobs.length > 0) {
      return { filteredJobs: closestJobs, isShowingClosest: true };
    }

    return { filteredJobs: [], isShowingClosest: false };
  }, [allJobs, searchQuery, selectedCategory, selectedSchedule, selectedSalary, selectedDistance]);

  const { colors, isDark } = useDarkMode();
  const accentSurface = isDark ? 'rgba(220, 38, 38, 0.12)' : '#FFF1F2';
  const accentText = Colors.primary;
  const categories = useMemo(() => {
    const options = [...defaultCategories, ...allJobs.map((job) => job.category).filter(Boolean)];
    const unique = new Map<string, string>();
    options.forEach((category: string) => {
      const label = category.trim();
      if (label) unique.set(label.toLowerCase(), label);
    });
    return ['All', ...unique.values()];
  }, [allJobs]);
  const activeFilters = [
    selectedCategory && { label: selectedCategory, clear: () => setSelectedCategory(null) },
    selectedSalary && { label: selectedSalary, clear: () => setSelectedSalary(null) },
    selectedDistance && selectedDistance !== 'Any' && { label: selectedDistance, clear: () => setSelectedDistance(null) },
    selectedSchedule && { label: selectedSchedule, clear: () => setSelectedSchedule(null) },
  ].filter((filter): filter is { label: string; clear: () => void } => Boolean(filter));

  const resetFilters = () => {
    setSelectedCategory(null);
    setSelectedSalary(null);
    setSelectedDistance(null);
    setSelectedSchedule(null);
  };


  const openFilters = () => { Keyboard.dismiss(); setShowFilters(true); };
  const scrollToResults = () => listRef.current?.scrollToOffset({ offset: 0, animated: true });

  const renderFilterGroup = (
    title: string, icon: keyof typeof MaterialIcons.glyphMap, options: string[],
    selected: string | null, select: (value: string | null) => void, helper?: string,
  ) => <View style={styles.filterGroup}>
    <View style={styles.groupHeading}>
      <MaterialIcons name={icon} size={21} color={Colors.primary} accessible={false} />
      <Text style={[styles.groupTitle, { color: colors.text }]}>{title}</Text>
    </View>
    {!!helper && <Text style={[styles.helper, { color: colors.textSecondary }]}>{helper}</Text>}
    <View style={styles.options}>
      {options.map(option => {
        const selectedOption = selected === option;
        return <TouchableOpacity key={option} accessibilityRole="button"
          accessibilityLabel={`${title}: ${option}`} accessibilityState={{ selected: selectedOption }}
          onPress={() => select(selectedOption ? null : option)} activeOpacity={0.75}
          style={[styles.option, { backgroundColor: selectedOption ? Colors.primary : colors.background, borderColor: selectedOption ? Colors.primary : colors.border }]}>
          {selectedOption && <MaterialIcons name="check" size={16} color="#FFFFFF" accessible={false} />}
          <Text style={[styles.optionText, { color: selectedOption ? '#FFFFFF' : colors.textSecondary }]}>{option}</Text>
        </TouchableOpacity>;
      })}
    </View>
  </View>;

  const renderListHeader = () => <View style={styles.resultsHeader}>
    {activeFilters.length > 0 && <View style={styles.activeFilters}>
      {activeFilters.map(filter => <TouchableOpacity key={filter.label} onPress={filter.clear}
        accessibilityRole="button" accessibilityLabel={`Remove ${filter.label} filter`} activeOpacity={0.75}
        style={[styles.activeChip, { backgroundColor: accentSurface, borderColor: Colors.primary + '40' }]}>
        <Text style={[styles.optionText, { color: accentText }]}>{filter.label}</Text>
        <MaterialIcons name="close" size={15} color={accentText} accessible={false} />
      </TouchableOpacity>)}
      <TouchableOpacity onPress={resetFilters} accessibilityRole="button" accessibilityLabel="Clear active filters" style={styles.clear}>
        <Text style={[styles.actionText, { color: accentText }]}>Clear all</Text>
      </TouchableOpacity>
    </View>}
    <View style={styles.resultHeading}>
      <Text style={[styles.resultsTitle, { color: colors.text }]}>{isShowingClosest ? 'Closest matches' : searchQuery.trim() ? 'Search results' : 'Explore jobs'}</Text>
      {!loading && <Text style={[styles.resultCount, { color: colors.textSecondary }]}>{filteredJobs.length} {filteredJobs.length === 1 ? 'job' : 'jobs'}</Text>}
    </View>
    {isShowingClosest && !loading && <View style={[styles.notice, { backgroundColor: isDark ? '#422F16' : '#FFFBEB' }]}>
      <MaterialIcons name="search" size={18} color={isDark ? '#FCD34D' : '#92400E'} accessible={false} />
      <Text style={[styles.noticeText, { color: isDark ? '#FCD34D' : '#92400E' }]}>No exact match. Try these related opportunities.</Text>
    </View>}
    {loadError && allJobs.length > 0 && <TouchableOpacity onPress={onRefresh} activeOpacity={0.75} accessibilityRole="button"
      accessibilityLabel="Retry refreshing jobs" style={[styles.notice, { backgroundColor: accentSurface }]}>
      <MaterialIcons name="refresh" size={20} color={accentText} accessible={false} />
      <Text style={[styles.noticeText, { color: accentText }]}>Could not refresh jobs. Tap to try again.</Text>
    </TouchableOpacity>}
  </View>;

  const renderEmptyState = () => <View style={styles.empty}>
    {loading ? <ActivityIndicator size="small" color={Colors.primary} /> : <View style={[styles.emptyIcon, { backgroundColor: accentSurface }]}>
      <MaterialIcons name={loadError ? 'wifi-off' : 'work-outline'} size={34} color={accentText} accessible={false} />
    </View>}
    <Text style={[styles.emptyTitle, { color: colors.text }]}>{loading ? 'Finding your next role' : loadError ? 'Could not load jobs' : 'No jobs found'}</Text>
    <Text style={[styles.emptyMessage, { color: colors.textSecondary }]}>{loading ? 'Getting the latest opportunities...' : loadError ? 'Check your connection, then try again.' : 'Try another job title or skill, or widen your filters.'}</Text>
    {!loading && <TouchableOpacity onPress={() => { if (loadError) void onRefresh(); else { setSearchQuery(''); resetFilters(); } }}
      activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={loadError ? 'Try again' : 'Reset search'} style={[styles.emptyButton, { backgroundColor: Colors.primary }]}>
      <Text style={styles.buttonText}>{loadError ? 'Try again' : 'Reset search'}</Text>
      <MaterialIcons name={loadError ? 'refresh' : 'arrow-forward'} size={18} color="#FFFFFF" accessible={false} />
    </TouchableOpacity>}
  </View>;

  const renderJob = ({ item: job }: { item: any }) => {
    const owner = job.household || job.employer;
    const salary = Number(job.salary);
    return <View style={styles.job}>
      <HomeJobCard job={{
        jobTitle: job.title,
        companyName: owner?.household_name || owner?.employer_name || 'Employer',
        companyLogo: resolveMediaUrl(owner?.avatar) ?? '',
        salary: Number.isFinite(salary) ? `₱${salary.toLocaleString('en-PH')}` : `₱${job.salary}`,
        salary_type: job.salary_type,
        location: owner?.location || 'Pinamalayan', distance: formatDistance(job.distance),
        schedule: getCleanSchedule(job), category: job.category || 'General',
        requirements: parseJsonField(job.requirements), skills: parseJsonField(job.skills),
        bookmarked: savedJobs.some(saved => String(saved.id) === String(job.id)),
        isApplied: appliedJobIds.has(String(job.id)),
        verified: owner?.isVerified === true || owner?.isVerified === 1,
        applicants: job.applications_count ?? 0,
      }} onPress={() => router.push(`/students/job-details?id=${job.id}`)}
        onBookmark={() => handleToggleBookmark(String(job.id))} />
    </View>;
  };

  return <View style={[styles.screen, { backgroundColor: colors.background }]}>
    <SafeStatusBar />
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => setDrawerVisible(true)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Open navigation menu" style={styles.iconButton}>
          <MaterialIcons name="menu" size={22} color={colors.text} accessible={false} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Search jobs</Text>
        <StudentHeaderActions />
      </View>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Find work that fits your student life.</Text>
      <View style={styles.searchRow}>
        <View style={[styles.inputContainer, { backgroundColor: colors.surface, borderColor: searchFocused ? Colors.primary : colors.border }]}>
          <MaterialIcons name="search" size={22} color={colors.textSecondary} accessible={false} />
          <TextInput accessibilityLabel="Search jobs, skills or employers" placeholder="Job title, skill or employer"
            value={searchQuery} onChangeText={setSearchQuery} placeholderTextColor={colors.textSecondary}
            autoCapitalize="none" autoCorrect={false} returnKeyType="search"
            onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)}
            onSubmitEditing={() => { Keyboard.dismiss(); scrollToResults(); }}
            style={[styles.input, { color: colors.text }]} />
          {!!searchQuery && <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" style={styles.iconButton}>
            <MaterialIcons name="close" size={19} color={colors.textSecondary} accessible={false} />
          </TouchableOpacity>}
        </View>
        <TouchableOpacity onPress={openFilters} activeOpacity={0.8} accessibilityRole="button"
          accessibilityLabel={`Open search filters${activeFilters.length ? `, ${activeFilters.length} active` : ''}`}
          accessibilityState={{ expanded: showFilters }} style={[styles.filterButton, { backgroundColor: Colors.primary }]}>
          <MaterialIcons name="tune" size={23} color="#FFFFFF" accessible={false} />
          {activeFilters.length > 0 && <View style={[styles.filterCount, { backgroundColor: colors.surface, borderColor: Colors.primary }]}>
            <Text style={[styles.filterCountText, { color: colors.text }]}>{activeFilters.length}</Text>
          </View>}
        </TouchableOpacity>
      </View>
    </View>
    <View style={[styles.categories, { borderBottomColor: colors.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.categoryContent}>
        {categories.map(category => {
          const selected = category === 'All' ? !selectedCategory : selectedCategory?.toLowerCase() === category.toLowerCase();
          return <TouchableOpacity key={category} onPress={() => { setSelectedCategory(category === 'All' ? null : category); scrollToResults(); }}
            activeOpacity={0.75} accessibilityRole="tab" accessibilityLabel={category === 'All' ? 'All jobs' : category}
            accessibilityState={{ selected }} style={[styles.category, { borderBottomColor: selected ? Colors.primary : 'transparent' }]}>
            <Text style={[styles.categoryText, { color: selected ? colors.text : colors.textSecondary, fontWeight: selected ? '700' : '500' }]}>{category === 'All' ? 'All jobs' : category}</Text>
          </TouchableOpacity>;
        })}
      </ScrollView>
    </View>
    <FlatList ref={listRef} style={styles.screen} data={loading ? [] : filteredJobs}
      keyExtractor={job => String(job.id)} renderItem={renderJob}
      ListHeaderComponent={renderListHeader()} ListEmptyComponent={renderEmptyState()} ListFooterComponent={StudentTabBarSpacer}
      contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} tintColor={Colors.primary} />} />

    <Modal transparent visible={showFilters} animationType="slide" onRequestClose={() => setShowFilters(false)}>
      <View style={[styles.modal, { paddingTop: insets.top }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss search filters" onPress={() => setShowFilters(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
            <View style={styles.headerRow}>
              <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.text }]}>Search filters</Text>
              <TouchableOpacity onPress={resetFilters} accessibilityRole="button" accessibilityLabel="Clear all filters" style={styles.clear}>
                <Text style={[styles.actionText, { color: accentText }]}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowFilters(false)} accessibilityRole="button" accessibilityLabel="Close search filters" style={styles.iconButton}>
                <MaterialIcons name="close" size={22} color={colors.text} accessible={false} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.helper, { color: colors.textSecondary }]}>Choose what works for your day.</Text>
          </View>
          <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {renderFilterGroup('Daily pay', 'payments', salaryFilters, selectedSalary, setSelectedSalary, 'Daily rates only. Hourly roles stay separate.')}
            {renderFilterGroup('Distance', 'near-me', distanceFilters, selectedDistance, setSelectedDistance)}
            {renderFilterGroup('Schedule', 'schedule', scheduleFilters, selectedSchedule, setSelectedSchedule)}
          </ScrollView>
          <View style={[styles.sheetFooter, { borderTopColor: colors.border }]}>
            <Text style={[styles.helper, { color: colors.textSecondary }]}>{activeFilters.length ? `${activeFilters.length} active ${activeFilters.length === 1 ? 'filter' : 'filters'}` : 'All opportunities'}</Text>
            <TouchableOpacity onPress={() => { setShowFilters(false); scrollToResults(); }} activeOpacity={0.8} accessibilityRole="button"
              accessibilityLabel={loading ? 'Show results' : `Show ${filteredJobs.length} ${filteredJobs.length === 1 ? 'job' : 'jobs'}`}
              style={[styles.apply, { backgroundColor: Colors.primary }]}>
              <Text style={styles.buttonText}>{loading ? 'Show results' : `Show ${filteredJobs.length} ${filteredJobs.length === 1 ? 'job' : 'jobs'}`}</Text>
              <MaterialIcons name="arrow-forward" size={18} color="#FFFFFF" accessible={false} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    <SideDrawerMenu visible={isDrawerVisible} onClose={() => setDrawerVisible(false)} user={{ name: studentProfile.name, role: 'student', avatarUri: studentProfile.avatarUri, avatarInitials: studentProfile.avatarInitials, isVerified: studentProfile.isVerified, rejectionReason: studentProfile.rejectionReason }} />
    <NotificationModal visible={bookmarkErrorVisible} title="Could not update saved jobs" message="Please try again in a moment." iconName="bookmark-border" onPrimaryPress={() => setBookmarkErrorVisible(false)} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { width: '100%', maxWidth: 672, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 23, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 13, lineHeight: 20, marginLeft: 4, marginTop: 10, marginBottom: 14 },
  searchRow: { flexDirection: 'row', gap: 10 },
  inputContainer: { flex: 1, minWidth: 0, minHeight: 52, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingLeft: 13 },
  input: { flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 9, fontSize: 14 },
  filterButton: { width: 52, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  filterCount: { position: 'absolute', right: -3, top: -5, minWidth: 20, height: 20, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  filterCountText: { fontSize: 11, fontWeight: '700' },
  categories: { width: '100%', maxWidth: 672, alignSelf: 'center', borderBottomWidth: 1 },
  categoryContent: { paddingHorizontal: 20, gap: 24 },
  category: { minHeight: 46, justifyContent: 'center', borderBottomWidth: 3, paddingBottom: 10, paddingTop: 5 },
  categoryText: { fontSize: 13, lineHeight: 20 },
  list: { width: '100%', maxWidth: 672, alignSelf: 'center', paddingBottom: 24 },
  resultsHeader: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 14 },
  resultHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultsTitle: { flex: 1, fontSize: 16, lineHeight: 24, fontWeight: '600' },
  resultCount: { fontSize: 12, lineHeight: 18 },
  activeFilters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 },
  activeChip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10 },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { fontSize: 12, fontWeight: '600' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, marginTop: 12, minHeight: 44 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 19 },
  empty: { alignItems: 'center', paddingHorizontal: 36, paddingTop: 40, paddingBottom: 40 },
  emptyIcon: { width: 80, height: 80, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  emptyTitle: { fontSize: 19, lineHeight: 27, fontWeight: '700', textAlign: 'center', marginTop: 18 },
  emptyMessage: { fontSize: 13, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  emptyButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 20, borderRadius: 12, marginTop: 22 },
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  job: { paddingHorizontal: 16 },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(3, 7, 18, 0.6)' },
  sheet: { width: '100%', maxWidth: 672, alignSelf: 'center', maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, overflow: 'hidden' },
  sheetHeader: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, borderBottomWidth: 1 },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  helper: { fontSize: 12, lineHeight: 19 },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  filterGroup: { marginBottom: 24 },
  groupHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  groupTitle: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderRadius: 10 },
  optionText: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
  sheetFooter: { paddingHorizontal: 20, paddingTop: 14, borderTopWidth: 1, gap: 10 },
  apply: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 12 },
});
