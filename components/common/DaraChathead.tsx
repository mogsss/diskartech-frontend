import { MaterialIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Keyboard, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDarkMode } from '@/hooks/useDarkMode';
import { clampDara, daraBounds, DARA_COLOR, DARA_IDLE_MS, DARA_IDLE_OPACITY, DARA_SIZE, snapDara } from '@/utils/daraChathead';

export default function DaraChathead({ visible, onOpen }: { visible: boolean; onOpen: () => void }) {
  const { colors } = useDarkMode();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bounds = useMemo(() => daraBounds(width, height, insets), [width, height, insets]);
  const initial = { x: bounds.right, y: bounds.bottom };
  const point = useRef(initial);
  const preferredY = useRef(initial.y);
  const origin = useRef(initial);
  const edge = useRef<'left' | 'right'>('right');
  const [position] = useState(() => new Animated.ValueXY(initial));
  const [opacity] = useState(() => new Animated.Value(1));
  const [keyboardVisible, setKeyboardVisible] = useState(Keyboard.isVisible());
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dragging = useRef(false);
  const suppressTap = useRef(false);
  const shown = visible && !keyboardVisible && foreground;

  const clearIdle = useCallback(() => { clearTimeout(idleTimer.current); idleTimer.current = undefined; }, []);
  const wake = useCallback(() => {
    clearIdle(); opacity.stopAnimation();
    // Position is JS-driven by PanResponder. Keep this entire style graph JS-driven:
    // native opacity would also promote position, making the docking spring throw.
    Animated.timing(opacity, { toValue: 1, duration: 120, useNativeDriver: false, isInteraction: false }).start();
  }, [clearIdle, opacity]);
  const rest = useCallback(() => {
    clearIdle();
    idleTimer.current = setTimeout(() => {
      if (!dragging.current) Animated.timing(opacity, { toValue: DARA_IDLE_OPACITY, duration: 300, useNativeDriver: false, isInteraction: false }).start();
    }, DARA_IDLE_MS);
  }, [clearIdle, opacity]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    const lifecycle = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { show.remove(); hide.remove(); lifecycle.remove(); };
  }, []);

  useEffect(() => {
    position.stopAnimation();
    const next = clampDara({ x: edge.current === 'right' ? bounds.right : bounds.left, y: preferredY.current }, bounds);
    point.current = next; position.setValue(next);
  }, [bounds, position]);

  useEffect(() => {
    if (shown) { wake(); rest(); }
    else { clearIdle(); opacity.stopAnimation(); dragging.current = false; }
    return clearIdle;
  }, [shown, wake, rest, clearIdle, opacity]);

  useEffect(() => () => { position.stopAnimation(); opacity.stopAnimation(); }, [position, opacity]);

  const dock = useCallback(() => {
    const next = snapDara(point.current, bounds);
    edge.current = next.x === bounds.left ? 'left' : 'right';
    point.current = next; preferredY.current = next.y;
    Animated.spring(position, { toValue: next, tension: 80, friction: 12, useNativeDriver: false }).start();
    dragging.current = false; rest();
  }, [bounds, position, rest]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponderCapture: (_event, gesture) => gesture.numberActiveTouches === 1 && (Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6),
    onPanResponderGrant: () => {
      dragging.current = true; suppressTap.current = true; wake();
      position.stopAnimation(actual => { point.current = actual; origin.current = actual; });
    },
    onPanResponderMove: (_event, gesture) => {
      const next = clampDara({ x: origin.current.x + gesture.dx, y: origin.current.y + gesture.dy }, bounds);
      point.current = next; preferredY.current = next.y; position.setValue(next);
    },
    onPanResponderRelease: dock,
    onPanResponderTerminate: dock,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [bounds, dock, position, wake]);

  if (!shown) return null;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFillObject, { zIndex: 40 }]}>
      <Animated.View {...pan.panHandlers} style={{ position: 'absolute', left: 0, top: 0, transform: position.getTranslateTransform(), opacity, width: DARA_SIZE, height: DARA_SIZE }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chat with DARA"
          accessibilityHint="Opens AI support. Drag the bubble to move it."
          onPressIn={() => { suppressTap.current = false; wake(); }}
          onPressOut={rest}
          onPress={() => { if (!dragging.current && !suppressTap.current) { wake(); onOpen(); } }}
          style={({ pressed }) => ({
            flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: DARA_SIZE / 2,
            backgroundColor: DARA_COLOR, borderWidth: 2, borderColor: colors.surface,
            shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 5, elevation: 7,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          })}
        >
          <MaterialIcons name="smart-toy" size={30} color="#FFFFFF" accessible={false} />
          <Text style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14, fontWeight: '700', letterSpacing: 0.7 }}>DARA</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
