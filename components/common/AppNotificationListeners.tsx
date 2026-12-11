import { reconcileRealtimeSession } from '@/utils/applicationRealtime';
import { useStartupConsent } from '@/components/common/StartupConsentGate';
import { getLoggedInUserId } from '@/utils/chat';
import { registerAndSyncPushToken, registerForPushNotificationsAsync, subscribeToAppNotifications, subscribeToIncomingChatNotifications } from '@/utils/notifications';
import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

export default function AppNotificationListeners() {
  const accepted = useStartupConsent();
  const pathname = usePathname();
  const syncSession = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => { void syncSession.current?.(); }, [pathname]);

  useEffect(() => {
    if (!accepted) return;
    // Ask for OS notification permission only after the startup agreement.
    registerForPushNotificationsAsync();

    // 2. Kapag pinindot ng user ang pop-up notification banner, didiretso sa kaukulang screen
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, any> | undefined;
      const chatId = data?.chatId ? String(data.chatId) : '';
      if (chatId) {
        router.push({ pathname: '/chat', params: { id: chatId } });
      } else if (data?.url) {
        router.push(data.url as any);
      }
    });

    // 3. Makinig sa mga bagong mensahe at application updates sa Firestore
    let activeUserId: string | null = null;
    let unsubscribeChats: (() => void) | null = null;
    let unsubscribeApps: (() => void) | null = null;
    let isCancelled = false;
    let syncing = false, syncAgain = false;

    const syncUserAndListeners = async () => {
      if (isCancelled) return;
      if (syncing) { syncAgain = true; return; }
      syncing = true;
      try {
        const uid = await getLoggedInUserId();
        await reconcileRealtimeSession();
        if (isCancelled) return;

        // Kapag nag-logout o walang naka-login
        if (!uid || uid === 'unknown') {
          if (activeUserId !== null) {
            activeUserId = null;
            if (unsubscribeChats) { unsubscribeChats(); unsubscribeChats = null; }
            if (unsubscribeApps) { unsubscribeApps(); unsubscribeApps = null; }
          }
          return;
        }

        // Kapag may bagong nag-login o lumipat ng account
        if (uid !== activeUserId) {
          activeUserId = uid;

          if (unsubscribeChats) { unsubscribeChats(); unsubscribeChats = null; }
          if (unsubscribeApps) { unsubscribeApps(); unsubscribeApps = null; }

          try { await registerAndSyncPushToken(uid); } catch { /* Push failure must not block incoming listeners. */ }
          if (!isCancelled && await getLoggedInUserId() !== uid) { activeUserId = null; syncAgain = true; return; }
          if (!isCancelled) {
            unsubscribeChats = subscribeToIncomingChatNotifications(uid);
            unsubscribeApps = subscribeToAppNotifications(uid);
          }
        }
      } catch { /* Storage/connection failures retry on navigation or foreground. */ }
      finally {
        syncing = false;
        if (syncAgain && !isCancelled) { syncAgain = false; void syncUserAndListeners(); }
      }
    };

    syncSession.current = syncUserAndListeners;
    void syncUserAndListeners();
    const lifecycle = AppState.addEventListener('change', state => {
      if (state === 'active') void syncUserAndListeners();
    });

    return () => {
      isCancelled = true;
      responseSub.remove();
      syncSession.current = null;
      lifecycle.remove();
      if (unsubscribeChats) {
        unsubscribeChats();
      }
      if (unsubscribeApps) {
        unsubscribeApps();
      }
    };
  }, [accepted]);

  return null;
}

