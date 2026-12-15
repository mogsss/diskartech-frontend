import React, { useEffect, useRef } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useDarkMode } from '@/hooks/useDarkMode';
import { messagesTheme, messagesTokens as tokens } from '@/constants/messagesTokens';

export default function SwipeableConversation({ children, name, disabled, resetKey, onDelete, onOpen, onDispose }: {
  children: React.ReactNode; name: string; disabled: boolean; resetKey: string;
  onDelete: () => void; onOpen: (row: SwipeableMethods) => void; onDispose: (row: SwipeableMethods) => void;
}) {
  const row = useRef<SwipeableMethods>(null);
  const { colors, isDark } = useDarkMode();
  const theme = messagesTheme(colors, isDark);
  useEffect(() => { row.current?.reset(); }, [disabled, resetKey]);
  useEffect(() => {
    const instance = row.current;
    return () => { if (instance) onDispose(instance); };
  }, [onDispose]);

  return <Swipeable ref={row} enabled={!disabled} friction={1} rightThreshold={44}
    dragOffsetFromRightEdge={20} dragOffsetFromLeftEdge={20} overshootRight={false} overshootLeft={false}
    enableTrackpadTwoFingerGesture animationOptions={{ damping: 30, stiffness: 300, overshootClamping: true }}
    onSwipeableOpenStartDrag={() => { if (row.current) onOpen(row.current); }}
    renderRightActions={() => <TouchableOpacity onPress={() => { if (disabled) return; row.current?.close(); onDelete(); }}
      disabled={disabled} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Delete conversation with ${name}`}
      accessibilityHint="Opens a confirmation. Deletes this conversation for you only." accessibilityState={{ disabled }}
      style={{ width: 88, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8, backgroundColor: theme.button }}>
      <MaterialIcons name="delete-outline" size={24} color={theme.onButton} accessible={false} />
      <Text style={[tokens.type.action, { color: theme.onButton }]}>Delete</Text>
    </TouchableOpacity>}>
    {children}
  </Swipeable>;
}
