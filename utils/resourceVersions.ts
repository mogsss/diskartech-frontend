import api from '@/api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ResourceTopic } from './applicationRealtime';

export type ResourceVersions = { enabled: boolean; versions: Record<ResourceTopic, string> };
let pending: { token: string; request: Promise<ResourceVersions | undefined> } | undefined;

/** Share an in-flight check between screens without caching a later change away. */
export async function readResourceVersions(): Promise<ResourceVersions | undefined> {
  const token = await AsyncStorage.getItem('userToken');
  if (!token) return;
  if (pending?.token === token) return pending.request;
  const request = (async () => {
    const response = await api.get('/realtime/versions', { timeout: 10000 });
    if (await AsyncStorage.getItem('userToken') !== token) return;
    return response.data as ResourceVersions;
  })();
  const current = { token, request };
  pending = current;
  try { return await request; }
  finally { if (pending === current) pending = undefined; }
}
