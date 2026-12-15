import { startApplicationRefresh } from '@/utils/applicationRefresh';
import Avatar from '@/components/ui/Avatar';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import { employerDashboardTheme, employerDashboardTokens as tokens } from '@/constants/employerDashboardTokens';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import React, { useState, useCallback, useRef } from 'react';
import { ActivityIndicator, FlatList, Keyboard, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api from '@/api/axios';
import { useDarkMode } from '@/hooks/useDarkMode';

const FILTER_TABS = ['All', 'Pending', 'Viewed', 'Shortlisted', 'Interview', 'Accepted', 'Completed', 'Rejected', 'Cancelled', 'Terminated'] as const;

function applicationStatus(status: string, isDark: boolean) {
  const statuses: Record<string, { label: string; color: string; background: string }> = {
    pending: { label: 'Pending', color: isDark ? '#FCD34D' : '#B45309', background: isDark ? '#422F16' : '#FFFBEB' },
    viewed: { label: 'Viewed', color: isDark ? '#93C5FD' : '#1D4ED8', background: isDark ? '#172F4D' : '#EFF6FF' },
    shortlisted: { label: 'Shortlisted', color: isDark ? '#C7D2FE' : '#4338CA', background: isDark ? '#2A2850' : '#EEF2FF' },
    interview: { label: 'For interview', color: isDark ? '#67E8F9' : '#0E7490', background: isDark ? '#163B45' : '#ECFEFF' },
    accepted: { label: 'Accepted', color: isDark ? '#22C55E' : '#15803D', background: isDark ? '#17372F' : '#F0FDF4' },
    completed: { label: 'Completed', color: isDark ? '#22C55E' : '#15803D', background: isDark ? '#17372F' : '#F0FDF4' },
    rejected: { label: 'Rejected', color: isDark ? '#FF6666' : '#D32F2F', background: isDark ? '#3A242E' : '#FFF1F2' },
    terminated: { label: 'Terminated', color: isDark ? '#FF6666' : '#D32F2F', background: isDark ? '#3A242E' : '#FFF1F2' },
    cancelled: { label: 'Cancelled', color: isDark ? '#A8B5C8' : '#526176', background: isDark ? '#263449' : '#F1F5F9' },
  };
  return statuses[status] || { label: status || 'Status unavailable', color: isDark ? '#A8B5C8' : '#526176', background: isDark ? '#263449' : '#F1F5F9' };
}

export default function ApplicantsListScreen() {
  const { isDark, colors } = useDarkMode();
  const theme = employerDashboardTheme(colors, isDark);
  const insets = useSafeAreaInsets();
  const { jobId, jobTitle } = useLocalSearchParams<{ jobId?: string; jobTitle?: string }>();
  const listRef = useRef<FlatList<any>>(null);
  const [applicants, setApplicants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<string>('All');

  const fetchApplicants = useCallback(async (isBackground = false) => {
    try {
      if (!isBackground) { setLoading(true); setLoadError(false); }
      const url = jobId ? `/employer/jobs/${jobId}/applicants` : '/employer/applicants';
      const response = await api.get(url);
      if (response.data?.status !== 'success' || !Array.isArray(response.data.applicants)) throw new Error('Applicants unavailable');
      setApplicants(response.data.applicants);
      setLoadError(false);
    } catch (error) {
      setLoadError(true);
      if (!isBackground) console.error('Error fetching applicants:', error);
    } finally {
      if (!isBackground) { setLoading(false); setRefreshing(false); }
    }
  }, [jobId]);

  useFocusEffect(useCallback(() => {
    let isMounted = true;
    void fetchApplicants(false);
    const stopRefresh = startApplicationRefresh(() => {
      if (isMounted) return fetchApplicants(true);
    }, { jobId: typeof jobId === 'string' ? jobId : undefined });
    return () => { isMounted = false; stopRefresh(); };
  }, [fetchApplicants, jobId]));

  const onRefresh = () => { setRefreshing(true); void fetchApplicants(false); };
  const getName = (app: any) => String(app.student?.student_name || app.student?.name || 'Student applicant');
  const getPosition = (app: any) => String(app.job?.title || app.position || jobTitle || 'Job application');
  const getStatus = (app: any) => String(app.status || 'pending').trim().toLowerCase();
  const filteredApplicants = applicants.filter(app => {
    const query = searchQuery.trim().toLowerCase();
    return (!query || getName(app).toLowerCase().includes(query) || getPosition(app).toLowerCase().includes(query))
      && (selectedFilter === 'All' || getStatus(app) === selectedFilter.toLowerCase());
  });
  const resetFilters = () => { setSearchQuery(''); setSelectedFilter('All'); listRef.current?.scrollToOffset({ offset: 0, animated: false }); };

  const renderApplicant = ({ item: app }: { item: any }) => {
    const name = getName(app);
    const status = applicationStatus(getStatus(app), isDark);
    return <TouchableOpacity onPress={() => router.push(`/employer/applicant-details?applicationId=${app.id}` as any)}
      activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`View application from ${name}`}
      style={[styles.applicant, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Avatar uri={app.student?.avatar} name={name} size={44} fallbackBackgroundColor={theme.muted} fallbackTextColor={theme.foreground} initialsStyle={{ fontSize: 16, fontWeight: '600' }} />
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <Text style={{ fontSize: 15, lineHeight: 22, fontWeight: '600', color: theme.foreground }} numberOfLines={2}>{name}</Text>
        <Text style={[tokens.type.label, { color: theme.actionText, fontWeight: '500' }]} numberOfLines={2}>{getPosition(app)}</Text>
        <Text style={[tokens.type.label, { color: theme.secondary }]} numberOfLines={2}>{app.student?.student_school_name || app.student?.school || 'School not provided'}</Text>
        <View style={[styles.status, { backgroundColor: status.background }]}>
          <Text style={[tokens.type.label, { color: status.color, fontWeight: '500' }]}>{status.label}</Text>
        </View>
      </View>
      <MaterialIcons name="chevron-right" size={22} color={theme.primary} accessible={false} />
    </TouchableOpacity>;
  };

  const empty = () => {
    const hasFilters = searchQuery.trim().length > 0 || selectedFilter !== 'All';
    return <View style={styles.empty}>
      {loading ? <ActivityIndicator size="large" color={theme.primary} /> : <MaterialIcons name={loadError ? 'wifi-off' : hasFilters ? 'person-search' : 'people-outline'} size={36} color={theme.primary} accessible={false} />}
      <Text accessibilityRole="header" style={[tokens.type.section, { color: theme.foreground, textAlign: 'center' }]}>{loading ? 'Loading applicants' : loadError ? 'Unable to load applicants' : hasFilters ? 'No matching applicants' : 'No applications yet'}</Text>
      <Text style={[tokens.type.body, { color: theme.secondary, textAlign: 'center' }]}>{loading ? 'Getting your latest applications.' : loadError ? 'Check your connection and try again.' : hasFilters ? 'Try another name, position or status.' : 'Student applications will appear here when they apply to your openings.'}</Text>
      {!loading && <TouchableOpacity onPress={loadError ? onRefresh : hasFilters ? resetFilters : () => router.back()} activeOpacity={0.8}
        accessibilityRole="button" accessibilityLabel={loadError ? 'Retry loading applicants' : hasFilters ? 'Clear applicant filters' : 'Go back'}
        style={[styles.emptyAction, { backgroundColor: theme.primary }]}>
        <Text style={[tokens.type.action, { color: theme.onPrimary }]}>{loadError ? 'Try again' : hasFilters ? 'Clear filters' : 'Go back'}</Text>
        <MaterialIcons name={loadError ? 'refresh' : hasFilters ? 'filter-alt-off' : 'arrow-back'} size={18} color={theme.onPrimary} accessible={false} />
      </TouchableOpacity>}
    </View>;
  };

  return <View style={[styles.screen, { backgroundColor: theme.background }]}>
    <SafeStatusBar backgroundColor={theme.surface} darkBackgroundColor={theme.surface} />
    <View style={{ backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Back to previous screen" style={styles.iconButton}>
            <MaterialIcons name="arrow-back" size={23} color={theme.foreground} accessible={false} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4, color: theme.foreground }}>{jobTitle ? 'Applicants' : 'All applicants'}</Text>
        </View>
        {!!jobTitle && <View style={styles.jobScope}>
          <MaterialIcons name="work-outline" size={18} color={theme.primary} accessible={false} />
          <Text style={[tokens.type.body, { flex: 1, color: theme.secondary }]}>{jobTitle}</Text>
        </View>}
        <View style={[styles.search, { backgroundColor: theme.muted, borderColor: searchFocused ? theme.primary : 'transparent' }]}>
          <MaterialIcons name="search" size={22} color={searchFocused ? theme.primary : theme.secondary} accessible={false} />
          <TextInput value={searchQuery} onChangeText={value => { setSearchQuery(value); listRef.current?.scrollToOffset({ offset: 0, animated: false }); }}
            accessibilityLabel="Search applicants" placeholder="Search name or position" placeholderTextColor={theme.secondary}
            autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()}
            onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)}
            style={{ flex: 1, minWidth: 0, minHeight: 50, paddingVertical: 12, paddingHorizontal: 0, fontSize: 16, lineHeight: 24, color: theme.foreground }} />
          {!!searchQuery && <TouchableOpacity onPress={() => setSearchQuery('')} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Clear applicant search" style={styles.iconButton}>
            <MaterialIcons name="close" size={19} color={theme.secondary} accessible={false} />
          </TouchableOpacity>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} keyboardShouldPersistTaps="handled">
          {FILTER_TABS.map(filter => {
            const selected = selectedFilter === filter;
            const count = filter === 'All' ? applicants.length : applicants.filter(app => getStatus(app) === filter.toLowerCase()).length;
            return <TouchableOpacity key={filter} onPress={() => { setSelectedFilter(filter); listRef.current?.scrollToOffset({ offset: 0, animated: false }); }}
              activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Filter ${filter.toLowerCase()} applicants`} accessibilityState={{ selected }}
              style={[styles.filter, { backgroundColor: selected ? theme.primary : theme.surface, borderColor: selected ? theme.primary : theme.border }]}>
              <Text style={[tokens.type.action, { color: selected ? theme.onPrimary : theme.secondary }]}>{filter}</Text>
              {!loading && !(loadError && !applicants.length) && <View style={[styles.filterCount, { backgroundColor: selected ? 'rgba(255,255,255,0.18)' : theme.muted }]}>
                <Text style={{ fontSize: 11, lineHeight: 16, color: selected ? theme.onPrimary : theme.secondary }}>{count}</Text>
              </View>}
            </TouchableOpacity>;
          })}
        </ScrollView>
      </View>
    </View>
    <FlatList ref={listRef} style={{ flex: 1 }} data={loading ? [] : filteredApplicants} renderItem={renderApplicant} keyExtractor={app => String(app.id)}
      contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom + 16, 24) }]} showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} tintColor={theme.primary} />}
      ListHeaderComponent={!loading && applicants.length > 0 ? <View style={{ gap: 12, marginBottom: 12 }}>
        {loadError && <TouchableOpacity onPress={onRefresh} accessibilityRole="button" accessibilityLabel="Reconnect applicants list" activeOpacity={0.75}
          style={{ minHeight: 48, padding: 12, borderRadius: 14, backgroundColor: theme.accentSurface, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MaterialIcons name="refresh" size={20} color={theme.primary} accessible={false} />
          <Text style={[tokens.type.label, { flex: 1, color: theme.actionText }]}>Could not update applicants. Tap to retry.</Text>
        </TouchableOpacity>}
        <Text style={[tokens.type.label, { color: theme.secondary, paddingHorizontal: 4 }]}>{filteredApplicants.length} {filteredApplicants.length === 1 ? 'application' : 'applications'}{searchQuery.trim() || selectedFilter !== 'All' ? ' found' : ''}</Text>
      </View> : null}
      ListEmptyComponent={empty()} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  jobScope: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingBottom: 12 },
  search: { minHeight: 52, borderRadius: 16, borderWidth: 1, paddingLeft: 14, paddingRight: 2, flexDirection: 'row', alignItems: 'center', gap: 10 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 14, paddingBottom: 2 },
  filter: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterCount: { minWidth: 20, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2, alignItems: 'center' },
  listContent: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 16, flexGrow: 1 },
  applicant: { borderWidth: 1, borderRadius: 20, padding: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  status: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, marginTop: 2, maxWidth: '100%' },
  empty: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 48, gap: 12 },
  emptyAction: { minHeight: 48, paddingHorizontal: 18, paddingVertical: 12, marginTop: 8, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});
