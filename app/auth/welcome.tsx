import DiskarTechWordmark from '@/components/ui/DiskarTechWordmark';
import { Colors } from '@/constants/colors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import {
  Image,
  StyleSheet,
  useWindowDimensions,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { redirectUserByRole } from '@/utils/authNavigation';

export default function WelcomeScreen() {
  const { isDark, colors, toggleDarkMode } = useDarkMode();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = await AsyncStorage.getItem('userToken');
        const storedUser = await AsyncStorage.getItem('userData');
        if (token && storedUser) {
          const user = JSON.parse(storedUser);
          const role =
            user.role ||
            (user.student_school_name
              ? 'student'
              : user.household_name
                ? 'household'
                : 'employer');
          redirectUserByRole(role);
        }
      } catch {
        /* ignore */
      }
    };
    checkAuth();
  }, []);


  return <View style={[styles.screen, { backgroundColor: colors.background }]}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <ScrollView showsVerticalScrollIndicator={false} bounces={false}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
      <View style={styles.header}>
        <DiskarTechWordmark />
        <TouchableOpacity onPress={() => void toggleDarkMode()} activeOpacity={0.75} accessibilityRole="button"
          accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'} style={styles.themeButton}>
          <MaterialIcons name={isDark ? 'light-mode' : 'dark-mode'} size={23} color={colors.text} accessible={false} />
        </TouchableOpacity>
      </View>
      <View style={[styles.hero, { minHeight: height < 650 ? 230 : 276 }]}>
        <Image source={require('../../assets/images/diskartech-watermark.png')} resizeMode="contain" accessible={false} style={styles.watermark} />
        <View style={styles.heroContent}>
          <Text accessibilityRole="header" style={[styles.heroTitle, { fontSize: width < 360 ? 28 : 32 }]}>Local jobs.{'\n'}Student talent.</Text>
          <Text style={styles.heroDescription}>Find work that fits your studies, or hire students in your community.</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Get Started</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Choose how you’d like to continue.</Text>
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.push('/auth/login')}
          accessibilityRole="button" accessibilityLabel="Log in to your account" style={styles.login}>
          <Text style={styles.loginText}>Log in</Text>
          <MaterialIcons name="arrow-forward" size={19} color="#FFFFFF" accessible={false} />
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.8} onPress={() => router.push({ pathname: '/auth/login', params: { google: '1' } })}
          accessibilityRole="button" accessibilityLabel="Continue with Google"
          style={[styles.google, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Image source={require('../../assets/images/google-g.png')} style={styles.googleLogo} resizeMode="contain" accessible={false} />
          <Text style={[styles.googleText, { color: colors.text }]}>Continue with Google</Text>
        </TouchableOpacity>
        <View style={styles.createRow}>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>New to DiskarTech?</Text>
          <TouchableOpacity onPress={() => router.push('/auth/student-register')} accessibilityRole="button" accessibilityLabel="Create an account" activeOpacity={0.75} style={styles.createButton}>
            <Text style={styles.createText}>Create an account</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  themeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: Colors.primary, borderRadius: 24, paddingHorizontal: 24, paddingVertical: 28, justifyContent: 'center', overflow: 'hidden' },
  watermark: { position: 'absolute', width: 230, height: 230, right: -28, bottom: 0, tintColor: '#FFFFFF', opacity: 0.13 },
  heroContent: { gap: 16 },
  heroTitle: { fontFamily: 'Poppins-Bold', lineHeight: 42, letterSpacing: -0.9, color: '#FFFFFF' },
  heroDescription: { fontSize: 14, lineHeight: 23, color: '#FFFFFF', maxWidth: 300 },
  actions: { marginTop: 28, paddingHorizontal: 2 },
  title: { fontFamily: 'Poppins-Bold', fontSize: 23, lineHeight: 31, letterSpacing: -0.4, marginBottom: 6 },
  subtitle: { fontSize: 13, lineHeight: 21 },
  login: { backgroundColor: Colors.primary, borderRadius: 12, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16, marginTop: 20 },
  loginText: { color: '#FFFFFF', fontSize: 14, lineHeight: 21, fontWeight: '600' },
  google: { borderWidth: 1, borderRadius: 12, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16, marginTop: 12 },
  googleLogo: { width: 20, height: 20 },
  googleText: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
  createRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
  createButton: { minHeight: 44, justifyContent: 'center' },
  createText: { color: Colors.primary, fontSize: 12, lineHeight: 19, fontWeight: '600' },
});
