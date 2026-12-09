import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';

export type NearbyCoordinates = { latitude: number; longitude: number };
export type NearbyOrigin = { revision: number; coordinates: NearbyCoordinates | null };

/** Foreground, one-shot GPS selected by the user. Coordinates stay in memory only. */
export function useNearbyLocation() {
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<'profile' | 'phone'>('profile');
  const [message, setMessage] = useState('Using your saved profile location.');
  const [needsSettings, setNeedsSettings] = useState(false);
  const mounted = useRef(true);
  const attempted = useRef(false);
  const pending = useRef(false);
  const origin = useRef<NearbyOrigin>({ revision: 0, coordinates: null });
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; origin.current = { revision: origin.current.revision + 1, coordinates: null }; };
  }, []);
  const getOrigin = useCallback(() => origin.current, []);
  const hasAttempted = useCallback(() => attempted.current, []);
  const useProfileLocation = useCallback(() => {
    attempted.current = true;
    origin.current = { revision: origin.current.revision + 1, coordinates: null };
    if (mounted.current) { setSource('profile'); setBusy(false); setNeedsSettings(false); setMessage('Using your saved profile location.'); }
  }, []);
  const requestPhoneLocation = useCallback(async (): Promise<boolean> => {
    if (pending.current || !mounted.current) return false;
    pending.current = true; attempted.current = true;
    const revision = origin.current.revision + 1;
    origin.current = { ...origin.current, revision };
    const current = () => mounted.current && origin.current.revision === revision;
    const fallback = (text: string, settings = false) => {
      if (!current()) return false;
      origin.current = { revision: revision + 1, coordinates: null };
      setSource('profile'); setNeedsSettings(settings); setMessage(text); setBusy(false);
      return true;
    };
    setBusy(true); setNeedsSettings(false); setMessage('Getting your current phone location...');
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!current()) return false;
      if (!permission.granted && permission.canAskAgain) permission = await Location.requestForegroundPermissionsAsync();
      if (!current()) return false;
      if (!permission.granted) return fallback('Location permission is off. Using your saved profile location.', !permission.canAskAgain);
      if (!await Location.hasServicesEnabledAsync()) return fallback('Phone location is turned off. Using your saved profile location.');
      if (!current()) return false;
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Location timed out.')), 15000); }),
      ]);
      if (!current()) return false;
      const { latitude, longitude } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Invalid location.');
      origin.current = { revision: revision + 1, coordinates: { latitude, longitude } };
      setSource('phone'); setMessage('Using your latest phone location check.'); setBusy(false);
      return true;
    } catch { return fallback('Could not get your phone location. Using your saved profile location.'); }
    finally {
      if (timeout) clearTimeout(timeout);
      pending.current = false;
      if (current()) setBusy(false);
    }
  }, []);
  return { busy, source, message, needsSettings, getOrigin, hasAttempted, useProfileLocation, requestPhoneLocation };
}
