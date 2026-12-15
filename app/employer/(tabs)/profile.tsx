import { startApplicationRefresh } from '@/utils/applicationRefresh';
import Avatar from '@/components/ui/Avatar';
import EmployerTabBarSpacer from '@/components/employer/EmployerTabBarSpacer';
import AccountHeaderActions from '@/components/common/AccountHeaderActions';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState, useCallback, useRef } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import api from '@/api/axios';
import { resolveMediaUrl, mediaFilename } from '@/utils/media';
import { getDocumentAnalysisStatus, normalizeAiResult } from '@/utils/documentAnalysis';
import { getUploadRateLimitNotice } from '@/utils/uploadRateLimit';
import { useFocusEffect } from '@react-navigation/native';
import { clearPushToken } from '@/utils/notifications';
import LoadingModal from '@/components/ui/modals/LoadingModal';
import DocumentViewerModal from '@/components/ui/modals/DocumentViewerModal';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import SideDrawerMenu from '@/components/ui/modals/SideDrawerMenu';
import DrawerMenuButton from '@/components/ui/DrawerMenuButton';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useToast } from '@/hooks/useToast';
import { employerDashboardTheme, employerDashboardTokens as tokens } from '@/constants/employerDashboardTokens';
import { clearStorageForLogout } from '@/utils/logoutStorage';
import { parseAccountRecord, resolveHirerAccountType, type HirerAccountType } from '@/utils/hirerAccount';

const getFilename = (path?: string | null) => {
  if (!path || typeof path !== 'string') return null;
  return path.split(/[?#]/)[0].split('/').pop() || null;
};

const getEmployerPlan = (isSubscribed: unknown, expiresAt: unknown): 'Basic' | 'Premium' => {
  if (isSubscribed !== true && isSubscribed !== 1 && isSubscribed !== '1') return 'Basic';
  if (expiresAt === null || expiresAt === undefined || expiresAt === '') return 'Premium';
  if (typeof expiresAt !== 'string') return 'Basic';

  // Unzoned database timestamps use the backend's UTC timezone.
  const timestamp = expiresAt.trim().replace(' ', 'T');
  const expires = Date.parse(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(timestamp) ? `${timestamp}Z` : timestamp);
  return Number.isFinite(expires) && expires > Date.now() ? 'Premium' : 'Basic';
};

export default function EmployerProfileScreen() {
  const { colors, isDark } = useDarkMode();
  const { showToast } = useToast();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const [accountType, setAccountType] = useState<HirerAccountType | null>(null);
  const isHousehold = accountType === 'household';
  const theme = employerDashboardTheme(colors, isDark);
  const accentSurface = theme.accentSurface;
  const accentText = theme.actionText;
  const verifiedColor = theme.success;
  const pendingColor = isDark ? '#FCD34D' : '#92400E';
  const pendingSurface = isDark ? '#3B321D' : '#FFFBEB';
  const verificationRoute = `/employer/verification-status?type=${isHousehold ? 'household' : 'business'}` as const;
  const [refreshing, setRefreshing] = useState(false);


  const [isVerified, setIsVerified] = useState(false);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(5.0);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [subscriptionPlan, setSubscriptionPlan] = useState<'Basic' | 'Premium' | null>(null);

  const [uploadedDocs, setUploadedDocs] = useState<{
    valid_id_path?: string | null;
    valid_id_raw?: string | null;
    employer_certificate_path?: string | null;
    employer_certificate_raw?: string | null;
    ai_is_valid?: boolean | null;
    cert_ai_is_valid?: boolean | null;
  }>({});
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingProfilePicture, setUploadingProfilePicture] = useState(false);
  const avatarUploadBusy = useRef(false);

  const [viewerModalVisible, setViewerModalVisible] = useState(false);
  const [viewerConfig, setViewerConfig] = useState<{
    title: string;
    uri: string | null;
    filename?: string | null;
    field?: 'valid_id_path' | 'certificate_path';
  }>({ title: '', uri: null, filename: null });

  const [alertModalVisible, setAlertModalVisible] = useState(false);
  const [alertModalConfig, setAlertModalConfig] = useState<{
    title: string;
    message: string | React.ReactNode;
    iconName?: keyof typeof MaterialIcons.glyphMap;
    iconColor?: string;
    iconBgColor?: string;
    primaryButtonText?: string;
    onPrimaryPress?: () => void;
    secondaryButtonText?: string;
    onSecondaryPress?: () => void;
  }>({
    title: '',
    message: '',
  });

  const showAlertModal = (config: {
    title: string;
    message: string | React.ReactNode;
    iconName?: keyof typeof MaterialIcons.glyphMap;
    iconColor?: string;
    iconBgColor?: string;
    primaryButtonText?: string;
    onPrimaryPress?: () => void;
    secondaryButtonText?: string;
    onSecondaryPress?: () => void;
  }) => {
    setAlertModalConfig(config);
    setAlertModalVisible(true);
  };

  const [isLogoutModalVisible, setLogoutModalVisible] = useState(false);
  const [isDrawerVisible, setDrawerVisible] = useState(false);

  const [profileData, setProfileData] = useState({
    name: isHousehold ? 'Household' : 'Business',
    email: 'Loading...',
    avatarInitials: isHousehold ? 'HH' : 'BU',
    businessType: '',
    hirerName: '',
    locationValue: '',
    contactNumber: '',
  });

  const fetchEmployerProfile = useCallback(async () => {
    try {
      // 1. Kunin muna ang cached data sa AsyncStorage para agad mag-load ang tamang pangalan
      const storedUser = await AsyncStorage.getItem('userData');
      const storedProfile = await AsyncStorage.getItem('userProfile');

      const user = parseAccountRecord(storedUser);
      const cachedProfile = parseAccountRecord(storedProfile);
      const cachedType = resolveHirerAccountType(user, cachedProfile, type);
      if (cachedType) setAccountType(cachedType);
      if (user.email) {
        setProfileData(prev => ({ ...prev, email: user.email }));
      }

      if (storedProfile) {
        const profile = cachedProfile;
        setSubscriptionPlan(getEmployerPlan(profile.isSubscribed, profile.subscription_expires_at));
        if (profile.rating !== undefined) setRating(Number(profile.rating));
        if (profile.review_count !== undefined) setReviewCount(Number(profile.review_count));
        const verifiedStatus = profile.isVerified === 1 || profile.isVerified === true || profile.isVerified === '1';
        const reason = profile.rejection_reason || null;
        setIsVerified(verifiedStatus);
        setRejectionReason(reason);

        const cachedHousehold = cachedType === 'household';
        const actualName = cachedHousehold
          ? (profile.household_name || profile.name || 'Household')
          : (profile.employer_name || profile.business_name || profile.name || "Business Name");

        const nameParts = actualName.trim().split(' ');
        let initials = '';
        if (nameParts.length >= 2) {
          initials = (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase();
        } else if (nameParts.length === 1 && nameParts[0].length >= 2) {
          initials = nameParts[0].substring(0, 2).toUpperCase();
        } else {
          initials = cachedHousehold ? 'HH' : 'BU';
        }

        setAvatarUri(resolveMediaUrl(profile.avatar_url ?? profile.avatar ?? profile.profile_picture));

        setUploadedDocs({
          valid_id_path: getFilename(profile.valid_id_path),
          valid_id_raw: profile.valid_id_path,
          employer_certificate_path: getFilename(profile.employer_certificate_path),
          employer_certificate_raw: profile.employer_certificate_path,
          ai_is_valid: normalizeAiResult(profile.ai_is_valid),
          cert_ai_is_valid: normalizeAiResult(profile.cert_ai_is_valid),
        });

        setProfileData((prev) => ({
          ...prev,
          name: actualName,
          avatarInitials: initials,
          locationValue: profile.location || profile.detailed_address || prev.locationValue,
          contactNumber: profile.contact_number || profile.cp_number || prev.contactNumber,
          businessType: profile.business_type || '',
          hirerName: profile.hirer_name || '',
        }));
      }

      // 2. Pagkatapos ay i-sync sa API (/user/profile) para makuha ang pinakabagong update
      try {
        const response = await api.get('/user/profile');
        const profile = response.data.profile;
        const apiRating = response.data.rating !== undefined ? Number(response.data.rating) : 5.0;
        const apiReviewCount = response.data.review_count !== undefined ? Number(response.data.review_count) : 0;
        setRating(apiRating);
        setReviewCount(apiReviewCount);

        if (profile) {
          const freshType = resolveHirerAccountType(response.data.user, profile) ?? cachedType;
          if (freshType) setAccountType(freshType);
          const freshHousehold = freshType === 'household';
          setSubscriptionPlan(getEmployerPlan(profile.isSubscribed, profile.subscription_expires_at));
          profile.rating = apiRating;
          profile.review_count = apiReviewCount;
          const verifiedStatus = profile.isVerified === 1 || profile.isVerified === true || profile.isVerified === '1';
          const reason = profile.rejection_reason || null;
          setIsVerified(verifiedStatus);
          setRejectionReason(reason);

          const actualName = freshHousehold
            ? (profile.household_name || profile.name || 'Household')
            : (profile.employer_name || profile.business_name || profile.name || "Business Name");

          const nameParts = actualName.trim().split(' ');
          let initials = '';
          if (nameParts.length >= 2) {
            initials = (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase();
          } else if (nameParts.length === 1 && nameParts[0].length >= 2) {
            initials = nameParts[0].substring(0, 2).toUpperCase();
          } else {
            initials = freshHousehold ? 'HH' : 'BU';
          }

          setAvatarUri(resolveMediaUrl(profile.avatar_url ?? profile.avatar ?? profile.profile_picture));

          setUploadedDocs({
            valid_id_path: getFilename(profile.valid_id_path),
            valid_id_raw: profile.valid_id_path,
            employer_certificate_path: getFilename(profile.employer_certificate_path),
            employer_certificate_raw: profile.employer_certificate_path,
            ai_is_valid: normalizeAiResult(profile.ai_is_valid),
            cert_ai_is_valid: normalizeAiResult(profile.cert_ai_is_valid),
          });

          setProfileData((prev) => ({
            ...prev,
            name: actualName,
            avatarInitials: initials,
            locationValue: profile.location || profile.detailed_address || '',
            contactNumber: profile.contact_number || profile.cp_number || '',
            businessType: profile.business_type || '',
            hirerName: profile.hirer_name || '',
          }));

          // I-update din ang AsyncStorage cache
          await AsyncStorage.setItem('userProfile', JSON.stringify(profile));
          if (freshType && storedUser) {
            const role = freshType === 'household' ? 'household' : 'employer';
            if (user.role !== role) await AsyncStorage.setItem('userData', JSON.stringify({ ...user, role }));
          }
        }
      } catch (apiErr) {
        console.log('API profile sync failed, using cached storage:', apiErr);
      }

    } catch (error) {
      console.error('Error loading profile:', error);
    }
  }, [type]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      fetchEmployerProfile();

      const stopRefresh = startApplicationRefresh(() => {
        if (isMounted) return fetchEmployerProfile();
      }, { topics: ['profile'] });

      return () => {
        isMounted = false;
        stopRefresh();
      };
    }, [fetchEmployerProfile])
  );

  const handlePickImage = async () => {
    if (avatarUploadBusy.current || uploadingDoc) return;
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      showAlertModal({
        title: 'Permission Denied',
        message: 'You need to grant permission to access your photos.',
        iconName: 'photo-library',
        iconColor: '#DC2626',
        iconBgColor: 'bg-red-50',
      });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0].uri) {
      const uri = result.assets[0].uri;
      setAvatarUri(uri);
      await uploadProfile(uri);
    }
  };

  const uploadProfile = async (uri: string) => {
    if (avatarUploadBusy.current) return;
    avatarUploadBusy.current = true;
    setUploadingProfilePicture(true);
    try {
      const formData = new FormData();

      const filename = uri.split('/').pop() || 'profile.jpg';
      const match = /\.(\w+)$/.exec(filename);
      const type = match ? `image/${match[1]}` : `image/jpeg`;

      formData.append('profile_picture', {
        uri: uri,
        name: filename,
        type: type,
      } as any);

      const response = await api.post('/employer/add-profile', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 120000,
      });
      setUploadingProfilePicture(false);

      if (response.data.status === 'success') {
        showAlertModal({
          title: 'Upload Successful',
          message: 'Profile picture updated successfully!',
          iconName: 'check-circle',
          iconColor: '#059669',
          iconBgColor: 'bg-emerald-50',
          primaryButtonText: 'Great',
        });

        const rawPath = response.data.profile_picture || response.data.file_path;
        if (rawPath) {
          const fullUrl = resolveMediaUrl(response.data?.url || rawPath);
          setAvatarUri(fullUrl);
        }

        const storedProfile = await AsyncStorage.getItem('userProfile');
        if (storedProfile) {
          const profileObj = JSON.parse(storedProfile);
          profileObj.avatar = rawPath;
          profileObj.avatar_url = resolveMediaUrl(response.data?.url || rawPath);
          profileObj.profile_picture = rawPath;
          await AsyncStorage.setItem('userProfile', JSON.stringify(profileObj));
        }

        fetchEmployerProfile();
      }
    } catch (error: any) {
      setUploadingProfilePicture(false);
      showAlertModal({
        title: 'Upload Failed',
        message: error.response?.data?.message || 'Something went wrong.',
        iconName: 'error-outline',
        iconColor: '#DC2626',
        iconBgColor: 'bg-red-50',
        primaryButtonText: 'OK',
        ...(getUploadRateLimitNotice(error) ?? {}),
      });
    } finally {
      avatarUploadBusy.current = false;
      setUploadingProfilePicture(false);
    }
  };

  const handleUploadDocument = async (documentField: 'valid_id_path' | 'certificate_path', title: string) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) return;

      const file = result.assets[0];

      console.log('Document picked:', {
        originalName: file.name,
        size: file.size,
        originalMime: file.mimeType,
        uri: file.uri,
      });

      if (file.size === 0) {
        showAlertModal({
          title: 'Empty / Corrupted File',
          message: `Ang napiling file ("${file.name}") ay 0 bytes (walang laman o corrupted download). Pakipili ang totoong may lamang larawan (JPG, PNG) o PDF document.`,
          iconName: 'warning',
          iconColor: '#EAB308',
          iconBgColor: 'bg-yellow-50',
        });
        return;
      }

      setUploadingDoc(true);

      // Sanitize extension and MIME type for reliable backend validation
      let fileName = file.name || `document_${Date.now()}`;
      const extMatch = fileName.match(/\.([0-9a-z]+)$/i);
      let ext = extMatch ? extMatch[1].toLowerCase() : '';

      let mimeType = file.mimeType;
      if (!ext) {
        if (mimeType?.includes('pdf')) ext = 'pdf';
        else if (mimeType?.includes('png')) ext = 'png';
        else if (mimeType?.includes('webp')) ext = 'webp';
        else ext = 'jpg';
        fileName = `${fileName}.${ext}`;
      }

      if (!mimeType || mimeType === 'application/octet-stream' || mimeType === '*/*') {
        if (ext === 'pdf') mimeType = 'application/pdf';
        else if (ext === 'png') mimeType = 'image/png';
        else if (ext === 'webp') mimeType = 'image/webp';
        else mimeType = 'image/jpeg';
      }
      const formData = new FormData();
      formData.append('type', isHousehold ? 'household' : 'employer');

      formData.append(documentField, {
        uri: file.uri,
        name: fileName,
        type: mimeType,
      } as any);

      const response = await api.post('/upload-verification-doc', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data && response.data.status === 'success') {
        showAlertModal({
          title: 'Upload Successful',
          message: `${title} uploaded successfully!`,
          iconName: 'cloud-done',
          iconColor: '#059669',
          iconBgColor: 'bg-emerald-50',
          primaryButtonText: 'Great',
        });
        const updatedProfile = response.data.profile;
        if (updatedProfile) {
          setUploadedDocs({
            valid_id_path: getFilename(updatedProfile.valid_id_path),
            valid_id_raw: updatedProfile.valid_id_path,
            employer_certificate_path: getFilename(updatedProfile.employer_certificate_path),
            employer_certificate_raw: updatedProfile.employer_certificate_path,
            ai_is_valid: normalizeAiResult(updatedProfile.ai_is_valid),
            cert_ai_is_valid: normalizeAiResult(updatedProfile.cert_ai_is_valid),
          });
          await AsyncStorage.setItem('userProfile', JSON.stringify(updatedProfile));
        }
        fetchEmployerProfile();
      }
    } catch (error: any) {
      const validationErrors = error.response?.data?.errors;
      let detailedMsg = '';
      if (validationErrors && typeof validationErrors === 'object') {
        detailedMsg = Object.values(validationErrors).flat().join('\n');
      }
      showAlertModal({
        title: 'Upload Failed',
        message: detailedMsg || error.response?.data?.message || 'Unable to upload document at this time. Allowed formats: JPG, PNG, WEBP, PDF.',
        iconName: 'error-outline',
        iconColor: '#DC2626',
        iconBgColor: 'bg-red-50',
        primaryButtonText: 'OK',
        ...(getUploadRateLimitNotice(error) ?? {}),
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const fetchDocumentUri = async (field: 'valid_id_path' | 'certificate_path') => {
    const response = await api.get('/user/profile');
    return resolveMediaUrl(response.data?.profile?.[field === 'certificate_path' ? 'employer_certificate_path' : field]);
  };

  const handleViewDocument = async (field: 'valid_id_path' | 'certificate_path', title: string, rawPath?: string | null) => {
    if (!rawPath) {
      showAlertModal({
        title: 'Notice',
        message: 'No document has been uploaded yet.',
        iconName: 'info',
        iconColor: '#DC2626',
        iconBgColor: 'bg-red-50',
      });
      return;
    }
    try {
      const uri = await fetchDocumentUri(field);
      if (!uri) throw new Error('Document unavailable');
      setViewerConfig({ title, uri, filename: mediaFilename(uri), field });
      setViewerModalVisible(true);
    } catch {
      showAlertModal({ title: 'Document Unavailable', message: 'Unable to load this document. Please try again.', iconName: 'warning' });
    }
  };

  const menuItems = [
    { icon: isHousehold ? 'home-work' : 'business', label: isHousehold ? 'Household Details' : 'Business Details', route: '/edit-profile' },
    { icon: 'verified', label: 'Verification Status', route: `/employer/verification-status?type=${isHousehold ? 'household' : 'business'}` },
    { icon: 'settings', label: 'Settings', route: '/settings' },
    { icon: 'help-outline', label: 'Help Center', route: '/help-center' },
    { icon: 'info-outline', label: 'About DiskarTech', route: '/about-diskartech' },
    { icon: 'logout', label: 'Logout', route: '/auth/welcome', danger: true },
  ];

  const handleLogout = async () => {
    setLogoutModalVisible(false);
    try {
      const storedUser = await AsyncStorage.getItem('userData');
      if (storedUser) {
        const user = JSON.parse(storedUser);
        if (user?.id) await clearPushToken(user.id);
      }
      await clearStorageForLogout(AsyncStorage);
      showToast({ type: 'success', title: 'Logged out', message: 'You have been logged out successfully.' });
    } catch (error) {
      console.error('Error clearing storage on logout:', error);
    }
    router.replace('/auth/welcome' as any);
  };

  const handleMenuPress = (route: string) => {
    if (route === '/auth/welcome') {
      setLogoutModalVisible(true);
    } else if (route !== '#') {
      router.push(route as any);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try { await fetchEmployerProfile(); } finally { setRefreshing(false); }
  };

  const hasDocuments = !!uploadedDocs.valid_id_raw && (isHousehold || !!uploadedDocs.employer_certificate_raw);
  const isRejected = !isVerified && !!rejectionReason;
  const verificationColor = isRejected ? accentText : pendingColor;
  const verificationFill = isRejected ? accentSurface : pendingSurface;
  const displayRating = Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0;
  const displayReviewCount = Number.isFinite(reviewCount) ? Math.max(0, Math.floor(reviewCount)) : 0;

  const renderDocument = (
    title: string, icon: keyof typeof MaterialIcons.glyphMap,
    rawPath: string | null | undefined, filename: string | null | undefined,
    field: 'valid_id_path' | 'certificate_path',
  ) => {
    const status = getDocumentAnalysisStatus(field, !!rawPath, field === 'valid_id_path' ? uploadedDocs.ai_is_valid : uploadedDocs.cert_ai_is_valid);
    const statusColor = status.verdict === 'valid' ? verifiedColor : status.verdict === 'invalid' ? accentText : rawPath ? pendingColor : colors.textSecondary;
    const statusIcon: keyof typeof MaterialIcons.glyphMap = status.verdict === 'valid' ? 'check-circle-outline' : status.verdict === 'invalid' ? 'error-outline' : rawPath ? 'hourglass-empty' : 'file-upload';
    return (
      <View key={field} className={field === 'valid_id_path' ? 'py-3' : 'py-3 border-t mt-1'} style={{ borderColor: colors.border }}>
        <View className="flex-row items-start gap-3">
          <View className="w-10 h-10 items-center justify-center"><MaterialIcons name={icon} size={22} color={theme.primary} accessible={false} /></View>
          <View className="flex-1">
            <Text className="text-sm font-semibold leading-5" style={{ color: colors.text }}>{title}</Text>
            <Text className="text-xs leading-5 mt-1" style={{ color: colors.textSecondary }} numberOfLines={1}>{filename || 'No file uploaded'}</Text>
          </View>
        </View>
        <View className="flex-row flex-wrap items-center justify-between gap-2 mt-3">
          <View className="flex-row items-center gap-1.5 shrink">
            <MaterialIcons name={statusIcon} size={16} color={statusColor} />
            <Text className="text-xs font-medium leading-5 shrink" style={{ color: statusColor }}>{rawPath ? status.label : 'Required document'}</Text>
          </View>
          <View className="flex-row items-center gap-2">
            {rawPath && <TouchableOpacity onPress={() => handleViewDocument(field, title, rawPath)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`View ${title}`} className="w-12 h-12 items-center justify-center"><MaterialIcons name="visibility" size={19} color={accentText} /></TouchableOpacity>}
            {(!isVerified || !rawPath) && <TouchableOpacity onPress={() => handleUploadDocument(field, title)} disabled={uploadingDoc} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`${rawPath ? 'Replace' : 'Upload'} ${title}`} accessibilityState={{ disabled: uploadingDoc }} className="min-h-12 flex-row items-center gap-1.5 px-3" style={{ opacity: uploadingDoc ? 0.5 : 1 }}>
              <MaterialIcons name={rawPath ? 'refresh' : 'file-upload'} size={16} color={accentText} /><Text className="text-xs font-semibold" style={{ color: accentText }}>{rawPath ? 'Change' : 'Upload'}</Text>
            </TouchableOpacity>}
          </View>
        </View>
      </View>
    );
  };

  if (!accountType) return (
    <View className="flex-1 items-center justify-center" style={{ backgroundColor: colors.background }}>
      <SafeStatusBar />
      <ActivityIndicator color={colors.primary} />
      <Text className="text-sm mt-3" style={{ color: colors.textSecondary }}>Loading your profile…</Text>
    </View>
  );

  return (
    <View style={{ backgroundColor: theme.background, flex: 1 }}>
      <SafeStatusBar backgroundColor={theme.background} darkBackgroundColor={theme.background} />
      <View style={profileStyles.header}>
        <DrawerMenuButton onPress={() => setDrawerVisible(true)} />
        <Text style={{ flex: 1, fontSize: 19, lineHeight: 27, fontWeight: '700', letterSpacing: -0.3, color: theme.foreground }}>{isHousehold ? 'Household profile' : 'Business profile'}</Text>
        <AccountHeaderActions />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={profileStyles.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} tintColor={theme.primary} />}>
        <View style={profileStyles.identity}>
          <View style={[profileStyles.businessCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
              <Image source={require('../../../assets/images/diskartech-watermark.png')} resizeMode="contain" accessible={false}
                style={{ position: 'absolute', width: 240, height: 240, right: -28, top: '50%', marginTop: -120, opacity: isDark ? 0.1 : 0.07, tintColor: theme.primary }} />
            </View>
            <Text style={[tokens.type.label, { color: theme.secondary, marginBottom: 16 }]}>{isHousehold ? 'Household' : 'Business'}</Text>

            <View style={profileStyles.cardIdentity}>
              <TouchableOpacity onPress={handlePickImage} disabled={uploadingProfilePicture || uploadingDoc} activeOpacity={0.75}
                accessibilityRole="button" accessibilityLabel="Change profile photo" accessibilityState={{ disabled: uploadingProfilePicture || uploadingDoc, busy: uploadingProfilePicture }}
                style={{ padding: 2, opacity: uploadingProfilePicture || uploadingDoc ? 0.5 : 1 }}>
                <Avatar uri={avatarUri} name={profileData.name} size={60} borderRadius={18} fallbackBackgroundColor={theme.muted} fallbackTextColor={theme.foreground} initialsStyle={{ fontSize: 21, fontWeight: '600' }} />
                <View pointerEvents="none" style={{ position: 'absolute', bottom: -2, right: -2, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: theme.surface, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' }}>
                  <MaterialIcons name="photo-camera" size={14} color={theme.onPrimary} accessible={false} />
                </View>
              </TouchableOpacity>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4, color: theme.foreground }}>{profileData.name}</Text>
                  {isVerified && <TouchableOpacity onPress={() => router.push(verificationRoute)} activeOpacity={0.75}
                    accessibilityRole="button" accessibilityLabel="View verified account status" hitSlop={{ left: 8, right: 8 }}
                    style={{ width: 32, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialIcons name="verified" size={22} color={verifiedColor} accessible={false} />
                  </TouchableOpacity>}
                </View>
                {!isHousehold && !!profileData.hirerName && <Text style={[tokens.type.label, { color: theme.secondary }]}>{profileData.hirerName}</Text>}
              </View>
            </View>

            <View style={[profileStyles.cardContact, { borderTopColor: theme.border }]}>
              <View style={profileStyles.contactLine}>
                <MaterialIcons name="mail-outline" size={16} color={theme.primary} accessible={false} />
                <Text style={[tokens.type.label, { flex: 1, color: theme.foreground }]}>{profileData.email}</Text>
              </View>
              {!!profileData.contactNumber && <View style={profileStyles.contactLine}>
                <MaterialIcons name="phone" size={16} color={theme.primary} accessible={false} />
                <Text style={[tokens.type.label, { flex: 1, color: theme.foreground }]}>{profileData.contactNumber}</Text>
              </View>}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12 }}>
              <MaterialIcons name={displayReviewCount ? 'star' : 'star-outline'} size={16} color={pendingColor} accessible={false} />
              <Text style={[tokens.type.label, { color: theme.secondary }]}>{displayReviewCount ? `${displayRating.toFixed(1)} (${displayReviewCount} ${displayReviewCount === 1 ? 'review' : 'reviews'})` : 'No reviews yet'}</Text>
            </View>
          </View>

          <TouchableOpacity onPress={() => router.push('/edit-profile')} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Edit profile"
            style={[profileStyles.editButton, { backgroundColor: theme.primary }]}>
            <MaterialIcons name="edit" size={18} color={theme.onPrimary} accessible={false} />
            <Text style={[tokens.type.action, { color: theme.onPrimary }]}>Edit profile</Text>
          </TouchableOpacity>
        </View>

        {!isVerified && <TouchableOpacity onPress={() => router.push(verificationRoute)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="View account verification status"
          style={[profileStyles.verification, { backgroundColor: verificationFill }]}>
          <MaterialIcons name={isRejected ? 'error-outline' : 'shield'} size={23} color={verificationColor} accessible={false} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[tokens.type.action, { color: verificationColor }]}>{isRejected ? 'Update verification' : hasDocuments ? 'Waiting for approval' : 'Verification required'}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary }]}>{isRejected ? rejectionReason : 'View your documents and account verification status.'}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={verificationColor} accessible={false} />
        </TouchableOpacity>}

        <View style={[profileStyles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={profileStyles.sectionHeader}>
            <MaterialIcons name={isHousehold ? 'home-work' : 'business'} size={22} color={theme.primary} accessible={false} />
            <Text accessibilityRole="header" style={[tokens.type.section, { flex: 1, color: theme.foreground }]}>{isHousehold ? 'Household information' : 'Business information'}</Text>
          </View>
          {!isHousehold && <>
            <InfoRow icon="person-outline" label="Hirer name" value={profileData.hirerName} />
            <InfoRow icon="storefront" label="Business type" value={profileData.businessType} />
          </>}
          <InfoRow icon="location-on" label={isHousehold ? 'Home address' : 'Business location'} value={profileData.locationValue} />
          <InfoRow icon="phone" label="Contact number" value={profileData.contactNumber} />
          <InfoRow icon="mail-outline" label="Email address" value={profileData.email} />
        </View>

        <View style={[profileStyles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={profileStyles.sectionHeader}>
            <MaterialIcons name="folder-open" size={22} color={theme.primary} accessible={false} />
            <Text accessibilityRole="header" style={[tokens.type.section, { flex: 1, color: theme.foreground }]}>Documents & verification</Text>
            <TouchableOpacity onPress={() => router.push(verificationRoute)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="View document verification status" style={profileStyles.iconButton}>
              <MaterialIcons name="chevron-right" size={22} color={theme.primary} accessible={false} />
            </TouchableOpacity>
          </View>
          {renderDocument('Valid ID', 'badge', uploadedDocs.valid_id_raw, uploadedDocs.valid_id_path, 'valid_id_path')}
          {!isHousehold && renderDocument('Business Permit / Certificate', 'insert-drive-file', uploadedDocs.employer_certificate_raw, uploadedDocs.employer_certificate_path, 'certificate_path')}
          {hasDocuments && <Text style={[tokens.type.label, { marginTop: 8, color: theme.secondary }]}>AI checks help with review. Final account approval is by an admin.</Text>}
        </View>

        {!isHousehold && <TouchableOpacity onPress={() => router.push('/employer/subscription')} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Manage subscription plans"
          style={[profileStyles.card, profileStyles.planRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MaterialIcons name={subscriptionPlan === 'Premium' ? 'workspace-premium' : 'layers'} size={24} color={theme.primary} accessible={false} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text accessibilityRole="header" style={[tokens.type.section, { color: theme.foreground }]}>{subscriptionPlan ? `${subscriptionPlan} plan` : 'Subscription plans'}</Text>
            <Text style={[tokens.type.label, { color: theme.secondary }]}>View your plan and available options.</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={theme.primary} accessible={false} />
        </TouchableOpacity>}

        <View style={[profileStyles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={profileStyles.sectionHeader}>
            <MaterialIcons name="settings" size={22} color={theme.primary} accessible={false} />
            <Text accessibilityRole="header" style={[tokens.type.section, { color: theme.foreground }]}>Account & support</Text>
          </View>
          {menuItems.map((item, index) => <TouchableOpacity key={item.label} onPress={() => handleMenuPress(item.route)} activeOpacity={0.75}
            accessibilityRole="button" accessibilityLabel={item.label} style={[profileStyles.menuRow, index > 0 ? { borderTopWidth: 1, borderTopColor: theme.border } : undefined]}>
            <MaterialIcons name={item.icon as keyof typeof MaterialIcons.glyphMap} size={22} color={theme.primary} accessible={false} />
            <Text style={[tokens.type.body, { flex: 1, fontWeight: '500', color: item.danger ? theme.actionText : theme.foreground }]}>{item.label}</Text>
            <MaterialIcons name="chevron-right" size={20} color={theme.primary} accessible={false} />
          </TouchableOpacity>)}
        </View>
        <EmployerTabBarSpacer />
      </ScrollView>

      <LoadingModal visible={uploadingDoc || uploadingProfilePicture} message={uploadingProfilePicture ? 'Uploading profile picture...' : 'Uploading verification document...'} />

      <DocumentViewerModal
        visible={viewerModalVisible}
        onClose={() => setViewerModalVisible(false)}
        title={viewerConfig.title}
        uri={viewerConfig.uri}
        filename={viewerConfig.filename}
        refreshUri={() => viewerConfig.field ? fetchDocumentUri(viewerConfig.field) : Promise.resolve(null)}
      />

      {/* Notification / Alert Modal */}
      <NotificationModal
        visible={alertModalVisible}
        title={alertModalConfig.title}
        message={alertModalConfig.message}
        iconName={alertModalConfig.iconName}
        iconColor={alertModalConfig.iconColor}
        iconBgColor={alertModalConfig.iconBgColor}
        primaryButtonText={alertModalConfig.primaryButtonText || 'OK'}
        onPrimaryPress={() => {
          setAlertModalVisible(false);
          if (alertModalConfig.onPrimaryPress) {
            alertModalConfig.onPrimaryPress();
          }
        }}
        secondaryButtonText={alertModalConfig.secondaryButtonText}
        onSecondaryPress={
          alertModalConfig.onSecondaryPress
            ? () => {
              setAlertModalVisible(false);
              alertModalConfig.onSecondaryPress!();
            }
            : undefined
        }
      />

      {/* Logout Confirmation Modal */}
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
      />

      {/* Slide-out Burger Menu / Side Drawer */}
      <SideDrawerMenu
        visible={isDrawerVisible}
        onClose={() => setDrawerVisible(false)}
        user={{
          name: profileData.name,
          role: isHousehold ? 'household' : 'business',
          avatarUri: avatarUri,
          avatarInitials: profileData.avatarInitials,
          isVerified: isVerified,
          rejectionReason: rejectionReason,
        }}
        onLogout={handleLogout}
      />
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; value: string }) {
  const { colors, isDark } = useDarkMode();
  const theme = employerDashboardTheme(colors, isDark);
  return <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 }}>
    <MaterialIcons name={icon} size={20} color={theme.primary} accessible={false} style={{ marginTop: 3 }} />
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[tokens.type.label, { color: theme.secondary }]}>{label}</Text>
      <Text style={[tokens.type.body, { color: theme.foreground }]}>{value || 'Not provided'}</Text>
    </View>
  </View>;
}

const profileStyles = StyleSheet.create({
  header: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  content: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16 },
  identity: { gap: 12, marginBottom: 24 },
  businessCard: { borderWidth: 1.5, borderRadius: 22, borderCurve: 'continuous', padding: 16, overflow: 'hidden' },
  cardIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardContact: { borderTopWidth: 1, paddingTop: 12, marginTop: 16, gap: 8 },
  contactLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  editButton: { minHeight: 50, padding: 12, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  verification: { padding: 16, marginBottom: 16, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, marginBottom: 16 },
  sectionHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  planRow: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuRow: { minHeight: 56, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
