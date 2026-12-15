import BaseRegisterScreen from '@/components/ui/BaseRegisterScreen';
import LocationPickerModal from '@/components/ui/modals/LocationPickerModal';
import NotificationModal from '@/components/ui/modals/NotificationModal';
import BusinessTypeModal from '@/components/employer/modals/BusinessTypeModal';
import InputField from '@/components/ui/InputField';
import PrimaryButton from '@/components/ui/PrimaryButton';
import GoogleRegisterButton from '@/components/auth/GoogleRegisterButton';
import { GoogleAuthProfile } from '@/utils/googleAuth';
import { useDarkMode } from '@/hooks/useDarkMode';
import { useToast } from '@/hooks/useToast';
import { useRegistrationKeyboard } from '@/hooks/useRegistrationKeyboard';
import { registrationTextError, registrationLocationError, registrationServerErrors, type RegistrationServerError } from '@/utils/registrationValidation';
import { isValidMobileNumber, MOBILE_NUMBER_ERROR } from '@/utils/phoneNumber';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import api from '@/api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

type EmployerField = 'businessName' | 'businessType' | 'firstName' | 'lastName' | 'phone'
  | 'location' | 'email' | 'password' | 'confirmPassword' | 'middleName' | 'detailedAddress';
type EmployerInput = Exclude<EmployerField, 'businessType' | 'location'> | 'middleName' | 'detailedAddress';

export default function RegisterEmployerScreen() {
  const { showToast } = useToast();
  const { colors } = useDarkMode();
  const [step, setStep] = useState(1);
  const { formScrollRef, formScrollProps, inputNavigation, resetKeyboard } = useRegistrationKeyboard<EmployerInput>();

  // Google OAuth Link State
  const [isGoogleLinked, setIsGoogleLinked] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');

  // Step 1: Business Info & Owner/Contact Person Name
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');

  // Step 2: Contact & Location Info
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [detailedAddress, setDetailedAddress] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [mapModalVisible, setMapModalVisible] = useState(false);

  // Step 3: Account Credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [loading, setLoading] = useState(false);
  const [registrationError, setRegistrationError] = useState('');
  const submittingRef = useRef(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<EmployerField, RegistrationServerError>>>({});
  const [touched, setTouched] = useState<Partial<Record<EmployerField, boolean>>>({});
  const touchFields = (...fields: EmployerField[]) => {
    setTouched(previous => ({ ...previous, ...Object.fromEntries(fields.map(field => [field, true])) }));
  };

  const handleGoogleProfile = (profile: GoogleAuthProfile) => {
    setFirstName(profile.firstName);
    setMiddleName('');
    setLastName(profile.lastName);
    setEmail(profile.email);
    setAvatarUrl(profile.photoUrl || '');
    setEmailError('');
    setPasswordError('');
    setConfirmPasswordError('');
    setRegistrationError('');
    const generatedPwd = `G_${Math.random().toString(36).slice(-5).toUpperCase()}${Math.floor(100 + Math.random() * 900)}!x`;
    setPassword(generatedPwd);
    setConfirmPassword(generatedPwd);
    setIsGoogleLinked(true);
  };

  const hasUpper = /[A-Z]/.test(password);
  const hasMinLength = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  const fieldErrors: Record<EmployerField, string> = {
    businessName: registrationTextError(businessName, 'Business name'),
    businessType: registrationTextError(businessType, 'Business type'),
    firstName: registrationTextError(firstName, 'First name'),
    middleName: registrationTextError(middleName, 'Middle name', false),
    detailedAddress: registrationTextError(detailedAddress, 'Detailed address', false, 500),
    lastName: registrationTextError(lastName, 'Last name'),
    phone: isValidMobileNumber(phone) ? '' : MOBILE_NUMBER_ERROR,
    location: registrationLocationError(address, latitude, longitude),
    email: emailError || (!email.trim() ? 'Email address is required.'
      : email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Enter a valid email address.' : ''),
    password: passwordError || (!password ? 'Password is required.'
      : !hasMinLength || !hasNumber || !hasUpper || !hasSpecialChar ? 'Please meet all password requirements.' : ''),
    confirmPassword: confirmPasswordError || (!confirmPassword ? 'Please confirm your password.'
      : password !== confirmPassword ? 'Passwords do not match.' : ''),
  };
  const fieldValues: Record<EmployerField, string> = { firstName, middleName, lastName, detailedAddress, phone, email, password, confirmPassword, businessName, businessType, location: JSON.stringify([address, latitude, longitude]) };
  if (!fieldErrors.lastName && [firstName, middleName, lastName].map(value => value.trim()).filter(Boolean).join(' ').length > 255) fieldErrors.lastName = 'Full name must be 255 characters or fewer.';
  for (const field of Object.keys(serverErrors) as EmployerField[]) {
    const error = serverErrors[field];
    if (error && error.value === fieldValues[field]) fieldErrors[field] = error.message;
  }
  const stepFields: Record<number, EmployerField[]> = {
    1: ['businessName', 'businessType', 'firstName', 'middleName', 'lastName'],
    2: ['phone', 'location', 'detailedAddress'],
    3: isGoogleLinked ? ['email'] : ['email', 'password', 'confirmPassword'],
  };
  const changeStep = (target: number) => {
    if (loading || submittingRef.current || target < 1 || target >= step) return;
    resetKeyboard();
    formScrollRef.current?.scrollTo?.({ y: 0, animated: false });
    setStep(target);
  };
  const checkStep = (target: number) => {
    touchFields(...stepFields[target]);
    const invalid = stepFields[target].find(field => fieldErrors[field]);
    if (!invalid) return true;
    resetKeyboard();
    setStep(target);
    formScrollRef.current?.scrollTo?.({ y: 0, animated: false });
    const incomplete = !fieldValues[invalid].trim() || /required|please select|pinpoint/i.test(fieldErrors[invalid]);
    showToast({ type: 'error', title: incomplete ? 'Incomplete fields' : 'Check your input', message: fieldErrors[invalid] });
    return false;
  };
  const visibleError = (field: EmployerField) => touched[field] ? fieldErrors[field] : undefined;

  // Modal Visibility
  const [businessTypeModalVisible, setBusinessTypeModalVisible] = useState(false);

  const handleNext = () => {
    if (loading || submittingRef.current || step >= 3 || !checkStep(step)) return;
    resetKeyboard();
    formScrollRef.current?.scrollTo?.({ y: 0, animated: false });
    setStep(step + 1);
  };

  const handleRegister = async () => {
    if (loading || submittingRef.current) return;
    for (const target of [1, 2, 3]) { if (!checkStep(target)) return; }
    submittingRef.current = true;
    setRegistrationError('');
    setLoading(true);

    try {
      const response = await api.post('/register/employer', {
        registered_with_google: isGoogleLinked,
        role: 'employer',
        business_name: businessName,
        business_type: businessType,
        first_name: firstName,
        middle_name: middleName,
        last_name: lastName,
        phone: phone,
        address: address,
        detailed_address: detailedAddress,
        latitude: latitude,
        longitude: longitude,
        email: email.trim(),
        password: password,
        avatar: avatarUrl || null,
      });

      if (response.data.status === 'success') {
        const { token, user, profile, employer_profile } = response.data;

        if (token) {
          await AsyncStorage.setItem('userToken', token);
        }

        const userDataToSave = user || {
          email: email.trim(),
          role: 'employer',
          first_name: firstName,
          last_name: lastName,
          isEmailVerified: false,
        };
        await AsyncStorage.setItem('userData', JSON.stringify({ ...userDataToSave, registered_with_google: isGoogleLinked, authentication_method: isGoogleLinked ? 'google' : 'password' }));

        const profileData = profile || employer_profile;
        if (profileData) {
          await AsyncStorage.setItem('userProfile', JSON.stringify(profileData));
        }

        // I-redirect patungo sa Verify Email screen habang ipinapasa ang email at role
        router.replace({
          pathname: '/auth/verify-email',
          params: { email: email.trim(), role: 'employer' }
        });
      } else {
        setRegistrationError('Registration was not completed. Your entries have been kept. Please try again.');
      }
    } catch (error: any) {
      if (error.response?.status === 422) {
        const mapped = registrationServerErrors(error.response.data?.errors, fieldValues);
        setServerErrors(mapped);
        touchFields(...Object.keys(mapped) as EmployerField[]);
        const target = [1, 2, 3].find(number => stepFields[number].some(field => mapped[field]));
        if (target) {
          resetKeyboard(); setStep(target);
          formScrollRef.current?.scrollTo?.({ y: 0, animated: false });
        }
        setRegistrationError(Object.values(mapped).map(error => error.message).join('\n')
          || 'Please review your information and try again. Your entries have been kept.');
      } else {
        setRegistrationError('Could not finish registration. Your entries have been kept. Check your connection and try again.');
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (loading || submittingRef.current) return;
    resetKeyboard();
    if (step > 1) setStep(step - 1);
    else router.back();
  };

  return (
    <BaseRegisterScreen
      activeTab="employer"
      hasUnsavedChanges={step > 1 || isGoogleLinked || latitude !== null || longitude !== null || [businessName, businessType, firstName, middleName, lastName, phone, address, detailedAddress, email, password, confirmPassword].some(Boolean)}
      submitting={loading}
      step={step}
      stepTitles={['Business', 'Location', 'Security']}
      title="Create Employer Account"
      subtitle="Provide your company or business details"
      onBack={handleBack}
      onStepChange={changeStep}
      scrollViewRef={formScrollRef}
      scrollViewProps={formScrollProps}
    >
      {/* --- STEP 1: BUSINESS & OWNER DETAILS --- */}
      {step === 1 && (
        <View>
          <GoogleRegisterButton
            onGoogleProfileLoaded={handleGoogleProfile}
            linkedEmail={isGoogleLinked ? email : undefined}
            disabled={loading}
            linkedName={isGoogleLinked ? `${firstName} ${lastName}`.trim() : undefined}
            linkedPhoto={isGoogleLinked ? avatarUrl : undefined}
            onUnlink={() => {
              setIsGoogleLinked(false);
              setAvatarUrl('');
              setPassword('');
              setConfirmPassword('');
            }}
          />

          <InputField {...inputNavigation('businessName', () => setBusinessTypeModalVisible(true))} label="Business Name" placeholder="Enter business name" icon="business" value={businessName} error={visibleError('businessName')} onBlur={() => touchFields('businessName')} onChangeText={(value) => { setBusinessName(value); touchFields('businessName'); }} />

          <View className="mb-4">
            <Text className="text-sm font-semibold mb-1.5" style={{ color: colors.text }}>Business Type</Text>
            <TouchableOpacity
              onPress={() => setBusinessTypeModalVisible(true)}
              className="flex-row items-center border rounded-2xl px-4 py-3.5"
              style={{ backgroundColor: colors.surface, borderColor: visibleError('businessType') ? '#EF4444' : colors.border }}
            >
              <MaterialIcons name="category" size={20} color={colors.textSecondary} style={{ marginRight: 12 }} />
              <Text className="flex-1 text-base" style={{ color: businessType ? colors.text : colors.textSecondary }}>
                {businessType || 'Select business type'}
              </Text>
              <MaterialIcons name="arrow-drop-down" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
            {!!visibleError('businessType') && <Text className="text-xs text-red-500 mt-1">{visibleError('businessType')}</Text>}
          </View>

          {!isGoogleLinked && (
            <>
              <Text className="text-base font-bold mt-5 mb-3" style={{ color: colors.text }}>Contact Person / HR</Text>
              <InputField {...inputNavigation('firstName', 'middleName')} label="First Name" placeholder="Juan" keyboardType="default" icon="person" value={firstName} error={visibleError('firstName')} onBlur={() => touchFields('firstName')} onChangeText={(value) => { setFirstName(value); touchFields('firstName'); }} />
              <InputField {...inputNavigation('middleName', 'lastName')} label="Middle Name (Optional)" placeholder="Dela Cruz" keyboardType="default" icon="person-outline" value={middleName} error={visibleError('middleName')} onBlur={() => touchFields('middleName')} onChangeText={value => { setMiddleName(value); touchFields('middleName'); }} />
              <InputField {...inputNavigation('lastName', handleNext)} label="Last Name" placeholder="Santos" keyboardType="default" icon="person" value={lastName} error={visibleError('lastName')} onBlur={() => touchFields('lastName')} onChangeText={(value) => { setLastName(value); touchFields('lastName'); }} />
            </>
          )}

          <TouchableOpacity onPress={handleNext} className="bg-red-600 rounded-2xl py-4 items-center justify-center mt-6 shadow-sm">
            <Text className="text-white font-bold text-base">NEXT</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* --- STEP 2: CONTACT & LOCATION DETAILS --- */}
      {step === 2 && (
        <View>
          <InputField {...inputNavigation('phone', 'detailedAddress')} label="Phone Number" placeholder="09123456789" keyboardType="number-pad" maxLength={11} icon="phone" value={phone} error={visibleError('phone')} onBlur={() => touchFields('phone')} onChangeText={(value) => { setPhone(value.replace(/[^0-9]/g, '').slice(0, 11)); touchFields('phone'); }} />

          <View className="mb-4">
            <Text className="text-sm font-semibold mb-1.5" style={{ color: colors.text }}>Business Location</Text>
            <TouchableOpacity
              onPress={() => setMapModalVisible(true)}
              className="flex-row items-center border rounded-2xl px-4 py-3.5"
              style={{ backgroundColor: colors.surface, borderColor: visibleError('location') ? '#EF4444' : colors.border }}
            >
              <MaterialIcons name="map" size={20} color={colors.textSecondary} style={{ marginRight: 12 }} />
              <Text className="flex-1 text-base" style={{ color: address ? colors.text : colors.textSecondary }} numberOfLines={1}>
                {address || 'Pinpoint business location on map'}
              </Text>
              <MaterialIcons name="chevron-right" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
            {!!visibleError('location') && <Text className="text-xs text-red-500 mt-1">{visibleError('location')}</Text>}
          </View>

          <InputField
            {...inputNavigation('detailedAddress', handleNext)}
            label="House No., Street, Landmark (Optional)"
            placeholder="e.g., Bldg 2, Quezon St., near plaza"
            icon="home"
            value={detailedAddress}
            error={visibleError('detailedAddress')} onBlur={() => touchFields('detailedAddress')} onChangeText={value => { setDetailedAddress(value); touchFields('detailedAddress'); }}
          />

          <TouchableOpacity onPress={handleNext} className="bg-red-600 rounded-2xl py-4 items-center justify-center mt-6 shadow-sm">
            <Text className="text-white font-bold text-base">NEXT</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* --- STEP 3: SECURITY --- */}
      {step === 3 && (
        <View>
          {isGoogleLinked ? (
            <GoogleRegisterButton
              onGoogleProfileLoaded={handleGoogleProfile}
              linkedEmail={email}
              disabled={loading}
              linkedName={`${firstName} ${lastName}`.trim()}
              linkedPhoto={avatarUrl}
            />
          ) : (
            <>
              <InputField
                {...inputNavigation('email', 'password')}
                label="Email Address"
                placeholder="examplebusiness@gmail.com"
                keyboardType="email-address"
                autoCapitalize="none"
                icon="email"
                value={email}
                onChangeText={(text) => { setEmail(text); setEmailError(''); touchFields('email'); }}
                onBlur={() => touchFields('email')}
                error={visibleError('email')}
              />

              <InputField
                {...inputNavigation('password', 'confirmPassword')}
                label="Password"
                placeholder="********"
                isPassword
                icon="lock"
                value={password}
                onChangeText={(text) => { setPassword(text); setPasswordError(''); setConfirmPasswordError(''); touchFields('password'); }}
                onBlur={() => touchFields('password')}
                error={visibleError('password')}
              />

              {/* Live requirement checklist */}
              <View className="mb-4 px-1 gap-1">
                <View className="flex-row items-center gap-2">
                  <MaterialIcons
                    name={hasMinLength ? "check-circle" : "radio-button-unchecked"}
                    size={16}
                    color={hasMinLength ? "#16a34a" : "#9ca3af"}
                  />
                  <Text className={`text-xs ${hasMinLength ? "text-green-600 font-medium" : "text-slate-500"}`}>
                    At least 8 characters long
                  </Text>
                </View>

                <View className="flex-row items-center gap-2">
                  <MaterialIcons
                    name={hasNumber ? "check-circle" : "radio-button-unchecked"}
                    size={16}
                    color={hasNumber ? "#16a34a" : "#9ca3af"}
                  />
                  <Text className={`text-xs ${hasNumber ? "text-green-600 font-medium" : "text-slate-500"}`}>
                    Contains at least one number (0-9)
                  </Text>
                </View>

                <View className="flex-row items-center gap-2">
                  <MaterialIcons
                    name={hasUpper ? "check-circle" : "radio-button-unchecked"}
                    size={16}
                    color={hasUpper ? "#16a34a" : "#9ca3af"}
                  />
                  <Text className={`text-xs ${hasUpper ? "text-green-600 font-medium" : "text-slate-500"}`}>
                    Contains an Uppercase Letter
                  </Text>
                </View>

                <View className="flex-row items-center gap-2">
                  <MaterialIcons
                    name={hasSpecialChar ? "check-circle" : "radio-button-unchecked"}
                    size={16}
                    color={hasSpecialChar ? "#16a34a" : "#9ca3af"}
                  />
                  <Text className={`text-xs ${hasSpecialChar ? "text-green-600 font-medium" : "text-slate-500"}`}>
                    Contains a special character (e.g., @, #, $)
                  </Text>
                </View>
              </View>

              <InputField
                {...inputNavigation('confirmPassword')}
                label="Confirm Password"
                placeholder="Confirm your password"
                isPassword
                icon="lock"
                value={confirmPassword}
                onChangeText={(text) => { setConfirmPassword(text); setConfirmPasswordError(''); touchFields('confirmPassword'); }}
                onBlur={() => touchFields('confirmPassword')}
                error={visibleError('confirmPassword')}
              />
            </>
          )}

          <PrimaryButton
            title={loading ? "Creating Account..." : isGoogleLinked ? "Verify Email" : "CREATE ACCOUNT"}
            onPress={handleRegister}
            size={isGoogleLinked ? 'medium' : 'large'}
            style={{ marginTop: isGoogleLinked ? 8 : 24, backgroundColor: '#DC2626' }}
            disabled={loading}
          />
        </View>
      )}

      {/* MODALS */}
      <BusinessTypeModal
        visible={businessTypeModalVisible}
        onClose={() => { setBusinessTypeModalVisible(false); touchFields('businessType'); }}
        onSelect={value => { setBusinessType(value); touchFields('businessType'); }}
        selectedType={businessType}
      />

      <LocationPickerModal
        visible={mapModalVisible}
        onClose={() => { setMapModalVisible(false); touchFields('location'); }}
        onSelectLocation={(data) => {
          setAddress(data.address);
          setLatitude(data.latitude);
          setLongitude(data.longitude);
          touchFields('location');
        }}
      />
      <NotificationModal
        visible={!!registrationError}
        title="Registration Failed"
        message={registrationError}
        iconName="error-outline"
        onPrimaryPress={() => setRegistrationError('')}
      />
    </BaseRegisterScreen>
  );
}
