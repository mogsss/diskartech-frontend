import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useDarkMode } from '@/hooks/useDarkMode';
import { studentHomeTheme } from '@/constants/studentHomeTokens';
import { jobDetailsTokens as tokens } from '@/constants/jobDetailsTokens';

function DisclosureToggle({ expanded, onPress, moreLabel, lessLabel }: {
  expanded: boolean; onPress: () => void; moreLabel: string; lessLabel: string;
}) {
  const { colors } = useDarkMode();
  const chevronStyle = useAnimatedStyle((): ViewStyle => ({
    transform: [{ rotate: withTiming(expanded ? '180deg' : '0deg', {
      duration: tokens.motion.feedback,
      easing: Easing.bezier(...tokens.motion.easing),
      reduceMotion: ReduceMotion.System,
    }) }],
  }));
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={expanded ? lessLabel : moreLabel} accessibilityState={{ expanded }} aria-expanded={expanded} onPress={onPress} activeOpacity={0.7}
      style={{ ...tokens.control, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: tokens.space.small }}>
      <Text style={[tokens.type.action, { color: colors.primary }]}>{expanded ? lessLabel : moreLabel}</Text>
      <Animated.View accessible={false} aria-hidden style={chevronStyle}>
        <MaterialIcons name="expand-more" size={19} color={colors.primary} />
      </Animated.View>
    </TouchableOpacity>
  );
}

export function DetailDisclosure({ children, preview, enabled, forceOpen = false, moreLabel = 'Show more', lessLabel = 'Show less' }: {
  children: React.ReactNode; preview: React.ReactNode; enabled: boolean; forceOpen?: boolean; moreLabel?: string; lessLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const isExpanded = expanded || forceOpen;
  return <View>
    {!enabled || isExpanded ? children : preview}
    {enabled && !forceOpen && <DisclosureToggle expanded={isExpanded} onPress={() => setExpanded(!expanded)} moreLabel={moreLabel} lessLabel={lessLabel} />}
  </View>;
}

export function ExpandableDetailText({ text, lines = tokens.preview.lines, style }: {
  text: string; lines?: number; style?: TextStyle;
}) {
  const { colors, isDark } = useDarkMode();
  const theme = studentHomeTheme(colors, isDark);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const [fullHeight, setFullHeight] = useState(0);
  const [previewHeight, setPreviewHeight] = useState(0);
  const hasOverflow = overflows || (previewHeight > 0 && fullHeight > previewHeight + 1);
  const textStyle = [tokens.type.body, { color: theme.mutedForeground }, style];
  return <View>
    <View>
      {/* Measure the full copy at the current width and font scale; never guess by character count. */}
      <Text accessible={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"
        style={[...textStyle, { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 }]}
        onLayout={({ nativeEvent }) => setFullHeight(nativeEvent.layout.height)}
        onTextLayout={({ nativeEvent }) => setOverflows(nativeEvent.lines.length > lines)}>{text}</Text>
      <Text style={textStyle} numberOfLines={expanded ? undefined : lines}
        onLayout={({ nativeEvent }) => { if (!expanded) setPreviewHeight(nativeEvent.layout.height); }}>{text}</Text>
    </View>
    {hasOverflow && <DisclosureToggle expanded={expanded} onPress={() => setExpanded(!expanded)} moreLabel="Read more" lessLabel="Read less" />}
  </View>;
}
