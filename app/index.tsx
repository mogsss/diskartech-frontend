import { Colors } from '@/constants/colors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

async function getStartupRoute(): Promise<Href> {
  try {
    const [[, token], [, storedUser], [, hasSeenOnboarding]] = await AsyncStorage.multiGet([
      'userToken',
      'userData',
      'has_seen_onboarding',
    ]);

    if (token && storedUser) {
      const user = JSON.parse(storedUser);
      const role = user.role || (user.student_school_name ? 'student' : user.household_name ? 'household' : 'employer');

      if (role === 'student') return '/students/(tabs)/home';
      return {
        pathname: '/employer/(tabs)/dashboard',
        params: { type: role === 'household' ? 'household' : 'business' },
      };
    }

    return hasSeenOnboarding === 'true' ? '/auth/welcome' : '/onboarding';
  } catch {
    return '/onboarding';
  }
}


export default function SplashScreen() {
  const { width, height } = useWindowDimensions();
  const { colors, isDark } = useDarkMode();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [laidOut, setLaidOut] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const ready = laidOut && logoLoaded;
  const compact = height < 620;
  const logoWidth = compact ? 100 : 120;

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const visibleTime = new Promise<void>(resolve => { timer = setTimeout(resolve, 1200); });
    // Start the readable interval only after layout and logo loading. Reduced
    // motion changes the spinner, never whether the branded screen is shown.
    void Promise.all([getStartupRoute(), visibleTime]).then(([route]) => {
      if (!cancelled) router.replace(route);
    });
    return () => { cancelled = true; if (timer !== undefined) clearTimeout(timer); };
  }, [ready]);

  return <View onLayout={() => setLaidOut(true)} style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 16) }]}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <View testID="splash-brand" style={styles.brand}>
      <View style={[styles.logoFrame, { width: logoWidth, height: logoWidth * 0.8, marginBottom: compact ? 20 : 28 }]} accessible={false}>
        <Image source={require('../assets/images/diskartech-watermark.png')} resizeMode="contain" accessible={false} onLoadEnd={() => setLogoLoaded(true)}
          style={{ position: 'absolute', width: logoWidth * 1.5, height: logoWidth * 1.5, left: -logoWidth * 0.225, top: -logoWidth * 0.342, tintColor: Colors.primary }} />
      </View>
      <Text accessibilityRole="header" accessibilityLabel="DiskarTech" style={[styles.title, { color: colors.text, fontSize: compact || width < 360 ? 34 : 40 }]}>Diskar<Text style={{ color: Colors.primary }}>Tech.</Text></Text>
      <Text style={[styles.tagline, { color: colors.textSecondary, marginTop: compact ? 8 : 12 }]}>Connecting students{compact ? ' ' : '\n'}with local work.</Text>
    </View>
    <View style={styles.footer} accessibilityRole="progressbar" accessibilityLabel="Starting DiskarTech" accessibilityState={{ busy: true }}>
      {!reduceMotion && <ActivityIndicator size="small" color={Colors.primary} accessible={false} />}
      <Text style={[styles.loading, { color: colors.textSecondary }]}>Getting things ready</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24 },
  brand: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  logoFrame: { overflow: 'hidden' },
  title: { fontFamily: 'Poppins-Bold', letterSpacing: -1.4, textAlign: 'center' },
  tagline: { fontFamily: 'Poppins-Regular', fontSize: 14, lineHeight: 23, textAlign: 'center' },
  footer: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 12 },
  loading: { fontFamily: 'Poppins-Regular', fontSize: 12, lineHeight: 20 },
});
