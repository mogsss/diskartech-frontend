import { readResourceVersions, type ResourceVersions } from '@/utils/resourceVersions';
import { getLoggedInUserId } from '@/utils/chat';
import { subscribeToAppNotifications } from '@/utils/notifications';
import { AppState } from 'react-native';
import { applicationRealtimeEnabled, subscribeResourceChanges, type ResourceChange, type ResourceTopic } from '@/utils/applicationRealtime';

/** Event-driven by default. Visible verification screens also recover missed events. */
export function startApplicationRefresh(
  refresh: () => Promise<unknown> | unknown,
  options: { applicationId?: string; jobId?: string; topics?: ResourceTopic[]; applicationNotifications?: boolean; fallbackMs?: number } = {},
): () => void {
  let stopped = false;
  let active = !AppState.currentState || AppState.currentState === 'active';
  let busy = false;
  let pending = false;
  let baseline: ResourceVersions | undefined;
  let checking = false, checkAgain = false, forceNext = false;
  let generation = 0;
  let unsubscribe: (() => void) | undefined;
  let unsubscribeNotifications: (() => void) | undefined;
  let notificationRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleFallback = () => {
    clearTimeout(fallbackTimer);
    if (active && !stopped && options.fallbackMs) {
      fallbackTimer = setTimeout(() => void run(), options.fallbackMs);
    }
  };
  const run = async () => {
    if (stopped || !active) return;
    if (busy) { pending = true; return; }
    busy = true;
    clearTimeout(fallbackTimer);
    try { await refresh(); } catch { /* The screen owns error presentation. */ }
    finally {
      busy = false;
      if (pending) { pending = false; void run(); }
      else scheduleFallback();
    }
  };
  const reconcile = async (force = false) => {
    if (stopped || !active) return;
    forceNext ||= force;
    if (checking) { checkAgain = true; return; }
    checking = true;
    const forced = forceNext;
    forceNext = false;
    const currentGeneration = generation;
    try {
      const snapshot = await readResourceVersions();
      if (stopped || !active || currentGeneration !== generation) return;
      if (!snapshot) return; // Logged out or the account changed during the check.
      if (!snapshot.enabled || !snapshot.versions) {
        // Preserve one-time reconciliation while the server is being upgraded
        // or realtime is disabled; this never schedules recurring requests.
        await run();
      } else {
        const changed = !baseline || (options.topics ?? ['applications', 'jobs'])
          .some(topic => snapshot.versions[topic] !== baseline!.versions[topic]);
        baseline = snapshot;
        if (forced || changed) await run();
      }
    } catch {
      if (!stopped && active && currentGeneration === generation && (forced || !baseline)) await run();
    } finally {
      checking = false;
      if ((checkAgain || forceNext) && !stopped && active) {
        checkAgain = false;
        void reconcile(forceNext);
      }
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
      void reconcile(true);
    }, ready => {
      if (stopped || !active) return;
      // Reload after subscribing/reconnecting to cover changes missed while disconnected.
      if (ready) void reconcile();
    });
  };
  connect();
  scheduleFallback();
  if (options.applicationNotifications) {
    void getLoggedInUserId().then(userId => {
      if (stopped || !userId || userId === 'unknown') return;
      unsubscribeNotifications = subscribeToAppNotifications(userId, notification => {
        if (notification?.type !== 'application_status') return;
        const changedApplicationId = notification.application_id ?? notification.applicationId
          ?? notification.target_id ?? notification.targetId;
        if (options.applicationId && changedApplicationId != null
          && String(changedApplicationId) !== options.applicationId) return;
        if (notificationRefreshTimer) clearTimeout(notificationRefreshTimer);
        notificationRefreshTimer = setTimeout(() => {
          notificationRefreshTimer = undefined;
          void run();
        }, 250);
      });
    }).catch(() => { /* WebSocket changes remain the primary update path. */ });
  }
  const appState = AppState.addEventListener('change', state => {
    const next = state === 'active';
    if (active === next) return;
    active = next;
    generation++;
    stopConnection();
    scheduleFallback();
    if (active) {
      if (applicationRealtimeEnabled) { connect(); void reconcile(!!options.fallbackMs); }
      else void run();
    }
  });
  return () => {
    stopped = true;
    clearTimeout(fallbackTimer);
    pending = false;
    if (notificationRefreshTimer) clearTimeout(notificationRefreshTimer);
    unsubscribeNotifications?.();
    stopConnection();
    appState.remove();
  };
}
