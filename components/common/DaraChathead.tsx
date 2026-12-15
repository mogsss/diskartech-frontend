import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Image, Keyboard, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clampDara, daraBounds, DARA_COLOR, DARA_IDLE_MS, DARA_IDLE_OPACITY, DARA_SIZE, snapDara } from '@/utils/daraChathead';

export default function DaraChathead({ visible, onOpen }: { visible: boolean; onOpen: () => void }) {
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
      <Animated.View {...pan.panHandlers} style={{
        position: 'absolute', left: 0, top: 0, transform: position.getTranslateTransform(), opacity,
        width: DARA_SIZE, height: DARA_SIZE,
      }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chat with DARA"
          accessibilityHint="Opens AI support. Drag the bubble to move it."
          onPressIn={() => { suppressTap.current = false; wake(); }}
          onPressOut={rest}
          onPress={() => { if (!dragging.current && !suppressTap.current) { wake(); onOpen(); } }}
          style={{
            flex: 1, alignItems: 'center', justifyContent: 'center',
          }}
        >
          <View accessible={false} style={styles.mark}>
            <View style={styles.logoFrame}>
              <Image source={require('../../assets/images/diskartech-watermark.png')} resizeMode="contain" accessible={false} style={styles.logo} />
            </View>
            <View style={styles.messageTail} />
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: 50, height: 48 },
  logoFrame: { width: 50, height: 42, overflow: 'hidden' },
  logo: { position: 'absolute', width: 74, height: 74, left: -11, top: -16, tintColor: DARA_COLOR },
  messageTail: { position: 'absolute', left: 31, top: 34, width: 0, height: 0, borderTopWidth: 13, borderLeftWidth: 12, borderTopColor: DARA_COLOR, borderLeftColor: 'transparent' },
});
