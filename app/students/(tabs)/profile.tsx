import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View, RefreshControl, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

import ProfileIdentityCard from '@/components/student/profile/ProfileIdentityCard';
import ProfileSection from '@/components/student/profile/ProfileSection';
import ProfileDocumentRow from '@/components/student/profile/ProfileDocumentRow';
import { ExpandableDetailText } from '@/components/student/job-details/DetailDisclosure';
import { studentProfileTheme, studentProfileTokens as tokens } from '@/constants/studentProfileTokens';
import StudentTabBarSpacer from '@/components/student/StudentTabBarSpacer';
import StudentHeaderActions from '@/components/student/StudentHeaderActions';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import AddSkillModal from '@/components/student/modals/AddSkillModal';
import EditAvailabilityModal from '@/components/student/modals/EditAvailabilityModal';
import WeeklyScheduleSummary from '@/components/schedule/WeeklyScheduleSummary';
import { scheduleDraft, weeklyHours } from '@/utils/weeklySchedule';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import LoadingModal from '@/components/ui/modals/LoadingModal';
import DocumentViewerModal from '@/components/ui/modals/DocumentViewerModal';
import SideDrawerMenu from '@/components/ui/modals/SideDrawerMenu';
import api from '@/api/axios';
import { resolveMediaUrl, mediaFilename } from '@/utils/media';
import { getDocumentAnalysisStatus } from '@/utils/documentAnalysis';

// Custom Hook natin!
import { useStudentProfile } from '@/hooks/useStudentProfile';
import { useDarkMode } from '@/hooks/useDarkMode';

const menuItems = [
  { icon: 'verified', label: 'Verification Status', route: '/students/verification-status' },
  { icon: 'settings', label: 'Settings', route: '/settings' },
  { icon: 'help-outline', label: 'Help Center', route: '/help-center' },
  { icon: 'info-outline', label: 'About DiskarTech', route: '/about-diskartech' },
  { icon: 'logout', label: 'Logout', route: '/auth/welcome', danger: true },
];

export default function ProfileScreen() {
  const { colors, isDark } = useDarkMode();
  const theme = studentProfileTheme(colors, isDark);
  const [activePanel, setActivePanel] = useState<'overview' | 'documents' | 'account'>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [isDrawerVisible, setDrawerVisible] = useState(false);
  const [scheduleExpanded, setScheduleExpanded] = useState(false);

  // Hinatak natin palabas lahat ng data at functions galing sa Custom Hook
  const {
    studentName, studentEmail, school, course, yearLevel, location, isVerified, rejectionReason, rating, reviewCount, profilePicUri, uploadedDocs,
    skills, isAddSkillModalVisible, setAddSkillModalVisible, handleSaveSkills,
    selectedDays, selectedTimeSlot, scheduleSlots, isAvailabilityModalVisible, setAvailabilityModalVisible, handleSaveAvailability, formatScheduleText,
    isLogoutModalVisible, setLogoutModalVisible, handleLogout,
    alertModalVisible, setAlertModalVisible, alertModalConfig, showAlertModal,
    handleUploadDocument, handleUploadProfilePic, fetchStudentProfile, uploadingDocument, uploadingProfilePicture
  } = useStudentProfile();

  const availability = scheduleDraft(scheduleSlots, selectedDays, selectedTimeSlot);
  const hasSchedule = availability.days.length > 0 || Boolean(selectedTimeSlot?.trim());
  const hours = weeklyHours(availability.slots).toLocaleString('en-PH', { maximumFractionDigits: 1 });
  const availabilitySummary = availability.days.length
    ? `${availability.days.length} available ${availability.days.length === 1 ? 'day' : 'days'}${availability.slots.length ? ` · ${hours} hrs/week` : ''}`
    : hasSchedule ? 'View your saved hours' : 'Add the days and hours you can work';

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchStudentProfile();
    } finally {
      setRefreshing(false);
    }
  };

  const isRejected = !isVerified && !!rejectionReason;

  const [viewerModalVisible, setViewerModalVisible] = useState(false);
  const [viewerConfig, setViewerConfig] = useState<{
    title: string;
    uri: string | null;
    filename?: string | null;
    field?: 'student_resume' | 'school_id' | 'coe';
  }>({ title: '', uri: null, filename: null });

  const fetchDocumentUri = async (field: 'student_resume' | 'school_id' | 'coe') => {
    const response = await api.get('/user/profile');
    return resolveMediaUrl(response.data?.profile?.[field]);
  };

  const handleViewDocument = async (type: 'student_resume' | 'school_id' | 'coe', title: string, rawPath?: string | null) => {
    if (!rawPath) {
      showAlertModal({
        title: 'Document Unavailable',
        message: 'No document path available to preview.',
        iconName: 'warning',
        iconColor: '#F59E0B',
        iconBgColor: 'bg-amber-50',
      });
      return;
    }
    try {
      // Cached profile links may have expired; request a fresh authorized link.
      const uri = await fetchDocumentUri(type);
      if (!uri) throw new Error('Document unavailable');
      setViewerConfig({ title, uri, filename: mediaFilename(uri), field: type });
      setViewerModalVisible(true);
    } catch {
      showAlertModal({ title: 'Document Unavailable', message: 'Unable to load this document. Please try again.', iconName: 'warning' });
    }
  };

  const accentSurface = theme.accentSurface;
  const accentText = theme.primary;
  const subtle = theme.accentSurface;
  const statusPalette = tokens.status[isDark ? 'dark' : 'light'];
  const validSkills = skills.filter((skill) => typeof skill === 'string' && skill.trim());
  const displayRating = Number.isFinite(rating) ? Math.max(0, Math.min(rating, 5)) : 0;
  const documentCount = (['student_resume_raw', 'school_id_raw', 'coe_raw'] as const).filter(key => Boolean(uploadedDocs[key])).length;

  const handleAddSkill = () => {
    if (skills.length >= 5) {
      showAlertModal({
        title: 'Limit Reached', message: 'You can only add up to 5 skills.', iconName: 'warning',
        iconColor: '#f59e0b', iconBgColor: 'bg-amber-50', primaryButtonText: 'OK', onPrimaryPress: () => setAlertModalVisible(false),
      });
      return;
    }
    setAddSkillModalVisible(true);
  };

  const renderInfoRow = (icon: keyof typeof MaterialIcons.glyphMap, label: string, value: string) => (
    <View key={label} style={[styles.infoRow, { borderBottomColor: theme.border }]}>
      <MaterialIcons name={icon} size={20} color={theme.mutedForeground} accessible={false} style={{ marginTop: 3 }} />
      <View style={{ flex: 1, gap: tokens.space.tiny }}>
        <Text style={[tokens.type.label, { color: theme.mutedForeground }]}>{label}</Text>
        <ExpandableDetailText text={String(value || 'Not specified')} lines={2} style={{ ...tokens.type.body, color: theme.foreground }} />
      </View>
    </View>
  );

  const renderDocument = (type: 'student_resume' | 'school_id' | 'coe', title: string, icon: keyof typeof MaterialIcons.glyphMap, forVerification = false) => {
    const filename = uploadedDocs[type];
    const rawPath = uploadedDocs[`${type}_raw`];
    const uploaded = Boolean(rawPath);
    const verified = forVerification && isVerified && uploaded;
    const status = type === 'student_resume' ? null : getDocumentAnalysisStatus(type, uploaded, uploadedDocs[`${type}_ai_is_valid`]);
    const documentColor = status?.verdict === 'invalid' ? statusPalette.danger : status?.verdict === 'pending' ? statusPalette.warning : uploaded ? statusPalette.success : theme.mutedForeground;
    const documentIcon: keyof typeof MaterialIcons.glyphMap = status?.verdict === 'invalid' ? 'error-outline' : status?.verdict === 'pending' ? 'hourglass-empty' : uploaded ? 'check-circle-outline' : 'upload-file';
    return <ProfileDocumentRow title={type === 'coe' ? 'COR / COE' : title} actionTitle={title} filename={filename} icon={icon}
      statusLabel={status?.label ?? (uploaded ? 'Uploaded' : 'Not uploaded')} statusColor={documentColor} statusIcon={documentIcon}
      uploaded={uploaded} locked={verified} busy={uploadingDocument !== null} divided={type !== 'student_resume'}
      onView={() => handleViewDocument(type, title, rawPath)} onUpload={() => handleUploadDocument(type, type === 'coe' ? 'COR/COE' : title)} />;
  };

  return (
    <View style={{ backgroundColor: theme.card }} className="flex-1">
      <SafeStatusBar backgroundColor={theme.card} darkBackgroundColor={theme.card} />
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => setDrawerVisible(true)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Open navigation menu" style={styles.headerButton}><MaterialIcons name="menu" size={22} color={theme.foreground} /></TouchableOpacity>
        <Text style={{ flex: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: theme.foreground }}>My profile</Text>
        <StudentHeaderActions />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />}>
        <ProfileIdentityCard name={String(studentName || 'Student')} email={String(studentEmail || '')} avatar={profilePicUri} school={school} location={location}
          verified={Boolean(isVerified)} rejected={isRejected} rating={displayRating} reviewCount={reviewCount}
          photoBusy={uploadingProfilePicture || uploadingDocument !== null} onPhoto={handleUploadProfilePic}
          onEdit={() => router.push('/edit-profile')} onVerification={() => router.push('/students/verification-status')} />
        <View accessibilityRole="tablist" style={[styles.panelTabs, { borderBottomColor: theme.border }]}>
          {([{ key: 'overview', label: 'Overview' }, { key: 'documents', label: 'Documents' }, { key: 'account', label: 'Account' }] as const).map(panel => {
            const selected = activePanel === panel.key;
            return <TouchableOpacity key={panel.key} accessibilityRole="tab" accessibilityLabel={`${panel.label} section`}
              accessibilityState={{ selected }} onPress={() => setActivePanel(panel.key)} activeOpacity={0.7}
              style={[styles.panelTab, { borderBottomColor: selected ? theme.navigationAccent : 'transparent' }]}>
              <Text style={[tokens.type.action, { color: selected ? theme.navigationAccent : theme.mutedForeground }]}>{panel.label}</Text>
            </TouchableOpacity>;
          })}
        </View>


        {activePanel === 'overview' && <>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={[styles.panelTitle, { color: theme.foreground }]}>A little about you</Text>
          <Text style={[tokens.type.body, { color: theme.mutedForeground }]}>Your skills, your schedule, your next opportunity.</Text>
        </View>
        <ProfileSection title="Availability" icon="calendar-today" accentTitle description={availabilitySummary} action={hasSchedule ? 'Edit' : 'Add'} onAction={() => setAvailabilityModalVisible(true)} actionLabel="Edit Availability">
          {availability.days.length > 0 && <View style={styles.dayList}>
            {availability.days.map(day => <View key={day} style={[styles.dayBadge, { backgroundColor: subtle }]}><Text style={[tokens.type.label, { color: accentText, fontWeight: '600' }]}>{day}</Text></View>)}
          </View>}
          <TouchableOpacity onPress={() => hasSchedule ? setScheduleExpanded(value => !value) : setAvailabilityModalVisible(true)}
            accessibilityRole="button" accessibilityLabel={hasSchedule ? 'Available schedule' : 'Add available schedule'}
            accessibilityState={hasSchedule ? { expanded: scheduleExpanded } : undefined} aria-expanded={hasSchedule ? scheduleExpanded : undefined}
            accessibilityHint={hasSchedule ? 'Show or hide your available hours for each day' : 'Choose your available days and hours'} activeOpacity={0.75} style={[styles.scheduleToggle, { backgroundColor: theme.muted }]}>
            <MaterialIcons name={hasSchedule ? 'schedule' : 'add'} size={18} color={accentText} accessible={false} />
            <Text style={[tokens.type.action, { flex: 1, color: theme.foreground }]}>{hasSchedule ? 'View weekly hours' : 'Choose days and hours'}</Text>
            <MaterialIcons name={scheduleExpanded && hasSchedule ? 'expand-less' : 'expand-more'} size={20} color={theme.mutedForeground} accessible={false} />
          </TouchableOpacity>
          {!hasSchedule && <Text style={[tokens.type.label, { color: theme.mutedForeground }]}>Set your available hours to compare them with job schedules.</Text>}
          {scheduleExpanded && hasSchedule && <View style={[styles.expandedSchedule, { borderTopColor: theme.border }]}>
            <Text style={[tokens.type.label, { color: theme.mutedForeground, marginBottom: tokens.space.gap }]}>Weekly schedule - Philippine time</Text>
            {availability.slots.length ? <WeeklyScheduleSummary slots={availability.slots} divided /> : <Text style={[tokens.type.body, { color: theme.foreground }]}>{formatScheduleText()}</Text>}
          </View>}
        </ProfileSection>

        <ProfileSection title="Skills" icon="handyman" description={`${validSkills.length} of 5 skills added`} action="Add" onAction={handleAddSkill} actionLabel="Add Skills">
          {validSkills.length > 0 ? <View style={styles.skillList}>{skills.map((skill, index) => {
            if (typeof skill !== 'string' || !skill.trim()) return null;
            return <View key={`${skill}-${index}`} style={[styles.skillChip, { borderColor: theme.border }]}>
              <Text style={[tokens.type.label, { flexShrink: 1, color: theme.foreground }]}>{skill}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remove ${skill} skill`} onPress={() => handleSaveSkills(skills.filter((_, i) => i !== index))} activeOpacity={0.75} style={styles.removeSkill}>
                <MaterialIcons name="close" size={16} color={theme.mutedForeground} accessible={false} />
              </TouchableOpacity>
            </View>;
          })}</View> : <Text style={[tokens.type.body, { color: theme.mutedForeground }]}>Add skills that describe the work you can do.</Text>}
        </ProfileSection>

        <ProfileSection title="Student information" icon="school" description="Your school and contact details">
          <View>
            {renderInfoRow('school', 'School', school)}
            {renderInfoRow('menu-book', 'Course', course)}
            {renderInfoRow('format-list-numbered', 'Year level', yearLevel)}
            {renderInfoRow('mail-outline', 'Email', studentEmail)}
            {renderInfoRow('location-on', 'Location', location)}
          </View>
        </ProfileSection>

        </>}

        {activePanel === 'documents' && <>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={[styles.panelTitle, { color: theme.foreground }]}>Your credentials</Text>
          <Text style={[tokens.type.body, { color: theme.mutedForeground }]}>Keep your resume and student documents together.</Text>
        </View>
        <ProfileSection key={isVerified ? 'verified-documents' : 'pending-documents'} title="Documents & verification" icon="folder-open"
          description={`${documentCount} of 3 documents uploaded`}
          action={!isVerified ? 'Review' : undefined} onAction={!isVerified ? () => router.push('/students/verification-status') : undefined} actionLabel="View document verification status">
          {renderDocument('student_resume', 'Resume', 'description')}
          {renderDocument('school_id', 'School ID', 'badge', true)}
          {renderDocument('coe', 'COR/COE (Certificate of Enrolment/Registration)', 'insert-drive-file', true)}
          {(uploadedDocs.school_id_raw || uploadedDocs.coe_raw) && <Text style={[tokens.type.label, { marginTop: tokens.space.small, color: theme.mutedForeground }]}>AI document checks support the review. Final account approval is by an admin.</Text>}
          {isRejected && <View style={{ backgroundColor: accentSurface, borderRadius: tokens.radius.control, padding: tokens.space.gap, marginTop: tokens.space.gap }}>
            <Text style={[tokens.type.action, { color: statusPalette.danger, marginBottom: tokens.space.tiny }]}>Verification feedback</Text>
            <ExpandableDetailText text={String(rejectionReason)} lines={3} style={{ ...tokens.type.label, color: statusPalette.danger }} />
          </View>}
        </ProfileSection>

        </>}

        {activePanel === 'account' && <>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={[styles.panelTitle, { color: theme.foreground }]}>Make it yours</Text>
          <Text style={[tokens.type.body, { color: theme.mutedForeground }]}>Manage your account or find a helping hand.</Text>
        </View>
        <ProfileSection title="Account & support" icon="settings" description="Verification, preferences and help">
          {menuItems.map((item, index) => <TouchableOpacity key={item.label} onPress={() => { if (item.danger) setLogoutModalVisible(true); else router.push(item.route as any); }} activeOpacity={0.75}
            accessibilityRole="button" accessibilityLabel={item.label} style={[styles.menuRow, index > 0 ? { borderTopWidth: 1, borderTopColor: theme.border } : undefined]}>
            <MaterialIcons name={item.icon as keyof typeof MaterialIcons.glyphMap} size={22} color={item.danger ? theme.navigationAccent : theme.mutedForeground} accessible={false} />
            <Text style={[tokens.type.body, { flex: 1, fontSize: 16, lineHeight: 24, fontWeight: '500', color: item.danger ? theme.navigationAccent : theme.foreground }]}>{item.label}</Text>
            <MaterialIcons name="chevron-right" size={18} color={theme.mutedForeground} accessible={false} />
          </TouchableOpacity>)}
        </ProfileSection>
        </>}
        <StudentTabBarSpacer />
      </ScrollView>
      <LoadingModal visible={uploadingProfilePicture || uploadingDocument !== null} message={uploadingProfilePicture ? 'Uploading profile picture...' : uploadingDocument === 'student_resume' ? 'Uploading resume...' : 'Uploading verification document...'} />
      <AddSkillModal
        visible={isAddSkillModalVisible}
        existingSkills={skills}
        onClose={() => setAddSkillModalVisible(false)}
        onAddSkill={(newSkills) => {
          const incoming = Array.isArray(newSkills) ? newSkills : [newSkills];
          const combined = Array.from(new Set([...skills, ...incoming]));
          if (combined.length > 5) {
            showAlertModal({
              title: 'Skill Limit Reached',
              message: 'You can only have up to 5 skills. The first 5 skills have been saved.',
              iconName: 'warning',
              iconColor: '#f59e0b',
              iconBgColor: 'bg-amber-50',
              primaryButtonText: 'OK',
              onPrimaryPress: () => setAlertModalVisible(false),
            });
          }
          handleSaveSkills(combined.slice(0, 5));
        }}
      />

      <EditAvailabilityModal
        visible={isAvailabilityModalVisible}
        onClose={() => setAvailabilityModalVisible(false)}
        currentDays={selectedDays}
        currentTimeSlot={selectedTimeSlot}
        currentSlots={scheduleSlots}
        onSave={handleSaveAvailability}
      />

      <NotificationModal
        visible={alertModalVisible}
        title={alertModalConfig.title}
        message={alertModalConfig.message}
        iconName={alertModalConfig.iconName}
        iconColor={alertModalConfig.iconColor}
        iconBgColor={alertModalConfig.iconBgColor}
        primaryButtonText={alertModalConfig.primaryButtonText}
        onPrimaryPress={alertModalConfig.onPrimaryPress}
      />

      <NotificationModal
        visible={isLogoutModalVisible}
        title="Log Out"
        message="Are you sure you want to log out of your account?"
        iconName="logout"
        iconColor="#DC2626"
        iconBgColor="bg-red-50"
        primaryButtonText="Yes, Log Out"
        onPrimaryPress={handleLogout}
        secondaryButtonText="Cancel"
        onSecondaryPress={() => setLogoutModalVisible(false)}
        buttonLayout="row"
      />
      <DocumentViewerModal visible={viewerModalVisible} onClose={() => setViewerModalVisible(false)} title={viewerConfig.title} uri={viewerConfig.uri} filename={viewerConfig.filename} refreshUri={() => viewerConfig.field ? fetchDocumentUri(viewerConfig.field) : Promise.resolve(null)} />
      <SideDrawerMenu visible={isDrawerVisible} onClose={() => setDrawerVisible(false)} user={{ name: String(studentName || 'Student'), role: 'student', avatarUri: profilePicUri || undefined, avatarInitials: studentName ? studentName.trim().substring(0, 2).toUpperCase() : 'ST', isVerified: Boolean(isVerified), rejectionReason: rejectionReason || null }} onLogout={handleLogout} />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 6, marginBottom: 28 },
  panelTitle: { fontSize: 23, lineHeight: 31, fontWeight: '700', letterSpacing: -0.5 },
  panelTabs: { flexDirection: 'row', borderBottomWidth: 1, marginBottom: 28 },
  panelTab: { flex: 1, minHeight: 52, paddingHorizontal: 4, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.small, paddingHorizontal: tokens.space.page, paddingBottom: tokens.space.small, maxWidth: tokens.contentWidth, width: '100%', alignSelf: 'center' },
  headerButton: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: tokens.space.page, paddingTop: tokens.space.gap, paddingBottom: tokens.space.small, maxWidth: tokens.contentWidth, width: '100%', alignSelf: 'center' },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.gap, paddingVertical: tokens.space.gap, borderBottomWidth: 1 },
  dayList: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.small },
  dayBadge: { paddingHorizontal: tokens.space.gap, paddingVertical: tokens.space.small, borderRadius: tokens.radius.badge },
  scheduleToggle: { ...tokens.control, paddingHorizontal: tokens.space.gap, paddingVertical: tokens.space.small, flexDirection: 'row', alignItems: 'center', gap: tokens.space.small, marginTop: tokens.space.gap, marginBottom: tokens.space.small },
  expandedSchedule: { borderTopWidth: 1, paddingTop: tokens.space.card, marginTop: tokens.space.small },
  skillList: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.small },
  skillChip: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', borderRadius: tokens.radius.control, borderWidth: 1, paddingLeft: tokens.space.gap },
  removeSkill: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  menuRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: tokens.space.gap, paddingVertical: tokens.space.gap },
});
