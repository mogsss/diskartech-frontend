import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useDarkMode } from '@/hooks/useDarkMode';
import { Colors } from '@/constants/colors';

interface NotificationCardProps {
  notification: {
    type?: string;
    title?: string;
    message?: React.ReactNode;
    timestamp?: string;
    read?: boolean;
  };
  onPress: () => void;
  onLongPress?: () => void;
  onDelete?: () => void;
  selectionMode?: boolean;
  selected?: boolean;
  disabled?: boolean;
}

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];
const typeConfig: Record<string, { icon: IconName; label: string }> = {
  new_job: { icon: 'work-outline', label: 'Job alert' },
  job_recommendation: { icon: 'work-outline', label: 'Job recommendation' },
  application_accepted: { icon: 'check-circle-outline', label: 'Application' },
  interview_reminder: { icon: 'event-available', label: 'Interview' },
  message: { icon: 'chat-bubble-outline', label: 'Message' },
  verification: { icon: 'verified-user', label: 'Verification' },
  application: { icon: 'assignment-ind', label: 'Application' },
  application_status: { icon: 'assignment', label: 'Application update' },
  general: { icon: 'notifications-none', label: 'Update' },
};

export default function NotificationCard({ notification, onPress, onLongPress, onDelete, selectionMode = false, selected = false, disabled = false }: NotificationCardProps) {
  const { colors, isDark } = useDarkMode();
  const title = notification.title || 'Notification';
  const normalizedTitle = title.toLowerCase();
  let config = typeConfig[notification.type || 'general'] || typeConfig.general;
  let iconColor = Colors.primary;
  if (notification.type === 'verification') {
    if (normalizedTitle.includes('verified')) {
      config = { icon: 'verified', label: 'Verification' };
      iconColor = isDark ? '#4ADE80' : '#16A34A';
    } else if (normalizedTitle.includes('rejected')) {
      config = { icon: 'error-outline', label: 'Verification' };
      iconColor = isDark ? '#F87171' : '#DC2626';
    } else if (normalizedTitle.includes('pending') || normalizedTitle.includes('review')) {
      config = { icon: 'hourglass-empty', label: 'Verification' };
      iconColor = isDark ? '#FBBF24' : '#B45309';
    }
  } else if (notification.type !== 'message' && normalizedTitle.includes('interview')) {
    config = { icon: 'event-available', label: 'Interview' };
  }
  if (notification.type === 'announcement') config = { icon: 'campaign', label: 'Announcement' };
  const unread = !notification.read;
  const hasDestination = ['announcement', 'message', 'new_job', 'application', 'application_status', 'verification'].includes(notification.type || '');

  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      disabled={disabled}
      activeOpacity={0.72}
      accessibilityRole={selectionMode ? 'checkbox' : 'button'}
      accessibilityState={selectionMode ? { checked: selected, disabled } : { disabled }}
      accessibilityLabel={title + (unread ? ', unread' : '') + ', ' + (notification.timestamp || 'Recent')}
      accessibilityHint={selectionMode ? 'Tap to change selection.' : 'Swipe left to delete, or long press to select.'}
      accessibilityActions={!selectionMode && !disabled ? [
        ...(onLongPress ? [{ name: 'select', label: 'Select notification' }] : []),
        ...(onDelete ? [{ name: 'delete', label: 'Delete notification' }] : []),
      ] : undefined}
      onAccessibilityAction={event => {
        if (disabled) return;
        if (event.nativeEvent.actionName === 'select') onLongPress?.();
        if (event.nativeEvent.actionName === 'delete') onDelete?.();
      }}
      style={[styles.row, {
        backgroundColor: selected ? (isDark ? '#3A2630' : '#FFF0F1') : colors.surface,
        borderColor: selected ? Colors.primary : colors.border,
        opacity: disabled ? 0.55 : 1,
      }]}
    >
      <View style={styles.icon}>
        <MaterialIcons name={selectionMode ? selected ? 'check-box' : 'check-box-outline-blank' : config.icon} size={24} color={selectionMode ? selected ? Colors.primary : colors.textSecondary : iconColor} accessible={false} />
      </View>
      <View style={styles.content}>
        <View style={styles.meta}>
          <Text style={[styles.category, { color: colors.textSecondary }]}>{config.label}</Text>
          <Text style={[styles.time, { color: colors.textSecondary }]}>{notification.timestamp || 'Recent'}</Text>
        </View>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text, fontWeight: unread ? '700' : '500' }]} numberOfLines={2}>{title}</Text>
          {unread && <View accessibilityElementsHidden style={[styles.dot, { backgroundColor: Colors.primary }]} />}
        </View>
        <Text style={[styles.message, { color: colors.textSecondary }]} numberOfLines={3}>
          {notification.message}
        </Text>
      </View>
      {hasDestination && !selectionMode && <MaterialIcons name="chevron-right" size={18} color={colors.textSecondary} style={styles.chevron} accessible={false} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12, paddingVertical: 16, borderWidth: 1, borderRadius: 16, minHeight: 96 },
  icon: { width: 32, minHeight: 28, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  content: { flex: 1, minWidth: 0 },
  meta: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6, flexWrap: 'wrap' },
  category: { flexGrow: 1, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  time: { fontSize: 11, lineHeight: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 14, lineHeight: 21 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  message: { marginTop: 4, fontSize: 13, lineHeight: 20 },
  chevron: { alignSelf: 'center', marginLeft: -4 },
});
