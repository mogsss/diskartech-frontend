import InputField from '@/components/ui/InputField';
import DiskarTechWordmark from '@/components/ui/DiskarTechWordmark';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/colors';
import { useDarkMode } from '@/hooks/useDarkMode';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import api from '@/api/axios';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  View,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { redirectUserByRole } from '@/utils/authNavigation';
import { registerAndSyncPushToken } from '@/utils/notifications';
import { promptNativeGoogleSignIn } from '@/utils/googleAuth';
// I-import ang custom modal
import NotificationModal from '@/components/ui/modals/NotificationModal';

export default function LoginScreen() {
  const { colors, isDark } = useDarkMode();
  const insets = useSafeAreaInsets();
  const inFlight = useRef(false);
  const passwordRef = useRef<TextInput | null>(null);
  const [touched, setTouched] = useState({ email: false, password: false });
  const { google, email: initialEmail } = useLocalSearchParams<{ google?: string; email?: string }>();
  const automaticGoogleLoginStarted = useRef(false);
  const [email, setEmail] = useState(typeof initialEmail === 'string' ? initialEmail : '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);

  // States para sa ating Reusable Modal
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<any>({});

  React.useEffect(() => {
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

  const dismissKeyboard = () => Keyboard.dismiss();

  const showLoginRateLimit = useCallback((error: any): boolean => {
    if (error.response?.status !== 429) return false;
    const retryAfter = Number(error.response?.data?.retry_after ?? error.response?.headers?.['retry-after']);
    const seconds = Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 3600
      ? Math.ceil(retryAfter) : 60;
    setModalConfig({
      title: 'Please wait before signing in',
      message: `Too many sign-in attempts. Try again in ${seconds} seconds.`,
      iconName: 'schedule',
      iconColor: Colors.primary,
      iconBgColor: '#FEF2F2',
      primaryButtonText: 'OK',
      onPrimaryPress: () => setModalVisible(false),
      secondaryButtonText: undefined,
      onSecondaryPress: undefined,
    });
    setModalVisible(true);
    return true;
  }, []);

  const handleLogin = async () => {
    if (inFlight.current) return;
    setTouched({ email: true, password: true });
    const invalidEmail = !email.trim() || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    if (invalidEmail || !password) return;
    inFlight.current = true;
    dismissKeyboard();
    setLoading(true);

    try {
      const response = await api.post('/login', {
        email: email.trim(),
        password: password,
        rememberme: rememberMe,
      });

      if (response.data.status === 'success') {
        const { role } = response.data.user;
        const { user, profile, token } = response.data;

        await AsyncStorage.setItem('userToken', token);
        await AsyncStorage.setItem('userData', JSON.stringify({ ...user, authentication_method: 'password' }));
        if (profile) {
          await AsyncStorage.setItem('userProfile', JSON.stringify(profile));
        }

        if (user?.id) {
          registerAndSyncPushToken(user.id);
        }

        setTimeout(() => {
          redirectUserByRole(role);
        }, 100);
      }
    } catch (error: any) {
      const responseData = error.response?.data;
      const status = error.response?.status;
      setEmailError('');
      setPasswordError('');

      if (showLoginRateLimit(error)) return;

      if (responseData) {
        // Kapag ang email ay hindi pa beripikado (Status 403)
        if (status === 403) {
          if (responseData.token) {
            await AsyncStorage.setItem('userToken', responseData.token);
          }
          if (responseData.user) {
            await AsyncStorage.setItem('userData', JSON.stringify({ ...responseData.user, authentication_method: 'password' }));
          }

          // Gagamitin na natin ang custom modal sa halip na Alert
          setModalConfig({
            title: 'Email Not Verified',
            message: responseData.message || 'Please verify your email to continue.',
            iconName: 'mark-email-unread',
            iconColor: '#DC2626',
            iconBgColor: 'bg-red-50',
            primaryButtonText: 'Verify Email Now',
            onPrimaryPress: () => {
              setModalVisible(false);
              router.push({
                pathname: '/auth/verify-email',
                params: { email: email.trim() }
              });
            },
            secondaryButtonText: 'Cancel',
            onSecondaryPress: () => setModalVisible(false),
          });
          setModalVisible(true);
          return;
        }

        // Validation Errors
        if (responseData.errors) {
          if (responseData.errors.email) {
            setEmailError(responseData.errors.email[0]);
          }
          if (responseData.errors.password) {
            setPasswordError(responseData.errors.password[0]);
          }
        }
        else if (status === 404 || responseData.message?.toLowerCase().includes('email') || responseData.message?.toLowerCase().includes('exist')) {
          setEmailError(responseData.message);
        }
        else if (status === 401 || responseData.message?.toLowerCase().includes('password')) {
          setPasswordError(responseData.message);
        }
        else {
          // Custom Modal para sa general login failure
          setModalConfig({
            title: 'Login Failed',
            message: responseData.message || 'Invalid credentials.',
            iconName: 'error-outline',
            iconColor: '#ef4444',
            iconBgColor: 'bg-red-50',
            primaryButtonText: 'Try Again',
            onPrimaryPress: () => setModalVisible(false),
            secondaryButtonText: undefined,
            onSecondaryPress: undefined,
          });
          setModalVisible(true);
        }
      } else {
        // Custom Modal para sa connection error
        setModalConfig({
          title: 'Connection Error',
          message: 'Cannot connect to the server. Please try again.',
          iconName: 'wifi-off',
          iconColor: '#64748b',
          iconBgColor: 'bg-slate-100',
          primaryButtonText: 'OK',
          onPrimaryPress: () => setModalVisible(false),
          secondaryButtonText: undefined,
          onSecondaryPress: undefined,
        });
        setModalVisible(true);
      }
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const handleGoogleLogin = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      setGoogleLoading(true);
      const profile = await promptNativeGoogleSignIn({ selectAccount: true });
      if (!profile?.email) {
        setGoogleLoading(false);
        return;
      }

      const response = await api.post('/google-login', {
        email: profile.email,
      });

      if (response.data.status === 'success') {
        const { role } = response.data.user;
        const { user, profile: userProfile, token } = response.data;

        await AsyncStorage.setItem('userToken', token);
        await AsyncStorage.setItem('userData', JSON.stringify({ ...user, authentication_method: 'google' }));
        if (userProfile) {
          await AsyncStorage.setItem('userProfile', JSON.stringify(userProfile));
        }

        if (user?.id) {
          registerAndSyncPushToken(user.id);
        }

        setTimeout(() => {
          redirectUserByRole(role);
        }, 100);
      }
    } catch (error: any) {
      const responseData = error.response?.data;
      const status = error.response?.status;

      if (showLoginRateLimit(error)) return;

      if (status === 403) {
        const token = responseData?.token;
        const user = responseData?.user;
        if (token) await AsyncStorage.setItem('userToken', token);
        if (user) await AsyncStorage.setItem('userData', JSON.stringify({ ...user, authentication_method: 'google' }));

        setModalConfig({
          title: 'Email Verification Required',
          message: 'Just one more step! Enter the 6-digit verification code sent to your email to continue.',
          iconName: 'mark-email-unread',
          iconColor: Colors.primary,
          iconBgColor: '#FEF2F2',
          primaryButtonText: 'I-verify ang Email',
          onPrimaryPress: () => {
            setModalVisible(false);
            router.push({
              pathname: '/auth/verify-email',
              params: { email: user?.email, role: user?.role },
            });
          },
          secondaryButtonText: 'I-cancel',
          onSecondaryPress: () => setModalVisible(false),
        });
        setModalVisible(true);
      } else if (status === 404 || responseData?.status === 'not_registered') {
        setModalConfig({
          title: 'Account Not Found',
          message: 'No DiskarTech account is linked to this Google email yet. Would you like to register first?',
          iconName: 'person-add',
          iconColor: Colors.primary,
          iconBgColor: '#FEF2F2',
          primaryButtonText: 'Register',
          onPrimaryPress: () => {
            setModalVisible(false);
            router.push('/auth/student-register');
          },
          secondaryButtonText: 'I-cancel',
          onSecondaryPress: () => setModalVisible(false),
        });
        setModalVisible(true);
      } else {
        const errorMsg = responseData?.message || error.message;
        setModalConfig({
          title: 'Google Login Failed',
          message: errorMsg,
          iconName: 'error',
          iconColor: '#DC2626',
          iconBgColor: '#FEF2F2',
          primaryButtonText: 'Try Again',
          onPrimaryPress: () => setModalVisible(false),
          secondaryButtonText: undefined,
          onSecondaryPress: undefined,
        });
        setModalVisible(true);
      }
    } finally {
      inFlight.current = false;
      setGoogleLoading(false);
    }
  }, [showLoginRateLimit]);

  React.useEffect(() => {
    if (google !== '1' || automaticGoogleLoginStarted.current) return;
    automaticGoogleLoginStarted.current = true;
    void handleGoogleLogin();
  }, [google, handleGoogleLogin]);


  const busy = loading || googleLoading;
  const liveEmailError = !email.trim() ? 'Email address is required.'
    : email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Enter a valid email address.' : '';

  return <KeyboardAvoidingView style={[styles.screen, { backgroundColor: colors.background }]}
    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <ScrollView style={styles.screen} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag" contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 20) + 16 }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} disabled={busy} activeOpacity={0.75}
          accessibilityRole="button" accessibilityLabel="Back" style={styles.iconButton}>
          <MaterialIcons name="arrow-back" size={23} color={colors.text} accessible={false} />
        </TouchableOpacity>
        <DiskarTechWordmark />
      </View>

      <View style={styles.intro}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Welcome back.</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Log in to find work or manage your next hire.</Text>
      </View>

      <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <InputField label="Email address" placeholder="you@example.com" value={email}
          onChangeText={text => { setEmail(text); setEmailError(''); setTouched(previous => ({ ...previous, email: true })); }}
          onBlur={() => setTouched(previous => ({ ...previous, email: true }))}
          error={emailError || (touched.email ? liveEmailError : undefined)}
          keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username"
          editable={!busy} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} icon="mail-outline" />
        <InputField label="Password" placeholder="Enter your password" value={password}
          inputRef={input => { passwordRef.current = input; }}
          onChangeText={text => { setPassword(text); setPasswordError(''); setTouched(previous => ({ ...previous, password: true })); }}
          onBlur={() => setTouched(previous => ({ ...previous, password: true }))}
          error={passwordError || (touched.password && !password ? 'Password is required.' : undefined)}
          isPassword icon="lock-outline" editable={!busy} autoCapitalize="none" autoComplete="current-password" textContentType="password"
          returnKeyType="go" onSubmitEditing={() => void handleLogin()} />
        <View style={styles.options}>
          <TouchableOpacity onPress={() => setRememberMe(!rememberMe)} disabled={busy} activeOpacity={0.75}
            accessibilityRole="checkbox" accessibilityLabel="Remember me" accessibilityState={{ checked: rememberMe, disabled: busy }} aria-checked={rememberMe}
            style={styles.remember}>
            <MaterialIcons name={rememberMe ? 'check-box' : 'check-box-outline-blank'} size={22} color={rememberMe ? Colors.primary : colors.textSecondary} accessible={false} />
            <Text style={[styles.optionText, { color: colors.textSecondary }]}>Remember me</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/auth/forgot-password')} disabled={busy} activeOpacity={0.75}
            accessibilityRole="button" accessibilityLabel="Forgot password" style={styles.forgot}>
            <Text style={[styles.optionText, { color: Colors.primary, fontWeight: '600' }]}>Forgot password?</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={handleLogin} disabled={busy} activeOpacity={0.8}
          accessibilityRole="button" accessibilityLabel="Log in" accessibilityState={{ disabled: busy, busy: loading }}
          style={[styles.login, { opacity: busy ? 0.6 : 1 }]}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <>
            <Text style={styles.loginText}>Log in</Text>
            <MaterialIcons name="arrow-forward" size={19} color="#FFFFFF" accessible={false} />
          </>}
        </TouchableOpacity>
      </View>

      <View style={styles.divider}>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
        <Text style={[styles.optionText, { color: colors.textSecondary }]}>or continue with</Text>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
      </View>
      <TouchableOpacity onPress={handleGoogleLogin} disabled={busy} accessibilityRole="button" accessibilityLabel="Continue with Google"
        accessibilityState={{ disabled: busy, busy: googleLoading }} activeOpacity={0.8}
        style={[styles.google, { backgroundColor: colors.surface, borderColor: colors.border, opacity: busy ? 0.6 : 1 }]}>
        {googleLoading ? <ActivityIndicator size="small" color={Colors.primary} /> : <>
          <Image source={require('../../assets/images/google-g.png')} style={styles.googleLogo} resizeMode="contain" accessible={false} />
          <Text style={[styles.googleText, { color: colors.text }]}>Continue with Google</Text>
        </>}
      </TouchableOpacity>
      <View style={styles.registerRow}>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>New to DiskarTech?</Text>
        <TouchableOpacity onPress={() => router.push('/auth/student-register')} disabled={busy} accessibilityRole="button" accessibilityLabel="Create an account" style={styles.register}>
          <Text style={[styles.optionText, { color: Colors.primary, fontWeight: '600' }]}>Create an account</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
    <NotificationModal visible={modalVisible} title={modalConfig.title} message={modalConfig.message}
      iconName={modalConfig.iconName} iconColor={modalConfig.iconColor} iconBgColor={modalConfig.iconBgColor}
      primaryButtonText={modalConfig.primaryButtonText} onPrimaryPress={modalConfig.onPrimaryPress}
      secondaryButtonText={modalConfig.secondaryButtonText} onSecondaryPress={modalConfig.onSecondaryPress} />
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', flexGrow: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 26 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -8 },
  intro: { marginBottom: 24, paddingHorizontal: 2, gap: 8 },
  title: { fontFamily: 'Poppins-Bold', fontSize: 30, lineHeight: 39, letterSpacing: -0.8 },
  subtitle: { fontSize: 13, lineHeight: 21 },
  form: { borderWidth: 1, borderRadius: 20, padding: 16 },
  options: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginTop: -8, marginBottom: 12 },
  remember: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  optionText: { fontSize: 12, lineHeight: 19 },
  forgot: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  login: { minHeight: 50, borderRadius: 12, backgroundColor: Colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  loginText: { fontSize: 14, lineHeight: 21, fontWeight: '600', color: '#FFFFFF' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 24, paddingHorizontal: 8 },
  line: { flex: 1, height: 1 },
  google: { minHeight: 52, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  googleLogo: { width: 20, height: 20 },
  googleText: { fontSize: 13, lineHeight: 20, fontWeight: '600' },
  registerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
  register: { minHeight: 44, justifyContent: 'center' },
});
