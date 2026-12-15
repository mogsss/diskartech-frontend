import api, { STORAGE_URL } from '@/api/axios';
import Avatar from '@/components/ui/Avatar';
import ConversationSelectionActions from '@/components/chat/ConversationSelectionActions';
import { useConversationSelection } from '@/hooks/useConversationSelection';
import { mergeConversationThreads } from '@/utils/conversationActions';
import EmployerTabBarSpacer from '@/components/employer/EmployerTabBarSpacer';
import AccountHeaderActions from '@/components/common/AccountHeaderActions';
import MessagesSearchInput from '@/components/chat/ConversationSearchInput';
import SwipeableConversation from '@/components/chat/SwipeableConversation';
import { messagesTheme, messagesTokens as tokens } from '@/constants/messagesTokens';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import SafeStatusBar from '@/components/ui/SafeStatusBar';
import SideDrawerMenu from '@/components/ui/modals/SideDrawerMenu';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useDarkMode } from '@/hooks/useDarkMode';
import { db } from '@/utils/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  CHATS_COLLECTION,
  formatChatListTime,
  getLoggedInUserId,
  getOtherParticipant,
  getTimestampMs,
  isChatUnreadForUser,
  normalizeChatFields,
} from '@/utils/chat';

interface LiveUserProfile {
  isVerified: boolean;
  name?: string;
  avatar?: string | null;
  role?: string;
}

interface Conversation {
  id: string;
  otherUserId: string;
  senderName: string;
  senderAvatar: string;
  lastMessage: string;
  timestamp: string;
  unread: boolean;
  lastMessageAt: unknown;
  isVerified?: boolean;
}

export default function EmployerMessagesScreen() {
  const { colors, isDark } = useDarkMode();
  const [conversationsList, setConversationsList] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'All' | 'Unread'>('All');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const listRef = useRef<FlatList<Conversation>>(null);
  const openSwipeable = useRef<SwipeableMethods | null>(null);
  const handleSwipeOpen = useCallback((row: SwipeableMethods) => {
    if (openSwipeable.current !== row) openSwipeable.current?.close();
    openSwipeable.current = row;
  }, []);
  const handleSwipeDispose = useCallback((row: SwipeableMethods) => {
    if (openSwipeable.current === row) openSwipeable.current = null;
  }, []);
  const [currentOwnerId, setCurrentOwnerId] = useState<string | null>(null);
  const [liveUsersMap, setLiveUsersMap] = useState<Record<string, LiveUserProfile>>({});
  const [isDrawerVisible, setDrawerVisible] = useState(false);
  const [userProfile, setUserProfile] = useState<{
    name: string;
    role?: string;
    avatarUri?: string | null;
    avatarInitials?: string;
    isVerified?: boolean;
    rejectionReason?: string | null;
  }>({
    name: 'Employer',
    role: 'business',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    getLoggedInUserId().then((id) => {
      if (!active) return;
      if (id !== 'unknown') setCurrentOwnerId(id);
      else { setLoadError(true); setLoading(false); }
    }).catch(() => {
      if (active) { setLoadError(true); setLoading(false); }
    });

    AsyncStorage.getItem('userProfile').then((stored) => {
      if (stored && active) {
        try {
          const prof = JSON.parse(stored);
          const isH = prof.role === 'household' || !!prof.household_name;
          const resolvedName = isH
            ? (prof.household_name || prof.name || 'Household Employer')
            : (prof.employer_name || prof.business_name || prof.name || 'Business Employer');
          const nameParts = resolvedName.trim().split(' ');
          const initials = nameParts.length >= 2
            ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
            : (isH ? 'VF' : 'MD');
          const avatarUrl = prof.avatar
            ? (prof.avatar.startsWith('http') ? prof.avatar : `${STORAGE_URL}${prof.avatar}`)
            : null;
          setUserProfile({
            name: resolvedName,
            role: isH ? 'household' : 'business',
            avatarUri: avatarUrl,
            avatarInitials: initials,
            isVerified: prof.isVerified === 1 || prof.isVerified === true,
            rejectionReason: prof.rejection_reason || null,
          });
        } catch {
          console.warn('Unable to read the stored employer profile.');
        }
      }
    }).catch(() => console.warn('Unable to load the employer profile.'));
    return () => { active = false; };
  }, [retryVersion]);

  useEffect(() => {
    if (!currentOwnerId) return;
    let active = true;

    const unsubscribe = onSnapshot(
      collection(db, CHATS_COLLECTION),
      (snapshot) => {
        if (!active) return;
        const myId = String(currentOwnerId);
        const matchedDocs = snapshot.docs.filter((docSnap) => {
          const raw = docSnap.data();
          const sId = String(raw.sender_id ?? raw.student_user_id ?? raw.studentId ?? '');
          const rId = String(raw.receiver_id ?? raw.owner_user_id ?? raw.ownerId ?? '');
          const pIds: string[] = Array.isArray(raw.participant_ids)
            ? raw.participant_ids.map(String)
            : [];
          return pIds.includes(myId) || sId === myId || rId === myId;
        });

        const firestoreConvs = matchedDocs
          .filter((docSnap) => {
            const raw = docSnap.data();
            const chat = normalizeChatFields(raw, docSnap.id);
            const clearedVal =
              (raw as any)[`cleared_at_for_${currentOwnerId}`] ??
              (raw as any).cleared_at?.[currentOwnerId];
            const clearedMs = getTimestampMs(clearedVal);
            const lastMsgMs = getTimestampMs(chat.last_message_at);
            const isCleared = clearedMs > 0 && (lastMsgMs === 0 || lastMsgMs <= clearedMs);

            // Kapag na-clear ang chat o walang mensahe, huwag ipakita sa listahan
            if (isCleared || !chat.last_message?.trim()) {
              return false;
            }
            return true;
          })
          .map((docSnap) => {
            const raw = docSnap.data();
            const chat = normalizeChatFields(raw, docSnap.id);
            const other = getOtherParticipant(chat, currentOwnerId);
            const isUnread = isChatUnreadForUser(chat, currentOwnerId, 'employer');

            const isVerifiedDoc =
              String(raw.student_user_id) === String(other.id)
                ? Boolean(raw.student_is_verified)
                : Boolean(raw.owner_is_verified);

            return {
              id: docSnap.id,
              otherUserId: other.id,
              senderName: other.name,
              senderAvatar: other.avatar,
              lastMessage: chat.last_message,
              timestamp: formatChatListTime(chat.last_message_at),
              unread: isUnread,
              lastMessageAt: chat.last_message_at,
              isVerified: isVerifiedDoc,
            };
          });

        // Sort descending: most recent message at the top
        firestoreConvs.sort((a, b) => {
          const timeA = getTimestampMs(a.lastMessageAt);
          const timeB = getTimestampMs(b.lastMessageAt);
          return timeB - timeA;
        });

        const uniqueConvs = mergeConversationThreads(firestoreConvs);

        setConversationsList(uniqueConvs);
        setLoading(false);
        setLoadError(false);

        // Kumuha ng live verification statuses para sa mga kachat mula sa backend
        const userIdsToFetch = Array.from(
          new Set(
            uniqueConvs
              .map((c) => String(c.otherUserId).trim())
              .filter((id) => id && id !== 'unknown')
          )
        );

        if (userIdsToFetch.length > 0) {
          api
            .get(`/users/verification-statuses?ids=${userIdsToFetch.join(',')}`)
            .then((res) => {
              if (active && res.data?.statuses) {
                setLiveUsersMap((prev) => ({ ...prev, ...res.data.statuses }));
              }
            })
            .catch(() => {
              // fallback gracefully
            });
        }
      },
      (error) => {
        if (!active) return;
        console.error('Error fetching conversations: ', error);
        setLoading(false);
        setLoadError(true);
      }
    );

    return () => { active = false; unsubscribe(); };
  }, [currentOwnerId, retryVersion]);

  const handleConversationPress = (conversationId: string) => {
    if (selection.busy) return;
    if (selection.mode) {
      const conversation = conversationsList.find(item => item.id === conversationId);
      if (conversation) selection.toggle(conversation);
      return;
    }
    router.push(`/chat?id=${conversationId}` as any);
  };

  const theme = messagesTheme(colors, isDark);
  const unreadCount = conversationsList.filter((conversation) => conversation.unread).length;
  const getDisplayProfile = (conversation: Conversation) => {
    const live = liveUsersMap[conversation.otherUserId];
    return {
      name: live?.name || conversation.senderName || 'Student',
      avatar: live?.avatar || conversation.senderAvatar,
      verified: Boolean(live ? live.isVerified : conversation.isVerified),
    };
  };
  const filteredConversations = conversationsList.filter((conversation) => {
    if (activeFilter === 'Unread' && !conversation.unread) return false;
    const queryText = searchQuery.trim().toLowerCase();
    if (!queryText) return true;
    const { name } = getDisplayProfile(conversation);
    return name.toLowerCase().includes(queryText) || conversation.lastMessage.toLowerCase().includes(queryText);
  });
  const resetFilters = () => { setSearchQuery(''); setActiveFilter('All'); };
  const retry = () => setRetryVersion((version) => version + 1);
  const selection = useConversationSelection(currentOwnerId, conversationsList, filteredConversations);

  const renderConversation = ({ item: conversation }: { item: Conversation }) => {
    const profile = getDisplayProfile(conversation);
    return (
      <SwipeableConversation name={profile.name} disabled={selection.mode || selection.busy || selection.confirmationVisible}
        resetKey={`${searchQuery}:${activeFilter}`} onDelete={() => selection.requestDeleteConversation(conversation)}
        onOpen={handleSwipeOpen} onDispose={handleSwipeDispose}>
      <TouchableOpacity
        onPress={() => handleConversationPress(conversation.id)}
        onLongPress={() => selection.enter(conversation)}
        delayLongPress={350}
        disabled={selection.busy}
        activeOpacity={0.75}
        accessibilityRole={selection.mode ? 'checkbox' : 'button'}
        accessibilityState={selection.mode ? { checked: selection.isSelected(conversation), disabled: selection.busy } : { disabled: selection.busy }}
        accessibilityHint={selection.mode ? 'Tap to change selection.' : 'Swipe left for Delete, or long press to select this conversation.'}
        accessibilityActions={!selection.mode ? [{ name: 'select', label: 'Select conversation' }, { name: 'delete', label: 'Delete conversation for me' }] : undefined}
        onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'select') selection.enter(conversation); else if (event.nativeEvent.actionName === 'delete') selection.requestDeleteConversation(conversation); }}
        accessibilityLabel={`${profile.name}${conversation.unread ? ', unread message' : ''}: ${conversation.lastMessage}`}
        style={[styles.conversation, { backgroundColor: selection.isSelected(conversation) ? theme.selectedSurface : conversation.unread ? theme.unreadSurface : theme.background,
          borderLeftColor: selection.isSelected(conversation) || conversation.unread ? theme.accent : 'transparent', opacity: selection.busy ? 0.6 : 1 }]}
      >
        {selection.mode && <MaterialIcons name={selection.isSelected(conversation) ? 'check-box' : 'check-box-outline-blank'} size={24} color={selection.isSelected(conversation) ? theme.accent : theme.secondary} accessible={false} />}
        <Avatar uri={profile.avatar} name={profile.name} size={selection.mode ? 40 : tokens.avatarSize}
          fallbackBackgroundColor={theme.avatarSurface} fallbackTextColor={theme.foreground} initialsStyle={{ fontSize: 18, fontWeight: '600' }} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text style={[tokens.type.name, { flexShrink: 1, color: theme.foreground, fontWeight: conversation.unread ? '700' : '600' }]} numberOfLines={1}>{profile.name}</Text>
              {profile.verified && <MaterialIcons name="verified" size={15} color={theme.verified} accessibilityLabel="Verified account" />}
            </View>
            <Text style={[tokens.type.label, { color: conversation.unread ? theme.accentText : theme.secondary, fontWeight: conversation.unread ? '600' : '400' }]}>{conversation.timestamp}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={[tokens.type.preview, { flex: 1, color: conversation.unread ? theme.foreground : theme.secondary, fontWeight: conversation.unread ? '500' : '400' }]} numberOfLines={2}>{conversation.lastMessage}</Text>
            {conversation.unread && <View accessible={false} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent }} />}
          </View>
        </View>
      </TouchableOpacity>
      </SwipeableConversation>
    );
  };

  const renderEmptyState = () => {
    const hasFilters = searchQuery.trim().length > 0 || activeFilter === 'Unread';
    const title = loading ? 'Loading your inbox' : loadError ? "Let's reconnect" : searchQuery.trim() ? 'No conversations found' : activeFilter === 'Unread' ? "You're all caught up" : 'Your next conversation starts here';
    const description = loading ? 'Getting your latest conversations.' : loadError ? "We couldn't load your messages. Check your connection and try again." : searchQuery.trim() ? 'Try another name or a word from the message.' : activeFilter === 'Unread' ? 'No unread conversations. Switch to All to see your inbox.' : 'Open an application to start a conversation with a student. Your chats will appear here.';
    return <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.accentSurface }]}>
        {loading ? <ActivityIndicator size="large" color={theme.accent} /> : <MaterialIcons name={loadError ? 'wifi-off' : searchQuery.trim() ? 'search-off' : activeFilter === 'Unread' ? 'done-all' : 'forum'} size={32} color={theme.accent} accessible={false} />}
      </View>
      <Text accessibilityRole="header" style={[styles.emptyTitle, { color: theme.foreground }]}>{title}</Text>
      <Text style={[styles.emptyDescription, { color: theme.secondary }]}>{description}</Text>
      {!loading && <TouchableOpacity onPress={loadError ? retry : hasFilters ? resetFilters : () => router.push('/employer/applicants-list')}
        activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={loadError ? 'Try loading messages again' : hasFilters ? 'View all conversations' : 'View applicants'}
        style={[styles.emptyAction, { backgroundColor: theme.button }]}>
        <Text style={[tokens.type.action, { color: theme.onButton }]}>{loadError ? 'Try again' : hasFilters ? 'View all conversations' : 'View applicants'}</Text>
        <MaterialIcons name={loadError ? 'refresh' : 'arrow-forward'} size={18} color={theme.onButton} accessible={false} />
      </TouchableOpacity>}
    </View>;
  };

  return (
    <GestureHandlerRootView style={[styles.screen, { backgroundColor: theme.background }]}>
      <SafeStatusBar backgroundColor={theme.background} darkBackgroundColor={theme.background} />
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => selection.mode ? selection.exit() : setDrawerVisible(true)} disabled={selection.busy}
            activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={selection.mode ? 'Cancel conversation selection' : 'Open navigation menu'}
            accessibilityState={{ disabled: selection.busy }} style={styles.headerButton}>
            <MaterialIcons name={selection.mode ? 'arrow-back' : 'menu'} size={23} color={theme.foreground} accessible={false} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={[tokens.type.title, { flex: 1, color: theme.foreground }]} numberOfLines={1}>{selection.mode ? `${selection.selectedCount} selected` : 'Messages'}</Text>
          <AccountHeaderActions />
        </View>
        <View style={{ marginTop: 12 }}>
          <MessagesSearchInput value={searchQuery} editable={!selection.busy}
            onChangeText={(value) => { if (selection.busy) return; selection.exit(); setSearchQuery(value); listRef.current?.scrollToOffset({ offset: 0, animated: false }); }}
            onSearch={() => Keyboard.dismiss()} />
        </View>
        <View style={[styles.toolbar, { borderBottomColor: theme.border }]}>
          <View style={styles.filters}>
            {(['All', 'Unread'] as const).map((filter) => {
              const selected = activeFilter === filter;
              const count = filter === 'All' ? conversationsList.length : unreadCount;
              return <TouchableOpacity key={filter} onPress={() => { selection.exit(); setActiveFilter(filter); listRef.current?.scrollToOffset({ offset: 0, animated: true }); }}
                disabled={selection.busy} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`${filter} conversations`}
                accessibilityState={{ selected, disabled: selection.busy }} style={[styles.filter, { borderBottomColor: selected ? theme.accent : 'transparent' }]}>
                <Text style={[tokens.type.action, { color: selected ? theme.accentText : theme.secondary }]}>{filter}</Text>
                {!loading && <View style={[styles.count, { backgroundColor: selected ? theme.accentSurface : theme.searchSurface }]}>
                  <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', color: selected ? theme.accentText : theme.secondary }}>{count}</Text>
                </View>}
              </TouchableOpacity>;
            })}
          </View>
          <ConversationSelectionActions selection={selection} disabled={loading || !filteredConversations.length} />
        </View>
      </View>
      <FlatList
        ref={listRef}
        onScrollBeginDrag={() => { openSwipeable.current?.close(); openSwipeable.current = null; }}
        style={{ flex: 1 }}
        data={loading ? [] : filteredConversations}
        extraData={selection}
        keyExtractor={(conversation) => conversation.id}
        renderItem={renderConversation}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={loadError && conversationsList.length > 0 ? <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
          <TouchableOpacity onPress={retry} accessibilityRole="button" accessibilityLabel="Reconnect messages" activeOpacity={0.75}
            style={[styles.reconnect, { backgroundColor: theme.accentSurface }]}>
            <MaterialIcons name="refresh" size={20} color={theme.accentText} accessible={false} />
            <Text style={[tokens.type.label, { flex: 1, color: theme.accentText }]}>{"Couldn't update messages. Tap to reconnect."}</Text>
          </TouchableOpacity>
        </View> : null}
        ListEmptyComponent={renderEmptyState()}
        ListFooterComponent={EmployerTabBarSpacer}
      />
      <SideDrawerMenu visible={isDrawerVisible} onClose={() => setDrawerVisible(false)} user={{ name: userProfile.name, role: userProfile.role || 'business', avatarUri: userProfile.avatarUri, avatarInitials: userProfile.avatarInitials, isVerified: userProfile.isVerified, rejectionReason: userProfile.rejectionReason }} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingHorizontal: tokens.page, paddingTop: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 1, marginTop: 12 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  filter: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 3, paddingHorizontal: 2, paddingVertical: 12 },
  count: { minWidth: 22, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7, alignItems: 'center' },
  listContent: { width: '100%', maxWidth: tokens.contentWidth, alignSelf: 'center', paddingTop: 8, paddingBottom: 12, flexGrow: 1 },
  conversation: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingLeft: 13, paddingRight: 16, borderLeftWidth: 3, minHeight: 88 },
  empty: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 48, gap: 12 },
  emptyIcon: { width: 80, height: 80, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontSize: 19, lineHeight: 28, fontWeight: '700', textAlign: 'center', maxWidth: 300, letterSpacing: -0.3 },
  emptyDescription: { fontSize: 14, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  emptyAction: { minHeight: 48, paddingHorizontal: 18, paddingVertical: 12, marginTop: 8, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  reconnect: { minHeight: 48, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
});
