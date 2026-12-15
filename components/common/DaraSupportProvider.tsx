import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useStartupConsent } from '@/components/common/StartupConsentGate';
import { daraApplicationContext, isDaraScreen } from '@/utils/daraChathead';
import DaraChathead from './DaraChathead';
import SupportAiModal from './SupportAiModal';

const DaraContext = createContext({ openDara: () => {}, closeDara: () => {} });
export const useDaraSupport = () => useContext(DaraContext);

export default function DaraSupportProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const applicationId = daraApplicationContext(pathname, params.applicationId);
  const accepted = useStartupConsent();
  const [session, setSession] = useState<{ userId: string; revision: number } | null>(null);
  const [checkedPath, setCheckedPath] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const lastToken = useRef<string | null>(null);
  const revision = useRef(0);
  const allowedRoute = isDaraScreen(pathname);

  useEffect(() => {
    let cancelled = false;
    setVisible(false);
    if (!accepted || !allowedRoute) {
      // Calls temporarily hide support, but do not discard the signed-in conversation.
      if (!accepted || pathname === '/' || pathname === '/onboarding' || pathname.startsWith('/auth')) {
        lastToken.current = null; setSession(null);
      }
      return;
    }
    void AsyncStorage.multiGet(['userToken', 'userData']).then(([[, token], [, raw]]) => {
      if (cancelled) return;
      const user = raw ? JSON.parse(raw) : null;
      if (!token || !user?.id) { lastToken.current = null; setSession(null); }
      else if (lastToken.current !== token) {
        lastToken.current = token; revision.current++;
        setSession({ userId: String(user.id), revision: revision.current });
      }
      setCheckedPath(pathname);
    }).catch(() => { if (!cancelled) { lastToken.current = null; setSession(null); setCheckedPath(pathname); } });
    return () => { cancelled = true; };
  }, [pathname, accepted, allowedRoute]);

  const eligible = accepted && allowedRoute && checkedPath === pathname && session !== null;
  const openDara = useCallback(() => {
    if (eligible) setVisible(true);
    else if (accepted && checkedPath === pathname && !session) router.push('/auth/login');
  }, [eligible, accepted, checkedPath, pathname, session]);
  const closeDara = useCallback(() => setVisible(false), []);
  const value = useMemo(() => ({ openDara, closeDara }), [openDara, closeDara]);

  return (
    <DaraContext.Provider value={value}>
      <View style={{ flex: 1 }} importantForAccessibility={eligible && visible ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={eligible && visible}>
        {children}
      </View>
      <DaraChathead visible={eligible && !visible} onOpen={openDara} />
      {session && <SupportAiModal key={`${session.userId}:${session.revision}`} sessionUserId={session.userId} applicationId={applicationId} visible={eligible && visible} onClose={closeDara} />}
    </DaraContext.Provider>
  );
}
