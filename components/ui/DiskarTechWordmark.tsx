import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useDarkMode } from '@/hooks/useDarkMode';

export default function DiskarTechWordmark() {
  const { colors } = useDarkMode();
  return <View accessible accessibilityRole="text" accessibilityLabel="DiskarTech" style={styles.wordmark}>
    <View style={styles.logoFrame} accessible={false}>
      <Image source={require('../../assets/images/diskartech-watermark.png')} resizeMode="contain" accessible={false}
        style={[styles.logo, { tintColor: colors.primary }]} />
    </View>
    <Text accessible={false} style={[styles.text, { color: colors.primary }]}>iskarTech.</Text>
  </View>;
}

const styles = StyleSheet.create({
  wordmark: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  logoFrame: { width: 26, height: 24, overflow: 'hidden', marginRight: 1 },
  logo: { position: 'absolute', width: 39, height: 39, left: -5.5, top: -8 },
  text: { fontFamily: 'Poppins-Bold', fontSize: 20, letterSpacing: -0.4 },
});
