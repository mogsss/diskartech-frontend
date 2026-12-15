import React, { useState } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useDarkMode } from '@/hooks/useDarkMode';
import { studentHomeTheme } from '@/constants/studentHomeTokens';
import { jobDetailsTokens as tokens } from '@/constants/jobDetailsTokens';
import { ExpandableDetailText } from './DetailDisclosure';

export default function JobDetailsHero({ title, category, companyName, logo, initials, verified, rate, rateLabel, rateUnit, hasRate, location, onDirectionsPress }: {
  title: string; category: string; companyName: string; logo: string | null; initials: string; verified: boolean;
  rate: string; rateLabel: string; rateUnit: string; hasRate: boolean; location: string;
  onDirectionsPress?: () => void;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentHomeTheme(colors, isDark);
  const [failedLogo, setFailedLogo] = useState(false);
  return <View style={{ marginHorizontal: -tokens.summary.overhang, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card, borderRadius: tokens.radius.card, borderCurve: 'continuous' }}>
    <View style={{ marginHorizontal: tokens.summary.padding, paddingTop: tokens.space.titlePanel, paddingBottom: tokens.summary.padding, borderBottomWidth: 1, borderBottomColor: theme.border, gap: tokens.space.gap }}>
      <Text accessibilityRole="header" style={[tokens.type.title, { color: theme.foreground }]}>{title}</Text>
      <View style={{ alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: theme.accentSurface, paddingHorizontal: tokens.space.gap, paddingVertical: tokens.space.tiny, borderRadius: tokens.radius.badge }}>
        <Text style={[tokens.summary.label, { color: tokens.summary.badgeForeground[isDark ? 'dark' : 'light'], fontWeight: '600' }]}>{category}</Text>
      </View>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.space.gap, marginHorizontal: tokens.summary.padding, paddingVertical: tokens.summary.padding, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <View style={{ width: tokens.summary.avatarSize, height: tokens.summary.avatarSize, borderRadius: tokens.radius.control, borderCurve: 'continuous', backgroundColor: theme.muted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {logo && !failedLogo ? <Image source={{ uri: logo }} style={{ width: '100%', height: '100%' }} onError={() => setFailedLogo(true)} /> : <Text style={[tokens.summary.employer, { color: theme.foreground }]}>{initials}</Text>}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[tokens.summary.label, { color: theme.mutedForeground, marginBottom: tokens.space.tiny }]}>Posted by</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.space.tiny }}>
          <Text style={[tokens.summary.employer, { color: theme.foreground, flexShrink: 1 }]}>{companyName}</Text>
          {verified && <MaterialIcons name="verified" size={16} color={theme.success} accessibilityLabel="Verified employer" />}
        </View>
      </View>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.small, marginHorizontal: tokens.summary.padding, paddingVertical: tokens.summary.padding }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.space.small }}>
        <MaterialIcons name="payments" size={18} color={theme.primary} accessible={false} />
        <Text style={[tokens.summary.action, { color: theme.mutedForeground }]}>{rateLabel}</Text>
      </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: tokens.space.small }}>
          <Text style={[hasRate ? tokens.type.rate : tokens.type.section, { color: theme.foreground }]}>{rate}</Text>
          {hasRate && <Text style={[tokens.summary.label, { color: theme.mutedForeground }]}>{rateUnit}</Text>}
        </View>
    </View>
    <View style={{ borderTopWidth: 1, borderTopColor: theme.border, marginHorizontal: tokens.summary.padding, paddingVertical: tokens.summary.padding, gap: tokens.space.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.small }}>
        <MaterialIcons name="location-on" size={18} color={theme.primary} accessible={false} />
        <View style={{ flex: 1, gap: tokens.space.tiny }}>
          <Text style={[tokens.summary.action, { color: theme.foreground }]}>Workplace</Text>
          <ExpandableDetailText text={location} lines={2} style={{ ...tokens.summary.label }} />
        </View>
      </View>
      {onDirectionsPress && <TouchableOpacity onPress={onDirectionsPress} accessibilityRole="button" accessibilityLabel="View workplace directions" activeOpacity={0.7}
        style={{ ...tokens.control, minHeight: tokens.summary.actionHeight, backgroundColor: theme.muted, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: tokens.space.small, paddingHorizontal: tokens.space.gap, paddingVertical: tokens.space.small }}>
        <MaterialIcons name="directions" size={17} color={theme.primary} accessible={false} />
        <Text style={[tokens.summary.action, { color: theme.primary }]}>View directions</Text>
      </TouchableOpacity>}
    </View>
  </View>;
}
