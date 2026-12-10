import { useEffect, useState } from 'react';
import { subscribeAnnouncements, refreshAnnouncements } from '@/utils/announcements';
import type { NotificationFeedItem } from '@/utils/notificationFeed';

export function useAnnouncements(userId: string | null) {
  const [state, setState] = useState<{ userId: string | null; items: NotificationFeedItem[]; error: boolean }>({ userId: null, items: [], error: false });
  useEffect(() => {
    if (!userId) return;
    return subscribeAnnouncements(userId, snapshot => setState({ userId, ...snapshot }));
  }, [userId]);
  return { items: state.userId === userId ? state.items : [], error: state.userId === userId && state.error,
    retry: () => { if (userId) refreshAnnouncements(userId); } };
}
