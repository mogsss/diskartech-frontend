import { AppState } from 'react-native';
import { applicationRealtimeEnabled, subscribeApplicationChanges } from '@/utils/applicationRealtime';

/** Event-driven refresh with reconnect reconciliation and a bounded polling fallback. */
export function startApplicationRefresh(
  refresh: () => Promise<unknown> | unknown,
  options: { applicationId?: string; jobId?: string; legacyIntervalMs?: number } = {},
): () => void {
  let stopped = false;
  let active = !AppState.currentState || AppState.currentState === 'active';
  let busy = false;
  let pending = false;
  let timer: ReturnType<typeof setInterval> | undefined;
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
  const schedule = (ready: boolean) => {
    if (timer) clearInterval(timer);
    // The 60-second safety refresh also reconciles non-application records, e.g. reviews.
    const interval = applicationRealtimeEnabled ? (ready ? 60000 : 15000) : (options.legacyIntervalMs ?? 2500);
    timer = setInterval(() => { void run(); }, interval);
  };
  const stopConnection = () => {
    if (timer) clearInterval(timer);
    timer = undefined;
    unsubscribe?.(); unsubscribe = undefined;
  };
  const connect = () => {
    if (stopped || !active) return;
    schedule(false);
    if (!applicationRealtimeEnabled) return;
    unsubscribe = subscribeApplicationChanges(change => {
      if (options.applicationId && String(change.application_id) !== options.applicationId) return;
      if (options.jobId && String(change.job_id) !== options.jobId) return;
      void run();
    }, ready => {
      if (stopped || !active) return;
      schedule(ready);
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
