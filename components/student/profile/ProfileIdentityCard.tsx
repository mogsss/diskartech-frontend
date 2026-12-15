import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Avatar from '@/components/ui/Avatar';
import { Colors } from '@/constants/colors';

export default function ProfileIdentityCard({ name, email, avatar, location, school, verified, rejected, rating, reviewCount, photoBusy, onPhoto, onEdit, onVerification }: {
  name: string; email: string; avatar: string | null; location?: string; school?: string;
  verified: boolean; rejected: boolean; rating: number; reviewCount: number;
  photoBusy: boolean; onPhoto: () => void; onEdit: () => void; onVerification: () => void;
}) {
  const cardColor = Colors.primary;
  return (
    <View style={styles.wrapper}>
      <View style={[styles.card, { backgroundColor: cardColor }]}>
        <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
          <Image source={require('../../../assets/images/diskartech-watermark.png')} resizeMode="contain" accessible={false}
            style={styles.watermark} />
        </View>

        <View style={styles.identity}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change profile photo" disabled={photoBusy}
            accessibilityState={{ disabled: photoBusy, busy: photoBusy }} onPress={onPhoto} activeOpacity={0.75}
            style={[styles.photo, { opacity: photoBusy ? 0.5 : 1 }]}>
            <Avatar uri={avatar} name={name} size={60} borderRadius={16} fallbackBackgroundColor="#FFF0F1"
              fallbackTextColor="#A51F2C" initialsStyle={{ fontSize: 23, fontWeight: '600' }} />
            <View pointerEvents="none" style={[styles.camera, { borderColor: cardColor }]}>
              <MaterialIcons name="photo-camera" size={13} color="#FFFFFF" accessible={false} />
            </View>
          </TouchableOpacity>
          <View style={styles.nameBlock}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="View account verification status" onPress={onVerification}
              accessibilityHint={verified ? 'Verified account' : rejected ? 'Verification needs an update' : 'Account is not verified'}
              activeOpacity={0.75} style={styles.nameButton}>
              <Text accessibilityRole="header" style={styles.name}><Text>{name}</Text>{' '}
                <MaterialIcons name={verified ? 'verified' : rejected ? 'error-outline' : 'shield'} size={22}
                  color={verified ? '#72F5AD' : '#FFFFFF'} accessible={false} />
              </Text>
            </TouchableOpacity>
            {!!school && <Text style={styles.school}>{school}</Text>}
          </View>
        </View>

        <View style={styles.contacts}>
          {!!email && <View style={styles.contactRow}>
            <MaterialIcons name="mail-outline" size={15} color="#FFE1E5" accessible={false} />
            <Text style={styles.contactText}>{email}</Text>
          </View>}
          {!!location && <View style={styles.contactRow}>
            <MaterialIcons name="location-on" size={15} color="#FFE1E5" accessible={false} style={{ marginTop: 1 }} />
            <Text style={styles.contactText}>{location}</Text>
          </View>}
        </View>

        <View style={styles.reputation}>
          <MaterialIcons name={reviewCount ? 'star' : 'star-outline'} size={17} color="#FFE395" accessible={false} />
          {reviewCount > 0 && <Text style={styles.rating}>{rating.toFixed(1)}</Text>}
          <Text style={styles.reviewCount}>{reviewCount ? `(${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'})` : 'No reviews yet'}</Text>
        </View>
      </View>

      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit profile" onPress={onEdit} activeOpacity={0.8}
        style={[styles.edit, { backgroundColor: Colors.primary }]}>
        <MaterialIcons name="edit" size={18} color="#FFFFFF" accessible={false} />
        <Text style={styles.editText}>Edit profile</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 24 },
  card: { borderRadius: 22, borderCurve: 'continuous', padding: 18, overflow: 'hidden', borderWidth: 1, borderColor: Colors.primary },
  watermark: { position: 'absolute', width: 216, height: 216, right: -40, bottom: -34, opacity: 0.09, tintColor: '#FFFFFF' },
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  photo: { padding: 2, borderRadius: 18, borderWidth: 1, borderColor: '#EBA9B1' },
  camera: { position: 'absolute', right: -5, bottom: -5, width: 25, height: 25, borderWidth: 2, borderRadius: 13, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  nameBlock: { flex: 1, minWidth: 0 },
  nameButton: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  name: { flexShrink: 1, fontSize: 21, lineHeight: 28, letterSpacing: -0.4, fontWeight: '700', color: '#FFFFFF' },
  school: { fontSize: 12, lineHeight: 19, color: '#FFE1E5', marginTop: 4 },
  contacts: { gap: 8, marginTop: 22 },
  contactRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  contactText: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 19, color: '#FFFFFF' },
  reputation: { flexDirection: 'row', alignItems: 'center', gap: 4, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)', paddingTop: 12, marginTop: 16 },
  rating: { color: '#FFFFFF', fontSize: 12, lineHeight: 19, fontWeight: '600' },
  reviewCount: { color: '#FFE1E5', fontSize: 12, lineHeight: 19 },
  edit: { minHeight: 48, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 13, marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  editText: { fontSize: 14, lineHeight: 22, fontWeight: '600', color: '#FFFFFF' },
});
