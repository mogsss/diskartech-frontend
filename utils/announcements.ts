import api from '@/api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { subscribeResourceChanges } from './applicationRealtime';
import type { NotificationFeedItem } from './notificationFeed';

type Snapshot = { items: NotificationFeedItem[]; error: boolean };
type Store = { snapshot: Snapshot; listeners: Set<(snapshot: Snapshot) => void>; stop: () => void; refresh: () => void };
const stores = new Map<string, Store>();

/** One feed per signed-in user. HTTP runs on entry, socket events, reconnect, or foreground. */
export function subscribeAnnouncements(userId: string, listener: (snapshot: Snapshot) => void): () => void {
  let store = stores.get(userId);
  if (!store) {
    store = { snapshot: { items: [], error: false }, listeners: new Set(), stop: () => {}, refresh: () => {} };
    stores.set(userId, store);
    const current = store;
    let stopped = false, busy = false, pending = false;
    let unsubscribe: (() => void) | undefined;
    const notify = () => current.listeners.forEach(callback => callback(current.snapshot));
    const refresh = async () => {
      if (stopped) return;
      if (busy) { pending = true; return; }
      busy = true;
      try {
        const raw = await AsyncStorage.getItem('userData');
        if (String(raw ? JSON.parse(raw).id : '') !== userId) return;
        const response = await api.get('/announcements');
        if (stopped) return;
        const latest = await AsyncStorage.getItem('userData');
        if (String(latest ? JSON.parse(latest).id : '') !== userId) return;
        current.snapshot = { items: Array.isArray(response.data?.announcements) ? response.data.announcements : [], error: false };
        notify();
      } catch {
        if (!stopped) { current.snapshot = { ...current.snapshot, error: true }; notify(); }
      } finally {
        busy = false;
        if (pending && !stopped) { pending = false; void refresh(); }
      }
    };
    const connect = () => {
      unsubscribe?.();
      unsubscribe = subscribeResourceChanges(change => {
        if (change.topic === 'announcements') void refresh();
      }, ready => { if (ready) void refresh(); });
    };
    current.refresh = () => { void refresh(); };
    if (AppState.currentState === 'active' || AppState.currentState === null) connect();
    void refresh();
    const lifecycle = AppState.addEventListener('change', state => {
      if (state === 'active') { connect(); void refresh(); }
      else { unsubscribe?.(); unsubscribe = undefined; }
    });
    current.stop = () => { stopped = true; pending = false; unsubscribe?.(); lifecycle.remove(); };
  }
  const current = store;
  current.listeners.add(listener); listener(current.snapshot);
  return () => {
    current.listeners.delete(listener);
    if (!current.listeners.size) { current.stop(); stores.delete(userId); }
  };
}

export function refreshAnnouncements(userId: string) { stores.get(userId)?.refresh(); }
