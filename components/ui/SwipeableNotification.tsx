import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Colors } from '@/constants/colors';

export default function SwipeableNotification({ children, title, disabled, resetKey, onDelete, onOpen, onDispose }: {
  children: React.ReactNode;
  title: string;
  disabled: boolean;
  resetKey: string;
  onDelete: () => void;
  onOpen: (row: SwipeableMethods) => void;
  onDispose: (row: SwipeableMethods) => void;
}) {
  const row = useRef<SwipeableMethods>(null);
  useEffect(() => { row.current?.reset(); }, [disabled, resetKey]);
  useEffect(() => {
    const instance = row.current;
    return () => { if (instance) onDispose(instance); };
  }, [onDispose]);

  return <View style={styles.container}>
    <Swipeable ref={row} enabled={!disabled} friction={1} rightThreshold={44}
      dragOffsetFromRightEdge={20} dragOffsetFromLeftEdge={20}
      overshootRight={false} overshootLeft={false} enableTrackpadTwoFingerGesture
      animationOptions={{ damping: 30, stiffness: 300, overshootClamping: true }}
      onSwipeableOpenStartDrag={() => { if (row.current) onOpen(row.current); }}
      renderRightActions={() => <TouchableOpacity accessibilityRole="button"
        accessibilityLabel={`Delete notification: ${title}`}
        accessibilityHint="Opens a confirmation before removing this notification."
        accessibilityState={{ disabled }} disabled={disabled} activeOpacity={0.75}
        onPress={() => { if (disabled) return; row.current?.close(); onDelete(); }} style={styles.delete}>
        <MaterialIcons name="delete-outline" size={25} color="#FFFFFF" accessible={false} />
        <Text style={styles.label}>Delete</Text>
      </TouchableOpacity>}>
      {children}
    </Swipeable>
  </View>;
}

const styles = StyleSheet.create({
  container: { borderRadius: 16, overflow: 'hidden', marginBottom: 8, backgroundColor: Colors.primary },
  delete: { width: 88, minHeight: 96, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8, backgroundColor: Colors.primary },
  label: { fontSize: 12, lineHeight: 18, fontWeight: '600', color: '#FFFFFF' },
});
