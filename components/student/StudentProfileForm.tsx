import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { ProfileField } from '@/components/ui/profile/ProfileFormFields';
import type { ProfileInputNavigation } from '@/components/ui/profile/ProfileFormFields';
import { studentProfileTheme, studentProfileTokens as tokens } from '@/constants/studentProfileTokens';

type EditableField = 'firstName' | 'middleName' | 'lastName' | 'school' | 'phone' | 'detailedAddress';

interface StudentProfileFormProps {
  inputNavigation: ProfileInputNavigation;
  values: Record<EditableField, string> & { email: string; course: string; yearLevel: string; location: string };
  saving: boolean;
  onChange: (field: EditableField, value: string) => void;
  onChooseCourse: () => void;
  onChooseYearLevel: () => void;
  onChooseLocation: () => void;
}

function StudentFormSection({ step, title, description, children }: {
  step: string; title: string; description: string; children: React.ReactNode;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentProfileTheme(colors, isDark);
  return <View style={{ gap: 16, padding: 16, borderRadius: 20, borderCurve: 'continuous', borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Text style={{ fontSize: 12, lineHeight: 24, fontWeight: '700', color: theme.navigationAccent, minWidth: 20 }}>{step}</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <Text accessibilityRole="header" style={[tokens.type.section, { fontSize: 16, lineHeight: 24, color: theme.foreground }]}>{title}</Text>
        <Text style={[tokens.type.label, { fontSize: 12, lineHeight: 18, color: theme.mutedForeground }]}>{description}</Text>
      </View>
    </View>
    <View style={{ gap: 16 }}>{children}</View>
  </View>;
}

export default function StudentProfileForm({ inputNavigation, values, saving, onChange, onChooseCourse, onChooseYearLevel, onChooseLocation }: StudentProfileFormProps) {
  const { colors, isDark } = useDarkMode();
  const theme = studentProfileTheme(colors, isDark);
  const labelStyle = { fontSize: 13, lineHeight: 20, fontWeight: '500' as const, color: theme.foreground };
  const fieldStyle = { minHeight: 50, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: theme.card, opacity: saving ? 0.65 : 1 };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8, paddingTop: 4, paddingBottom: 4, paddingHorizontal: 4 }}>
        <Text accessibilityRole="header" style={{ fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5, color: theme.foreground }}>Your details, up to date.</Text>
        <Text style={[tokens.type.body, { fontSize: 14, lineHeight: 22, color: theme.mutedForeground }]}>Let hirers know who you are and where you study.</Text>
        <Text style={[tokens.type.label, { fontSize: 12, lineHeight: 18, color: theme.mutedForeground }]}><Text style={{ color: theme.primary }}>*</Text> Required fields. Everything else is optional.</Text>
      </View>

      <StudentFormSection step="01" title="Personal details" description="The name that appears on your profile.">
        <ProfileField variant="student" {...inputNavigation('firstName', 'middleName')} label="First name" required placeholder="Enter your first name" value={values.firstName} onChangeText={value => onChange('firstName', value)} editable={!saving} autoCapitalize="words" autoComplete="given-name" maxLength={255} />
        <ProfileField variant="student" {...inputNavigation('middleName', 'lastName')} label="Middle name (optional)" placeholder="Enter your middle name" value={values.middleName} onChangeText={value => onChange('middleName', value)} editable={!saving} autoCapitalize="words" autoComplete="additional-name" maxLength={255} />
        <ProfileField variant="student" {...inputNavigation('lastName', 'school')} label="Last name" required placeholder="Enter your last name" value={values.lastName} onChangeText={value => onChange('lastName', value)} editable={!saving} autoCapitalize="words" autoComplete="family-name" maxLength={255} />
      </StudentFormSection>

      <StudentFormSection step="02" title="Education" description="Your school, course and year level.">
        <ProfileField variant="student" {...inputNavigation('school', onChooseCourse)} label="College / university" placeholder="Enter your school name" value={values.school} onChangeText={value => onChange('school', value)} editable={!saving} autoCapitalize="words" maxLength={255} />
        {[
          { label: 'Course / program', value: values.course, placeholder: 'Select course', onPress: onChooseCourse },
          { label: 'Year level', value: values.yearLevel, placeholder: 'Select year level', onPress: onChooseYearLevel },
        ].map(field => <View key={field.label} style={{ gap: 8 }}>
          <Text style={labelStyle}>{field.label}</Text>
          <TouchableOpacity onPress={field.onPress} disabled={saving} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={field.placeholder}
            accessibilityHint={field.value ? `Current selection: ${field.value}` : undefined} accessibilityState={{ disabled: saving }}
            style={[fieldStyle, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 22, color: field.value ? theme.foreground : theme.mutedForeground }}>{field.value || field.placeholder}</Text>
            <MaterialIcons name="expand-more" size={22} color={theme.navigationAccent} accessible={false} />
          </TouchableOpacity>
        </View>)}
      </StudentFormSection>

      <StudentFormSection step="03" title="Contact" description="How hirers can get in touch with you.">
        <ProfileField variant="student" {...inputNavigation('phone', 'detailedAddress')} label="Contact number" placeholder="09XX XXX XXXX" value={values.phone} onChangeText={value => onChange('phone', value)} editable={!saving} keyboardType="phone-pad" autoComplete="tel" />
        <View style={{ gap: 8 }}>
          <Text style={labelStyle}>Email address</Text>
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: theme.muted, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialIcons name="lock-outline" size={18} color={theme.mutedForeground} accessible={false} />
              <Text style={[tokens.type.label, { color: theme.mutedForeground }]}>Read only</Text>
            </View>
            <Text selectable style={[tokens.type.body, { fontSize: 14, lineHeight: 22, color: theme.foreground }]}>{values.email || 'No email registered'}</Text>
          </View>
        </View>
      </StudentFormSection>

      <StudentFormSection step="04" title="Location" description="Find work closer to home or school.">
        <View style={{ gap: 8 }}>
          <Text style={labelStyle}>Pinned location</Text>
          <TouchableOpacity onPress={onChooseLocation} disabled={saving} activeOpacity={0.75} accessibilityRole="button"
            accessibilityLabel={values.location ? 'Change pinned location' : 'Choose location on map'} accessibilityState={{ disabled: saving }}
            style={[fieldStyle, { gap: 16 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
              <MaterialIcons name="location-on" size={24} color={theme.navigationAccent} accessible={false} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 14, lineHeight: 22, color: theme.foreground }}>{values.location || 'Choose your location'}</Text>
                {!values.location && <Text style={[tokens.type.label, { color: theme.mutedForeground }]}>Pinamalayan, Oriental Mindoro</Text>}
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[tokens.type.action, { color: theme.primary }]}>{values.location ? 'Change map pin' : 'Open map'}</Text>
              <MaterialIcons name="arrow-forward" size={18} color={theme.navigationAccent} accessible={false} />
            </View>
          </TouchableOpacity>
        </View>
        <ProfileField variant="student" {...inputNavigation('detailedAddress')} label="Street address / landmark" placeholder="House number, street or nearby landmark" value={values.detailedAddress} onChangeText={value => onChange('detailedAddress', value)} editable={!saving} autoCapitalize="sentences" multiline numberOfLines={3} maxLength={500} />
      </StudentFormSection>
    </View>
  );
}
