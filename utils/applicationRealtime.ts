import api from '@/api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as PusherNative from 'pusher-js/react-native';

// The React Native bundle exports { Pusher } in 8.6, despite its default-export typings.
const Pusher = (PusherNative as { Pusher?: typeof PusherNative.default }).Pusher ?? PusherNative.default;

export type ResourceTopic = 'applications' | 'jobs' | 'profile' | 'announcements' | 'reports';
export type ResourceChange = { topic: ResourceTopic; application_id?: number; job_id?: number };
export type ApplicationChange = { application_id: number; job_id: number };
export const applicationRealtimeEnabled = process.env.EXPO_PUBLIC_APPLICATION_REALTIME_ENABLED !== 'false';
type Session = { token: string; userId: number; role: string; key: string };
type Listener = { sessionKey?: string; disposed: boolean; onChange: (change: ResourceChange) => void; onConnection: (ready: boolean) => void };
type Hub = { session: Session; client?: PusherNative.default; ready: boolean; disposed: boolean; retry?: ReturnType<typeof setTimeout>; failures: number };
const listeners = new Set<Listener>();
let hub: Hub | undefined;

async function readSession(): Promise<Session | undefined> {
  const [[, token], [, raw]] = await AsyncStorage.multiGet(['userToken', 'userData']);
  const user = raw ? JSON.parse(raw) : null;
  const userId = Number(user?.id);
  if (!token || !Number.isInteger(userId) || userId <= 0) return;
  return { token, userId, role: String(user.role || ''), key: `${userId}:${token}` };
}
const eligible = (listener: Listener, current: Hub) => !listener.disposed && listener.sessionKey === current.session.key;
function status(current: Hub, ready: boolean) {
  if (current.disposed || current.ready === ready) return;
  current.ready = ready;
  for (const listener of listeners) if (eligible(listener, current)) listener.onConnection(ready);
}
function close(current: Hub) {
  if (current.disposed) return;
  status(current, false);
  current.disposed = true;
  if (current.retry) clearTimeout(current.retry);
  current.client?.disconnect();
  if (hub === current) hub = undefined;
}
async function stillCurrent(current: Hub) {
  const session = await readSession();
  return !current.disposed && hub === current && session?.key === current.session.key;
}
function retry(current: Hub, action: () => void) {
  if (current.disposed) return;
  if (current.retry) clearTimeout(current.retry);
  // Backoff plus jitter avoids reconnecting every client simultaneously after an outage.
  const delay = Math.min(60000, 5000 * 2 ** Math.min(current.failures++, 4)) + Math.floor(Math.random() * 1000);
  current.retry = setTimeout(() => { if (!current.disposed) action(); }, delay);
}
async function emit(current: Hub, change: ResourceChange) {
  if (!await stillCurrent(current)) { close(current); return; }
  for (const listener of listeners) if (eligible(listener, current)) listener.onChange(change);
}
async function start(current: Hub): Promise<void> {
  if (!await stillCurrent(current)) { close(current); return; }
  const localKey = process.env.EXPO_PUBLIC_REVERB_APP_KEY;
  const localHost = process.env.EXPO_PUBLIC_REVERB_HOST;
  const config = localKey && localHost ? {
    enabled: true, key: localKey, host: localHost,
    tls: process.env.EXPO_PUBLIC_REVERB_TLS !== 'false',
    port: Number(process.env.EXPO_PUBLIC_REVERB_PORT || '443'),
    path: process.env.EXPO_PUBLIC_REVERB_PATH || '', topics: ['applications', 'jobs', 'profile', 'announcements', 'reports'],
  } : (await api.get('/realtime/config', { timeout: 10000 })).data;
  if (!await stillCurrent(current)) { close(current); return; }
  if (!config?.enabled || !config.key || !config.host) return;
  const client = new Pusher(String(config.key), {
    cluster: 'mt1', wsHost: String(config.host), wsPort: Number(config.port || 443),
    wssPort: Number(config.port || 443), forceTLS: Boolean(config.tls), wsPath: config.path || '',
    enabledTransports: ['ws', 'wss'], disableStats: true,
    channelAuthorization: { customHandler: async (params, callback) => {
      try {
        if (!await stillCurrent(current)) { close(current); throw new Error('Session changed.'); }
        const response = await api.post('/broadcasting/auth', { socket_id: params.socketId, channel_name: params.channelName }, { timeout: 10000 });
        if (await stillCurrent(current)) callback(null, response.data);
        else { close(current); callback(new Error('Session changed.'), null); }
      } catch { callback(new Error('Realtime authentication unavailable.'), null); }
    } },
  });
  current.client = client;
  let userReady = false;
  const feedRequired = current.session.role === 'student' && config.topics?.includes('jobs');
  let feedReady = !feedRequired;
  const announcementsRequired = config.topics?.includes('announcements');
  let announcementsReady = !announcementsRequired;
  client.connection.bind('state_change', ({ current: state }: { current: string }) => {
    if (state !== 'connected') {
      userReady = false; feedReady = !feedRequired; announcementsReady = !announcementsRequired;
      status(current, false);
    }
  });
  const updateReady = () => {
    const ready = userReady && feedReady && announcementsReady;
    if (ready) { if (current.retry) clearTimeout(current.retry); current.retry = undefined; current.failures = 0; }
    status(current, ready);
  };
  const bind = (name: string, isFeed: boolean) => {
    const channel = client.subscribe(name);
    channel.bind('pusher:subscription_succeeded', () => { if (isFeed) feedReady = true; else userReady = true; updateReady(); });
    channel.bind('pusher:subscription_error', () => {
      status(current, false);
      retry(current, () => { userReady = false; feedReady = !feedRequired; client.disconnect(); client.connect(); });
    });
    channel.bind('resource.changed', (change: ResourceChange) => {
      if (!['jobs', 'profile', 'reports'].includes(change?.topic) || (isFeed && change.topic !== 'jobs')) return;
      void emit(current, { topic: change.topic }).catch(() => close(current));
    });
    if (!isFeed) channel.bind('application.changed', (change: ApplicationChange) => {
      if (!Number.isInteger(change?.application_id) || !Number.isInteger(change?.job_id)) return;
      void emit(current, { topic: 'applications', ...change }).catch(() => close(current));
    });
  };
  bind(`private-application-updates.${current.session.userId}`, false);
  if (feedRequired) bind('private-job-feed', true);
  if (announcementsRequired) {
    const notices = client.subscribe('private-announcements');
    notices.bind('pusher:subscription_succeeded', () => { announcementsReady = true; updateReady(); });
    notices.bind('pusher:subscription_error', () => {
      announcementsReady = false; status(current, false);
      retry(current, () => { client.disconnect(); client.connect(); });
    });
    notices.bind('notice.changed', (change: { topic?: string }) => {
      if (change?.topic === 'announcements') void emit(current, { topic: 'announcements' }).catch(() => close(current));
    });
  }
}
function attempt(current: Hub) {
  void start(current).catch(() => { status(current, false); retry(current, () => attempt(current)); });
}

/** Focused screens share a single authenticated connection, released by the last subscriber. */
export function subscribeResourceChanges(onChange: Listener['onChange'], onConnection: Listener['onConnection']): () => void {
  if (!applicationRealtimeEnabled) return () => {};
  const listener: Listener = { disposed: false, onChange, onConnection };
  listeners.add(listener);
  void readSession().then(session => {
    if (!session || listener.disposed) return;
    listener.sessionKey = session.key;
    if (hub && hub.session.key !== session.key) close(hub);
    if (!hub) { hub = { session, ready: false, disposed: false, failures: 0 }; attempt(hub); }
    else listener.onConnection(hub.ready);
  }).catch(() => { if (!listener.disposed) listener.onConnection(false); });
  return () => {
    listener.disposed = true; listeners.delete(listener);
    if (hub && ![...listeners].some(other => eligible(other, hub!))) close(hub);
  };
}
export function subscribeApplicationChanges(onChange: (change: ApplicationChange) => void, onConnection: Listener['onConnection']): () => void {
  return subscribeResourceChanges(change => {
    if (change.topic === 'applications') onChange({ application_id: change.application_id!, job_id: change.job_id! });
  }, onConnection);
}
/** Called by the existing local session watcher; this does not make an HTTP request. */
export async function reconcileRealtimeSession(): Promise<void> {
  const current = hub;
  if (!current) return;
  try { if (!await stillCurrent(current)) close(current); } catch { close(current); }
}
