import { AppState } from 'react-native';
import { applicationRealtimeEnabled, subscribeResourceChanges, type ResourceChange, type ResourceTopic } from '@/utils/applicationRealtime';

/** Refresh on resource events, reconnect and foreground; never poll for data. */
export function startApplicationRefresh(
  refresh: () => Promise<unknown> | unknown,
  options: { applicationId?: string; jobId?: string; topics?: ResourceTopic[] } = {},
): () => void {
  let stopped = false;
  let active = !AppState.currentState || AppState.currentState === 'active';
  let busy = false;
  let pending = false;
  let unsubscribe: (() => void) | undefined;
  const run = async () => {
    if (stopped || !active) return;
    if (busy) { pending = true; return; }
    busy = true;
    try { await refresh(); } catch { /* The screen owns error presentation. */ }
    finally {
      busy = false;
      if (pending) { pending = false; void run(); }
    }
  };
  const stopConnection = () => {
    unsubscribe?.(); unsubscribe = undefined;
  };
  const connect = () => {
    if (stopped || !active) return;
    if (!applicationRealtimeEnabled) return;
    unsubscribe = subscribeResourceChanges((change: Partial<ResourceChange>) => {
      if (change.topic && !(options.topics ?? ['applications', 'jobs']).includes(change.topic)) return;
      if (options.applicationId && change.application_id !== undefined && String(change.application_id) !== options.applicationId) return;
      if (options.jobId && change.job_id !== undefined && String(change.job_id) !== options.jobId) return;
      void run();
    }, ready => {
      if (stopped || !active) return;
      // Reload after subscribing/reconnecting to cover changes missed while disconnected.
      if (ready) void run();
    });
  };
  connect();
  const appState = AppState.addEventListener('change', state => {
    const next = state === 'active';
    if (active === next) return;
    active = next;
    stopConnection();
    if (active) { void run(); connect(); }
  });
  return () => { stopped = true; pending = false; stopConnection(); appState.remove(); };
}
