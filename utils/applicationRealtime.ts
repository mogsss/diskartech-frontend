import api from '@/api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Pusher from 'pusher-js/react-native';

export type ApplicationChange = { application_id: number; job_id: number };
export const applicationRealtimeEnabled = process.env.EXPO_PUBLIC_APPLICATION_REALTIME_ENABLED !== 'false';

/** One subscription per focused screen; cleanup closes its connection. */
export function subscribeApplicationChanges(
  onChange: (change: ApplicationChange) => void,
  onConnection: (ready: boolean) => void,
): () => void {
  let disposed = false;
  let client: Pusher | undefined;
  let ready = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const setReady = (next: boolean) => {
    if (!disposed && ready !== next) { ready = next; onConnection(next); }
  };
  const start = async () => {
    const [[, token], [, rawUser]] = await AsyncStorage.multiGet(['userToken', 'userData']);
    const user = rawUser ? JSON.parse(rawUser) : null;
    if (disposed || !applicationRealtimeEnabled || !token || !user || !Number.isInteger(Number(user.id)) || Number(user.id) <= 0) return;
    const localKey = process.env.EXPO_PUBLIC_REVERB_APP_KEY;
    const localHost = process.env.EXPO_PUBLIC_REVERB_HOST;
    const config = localKey && localHost ? {
      enabled: true, key: localKey, host: localHost,
      tls: process.env.EXPO_PUBLIC_REVERB_TLS !== 'false',
      port: Number(process.env.EXPO_PUBLIC_REVERB_PORT || '443'),
      path: process.env.EXPO_PUBLIC_REVERB_PATH || '',
    } : (await api.get('/realtime/config', { timeout: 10000 })).data;
    if (disposed || !config?.enabled || !config.key || !config.host) return;
    const key = String(config.key);
    const host = String(config.host);
    const userId = Number(user.id);
    const stillCurrent = async () => {
      const [[, currentToken], [, currentUser]] = await AsyncStorage.multiGet(['userToken', 'userData']);
      return !disposed && currentToken === token && Number(currentUser ? JSON.parse(currentUser).id : 0) === userId;
    };
    if (!await stillCurrent()) return;
    const tls = Boolean(config.tls);
    const port = Number(config.port || (tls ? 443 : 80));
    client = new Pusher(key, {
      cluster: 'mt1', wsHost: host, wsPort: port, wssPort: port, forceTLS: tls, wsPath: config.path || '',
      enabledTransports: ['ws', 'wss'], disableStats: true,
      channelAuthorization: {
        customHandler: async (params, callback) => {
          try {
            if (!await stillCurrent()) { client?.disconnect(); throw new Error('Session changed.'); }
            const response = await api.post('/broadcasting/auth', {
              socket_id: params.socketId, channel_name: params.channelName,
            }, { timeout: 10000 });
            if (await stillCurrent()) callback(null, response.data);
            else { client?.disconnect(); callback(new Error('Session changed.'), null); }
          } catch { callback(new Error('Realtime authentication unavailable.'), null); }
        },
      },
    });
    client.connection.bind('state_change', ({ current }: { current: string }) => {
      if (current !== 'connected') setReady(false);
    });
    const channel = client.subscribe(`private-application-updates.${userId}`);
    channel.bind('pusher:subscription_succeeded', () => {
      if (retry) clearTimeout(retry);
      retry = undefined;
      setReady(true);
    });
    channel.bind('pusher:subscription_error', () => {
      setReady(false);
      if (retry) clearTimeout(retry);
      retry = setTimeout(() => {
        if (!disposed) { client?.disconnect(); client?.connect(); }
      }, 15000);
    });
    channel.bind('application.changed', (change: ApplicationChange) => {
      if (!Number.isInteger(change?.application_id) || !Number.isInteger(change?.job_id)) return;
      void stillCurrent().then(current => {
        if (current) onChange(change);
        else { setReady(false); client?.disconnect(); }
      }).catch(() => { setReady(false); client?.disconnect(); });
    });
  };
  const attempt = () => { void start().catch(() => {
    setReady(false);
    if (!disposed) retry = setTimeout(attempt, 15000);
  }); };
  attempt();
  return () => { disposed = true; if (retry) clearTimeout(retry); client?.disconnect(); };
}
