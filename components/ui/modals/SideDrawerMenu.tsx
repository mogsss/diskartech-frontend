import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, Modal, PanResponder, Platform, Pressable,
  ScrollView, StatusBar as RNStatusBar, StyleSheet, Switch, Text,
  TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Avatar from '@/components/ui/Avatar';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useToast } from '@/hooks/useToast';
import { Colors } from '@/constants/colors';
import { clearStorageForLogout } from '@/utils/logoutStorage';
import { normalizeSidebarRoute, sidebarNavigation, SidebarItem } from '@/utils/sidebarNavigation';

export interface SideDrawerMenuProps {
  visible: boolean;
  onClose: () => void;
  user: {
    name: string;
    role?: 'business' | 'household' | 'student' | string;
    avatarUri?: string | null;
    avatarInitials?: string;
    isVerified?: boolean;
    rejectionReason?: string | null;
  };
  onLogout?: () => void | Promise<void>;
}

export default function SideDrawerMenu({ visible, onClose, user, onLogout }: SideDrawerMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors, isDark, toggleDarkMode } = useDarkMode();
  const { showToast } = useToast();
  const [modalVisible, setModalVisible] = useState(visible);
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  const currentProgress = useRef(0);
  const dragStart = useRef(1);
  const swipeHandlers = useRef({ enabled: false, begin: () => {}, move: (_dx: number) => {}, release: (_dx: number, _vx: number) => {} });
  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => swipeHandlers.current.enabled && Math.abs(gesture.dx) > 10 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderGrant: () => swipeHandlers.current.begin(),
    onPanResponderMove: (_, gesture) => swipeHandlers.current.move(gesture.dx),
    onPanResponderRelease: (_, gesture) => swipeHandlers.current.release(gesture.dx, gesture.vx),
    onPanResponderTerminate: () => swipeHandlers.current.release(0, 0),
    onPanResponderTerminationRequest: () => false,
  })).current;
  const drawerWidth = Math.min(width * 0.82, 320);
  const navigation = sidebarNavigation(user.role);
  const secondary = isDark ? '#ACB8C9' : '#596779';
  const verificationColor = user.isVerified ? (isDark ? '#65E99B' : '#167346') : user.rejectionReason ? (isDark ? '#FF9098' : '#B52533') : secondary;
  const verificationLabel = user.isVerified ? 'Verified' : user.rejectionReason ? 'Needs update' : 'Not verified';
  const safeTop = Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0) + 8;

  useEffect(() => {
    const listener = progress.addListener(({ value }) => { currentProgress.current = value; });
    return () => progress.removeListener(listener);
  }, [progress]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    progress.stopAnimation();
    if (visible) {
      closing.current = false;
      setModalVisible(true);
      Animated.timing(progress, { toValue: 1, duration: reduceMotion ? 0 : 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else if (!closing.current) {
      setLogoutVisible(false);
      Animated.timing(progress, { toValue: 0, duration: reduceMotion ? 0 : 180, useNativeDriver: true })
        .start(({ finished }) => { if (finished) setModalVisible(false); });
    }
    return () => progress.stopAnimation();
  }, [visible, progress, reduceMotion]);

  const close = (after?: () => void, velocity?: number) => {
    if (closing.current) return;
    closing.current = true;
    setLogoutVisible(false);
    progress.stopAnimation();
    const animation = velocity !== undefined && !reduceMotion
      ? Animated.spring(progress, { toValue: 0, velocity, stiffness: 420, damping: 42, mass: 1, overshootClamping: true, useNativeDriver: true })
      : Animated.timing(progress, { toValue: 0, duration: reduceMotion ? 0 : 180, easing: Easing.in(Easing.cubic), useNativeDriver: true });
    animation
      .start(({ finished }) => {
        if (!finished) return;
        setModalVisible(false);
        onClose();
        after?.();
      });
  };
  swipeHandlers.current = {
    enabled: !logoutVisible,
    begin: () => {
      progress.stopAnimation(value => { dragStart.current = value; currentProgress.current = value; });
      closing.current = false;
    },
    move: dx => progress.setValue(Math.max(0, Math.min(1, dragStart.current + dx / drawerWidth))),
    release: (dx, vx) => {
      if (dx < 0 && (currentProgress.current < 0.6 || vx < -0.5)) {
        close(undefined, vx * 1000 / drawerWidth);
      } else {
        const animation = reduceMotion
          ? Animated.timing(progress, { toValue: 1, duration: 0, useNativeDriver: true })
          : Animated.spring(progress, { toValue: 1, velocity: vx * 1000 / drawerWidth, stiffness: 420, damping: 42, mass: 1, overshootClamping: true, useNativeDriver: true });
        animation.start();
      }
    },
  };
  const navigate = (route: string) => close(() => {
    if (normalizeSidebarRoute(route) !== normalizeSidebarRoute(pathname)) router.push(route as never);
  });
  const confirmLogout = () => close(() => {
    void (async () => {
      if (onLogout) { await onLogout(); return; }
      try {
        await clearStorageForLogout(AsyncStorage);
        showToast({ type: 'success', title: 'Logged out', message: 'You have been logged out successfully.' });
      } catch { console.warn('Unable to clear cached account data during logout.'); }
      router.replace('/auth/welcome');
    })();
  });

  const renderItem = (item: SidebarItem) => {
    const active = normalizeSidebarRoute(item.route) === normalizeSidebarRoute(pathname);
    const foreground = active ? '#FFFFFF' : colors.text;
    return <TouchableOpacity key={item.key} accessibilityRole="button" accessibilityLabel={item.label}
      accessibilityState={{ selected: active }} aria-selected={active} onPress={() => navigate(item.route)} activeOpacity={0.75}
      style={[styles.item, { backgroundColor: active ? Colors.primary : 'transparent' }]}>
      <MaterialIcons name={item.icon} size={20} color={active ? '#FFFFFF' : secondary} accessible={false} />
      <Text style={[styles.itemLabel, { color: foreground, fontWeight: active ? '600' : '500' }]}>{item.label}</Text>
      {item.key === 'verification' && <Text style={[styles.verification, { color: active ? '#FFFFFF' : verificationColor }]}>{verificationLabel}</Text>}
    </TouchableOpacity>;
  };

  if (!modalVisible) return null;
  return <Modal transparent visible={modalVisible} animationType="none" statusBarTranslucent
    onRequestClose={() => logoutVisible ? setLogoutVisible(false) : close()}>
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable testID="sidebar-backdrop" onPress={() => close()} accessible={false} style={StyleSheet.absoluteFill}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(3, 7, 18, 0.55)', opacity: progress }]} />
      </Pressable>
      <Animated.View testID="sidebar-panel" {...panResponder.panHandlers}
        accessibilityActions={[{ name: 'escape', label: 'Close navigation menu' }]}
        onAccessibilityEscape={() => close()}
        onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'escape') close(); }} style={[styles.drawer, {
        width: drawerWidth, paddingTop: safeTop, backgroundColor: colors.surface,
        opacity: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.8, 1, 1] }),
        transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-drawerWidth, 0] }) }],
      }]}>
        <View style={styles.brandRow}>
          <View style={styles.brand}>
            <Image source={require('../../../assets/images/diskartech-watermark.png')} accessible={false} resizeMode="contain" style={styles.logo} />
            <Text style={[styles.brandName, { color: Colors.primary }]}>DiskarTech</Text>
          </View>
        </View>

        <TouchableOpacity accessibilityRole="button" accessibilityLabel="View your profile" disabled={!navigation.profileRoute}
          onPress={() => navigation.profileRoute && navigate(navigation.profileRoute)} activeOpacity={0.75}
          style={[styles.identity, { borderBottomColor: colors.border }]}>
          <Avatar uri={user.avatarUri} name={user.name || 'Your account'} size={44} borderRadius={14}
            fallbackBackgroundColor={isDark ? '#3A2630' : '#FFF0F1'} fallbackTextColor={isDark ? '#FF8993' : Colors.primary} />
          <View style={styles.identityText}>
            <Text style={[styles.name, { color: colors.text }]}><Text>{user.name || 'Your account'}</Text>{user.isVerified && <Text>{' '}<MaterialIcons name="verified" size={17} color={isDark ? '#65E99B' : '#168343'} accessible={false} /></Text>}</Text>
            <Text style={[styles.accountType, { color: secondary }]}>{navigation.roleLabel}</Text>
          </View>
          {navigation.profileRoute && <MaterialIcons name="chevron-right" size={19} color={secondary} accessible={false} />}
        </TouchableOpacity>

        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.menuContent}>
          {navigation.sections.map(section => <View key={section.label} style={styles.section}>
            <Text style={[styles.sectionLabel, { color: secondary }]}>{section.label}</Text>
            {section.items.map(renderItem)}
          </View>)}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.themeRow}>
            <MaterialIcons name={isDark ? 'dark-mode' : 'light-mode'} size={22} color={secondary} accessible={false} />
            <Text style={[styles.itemLabel, { color: colors.text }]}>Dark mode</Text>
            <Switch accessibilityLabel="Dark mode" value={isDark} onValueChange={() => void toggleDarkMode()}
              trackColor={{ false: isDark ? '#526176' : '#CBD5E1', true: Colors.primary }} thumbColor="#FFFFFF" />
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Log out" onPress={() => setLogoutVisible(true)} activeOpacity={0.75}
            style={[styles.logout, { borderColor: isDark ? '#83404A' : '#F1C5CA' }]}>
            <MaterialIcons name="logout" size={21} color={isDark ? '#FF8993' : Colors.primary} accessible={false} />
            <Text style={[styles.logoutLabel, { color: isDark ? '#FF8993' : Colors.primary }]}>Log out</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
    <NotificationModal visible={logoutVisible} title="Log out?" message="You can sign back in anytime."
      iconName="logout" iconColor={Colors.primary} iconBgColor="bg-red-50" primaryButtonText="Log out"
      onPrimaryPress={confirmLogout} secondaryButtonText="Cancel" onSecondaryPress={() => setLogoutVisible(false)} buttonLayout="row" />
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, flexDirection: 'row' },
  drawer: { height: '100%', shadowColor: '#000000', shadowOffset: { width: 6, height: 0 }, shadowOpacity: 0.16, shadowRadius: 18, elevation: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 42 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 26, height: 26, tintColor: Colors.primary },
  brandName: { fontSize: 18, lineHeight: 26, fontWeight: '700', letterSpacing: -0.4 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  identityText: { flex: 1, minWidth: 0, gap: 4 },
  name: { fontSize: 14, lineHeight: 21, fontWeight: '600' },
  accountType: { fontSize: 12, lineHeight: 18 },
  scroll: { flex: 1 },
  menuContent: { paddingHorizontal: 10, paddingTop: 12, paddingBottom: 10 },
  section: { marginBottom: 12, gap: 2 },
  sectionLabel: { fontSize: 11, lineHeight: 17, fontWeight: '600', paddingHorizontal: 12, marginBottom: 5 },
  item: { minHeight: 44, borderRadius: 11, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  itemLabel: { flex: 1, fontSize: 13, lineHeight: 20, fontWeight: '500' },
  verification: { fontSize: 10, lineHeight: 16, fontWeight: '600', flexShrink: 1, textAlign: 'right', maxWidth: 77 },
  footer: { paddingHorizontal: 14, borderTopWidth: 1, paddingTop: 4, gap: 4 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 8 },
  logout: { borderWidth: 1, borderRadius: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutLabel: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
});
