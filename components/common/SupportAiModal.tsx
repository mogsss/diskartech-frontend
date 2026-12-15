import React, { useState, useRef, useEffect } from 'react';
import {
  BackHandler,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Keyboard,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import api from '@/api/axios';
import { useDarkMode } from '@/hooks/useDarkMode';
import Markdown from 'react-native-markdown-display';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  time: string;
  source?: string;
}

interface SupportAiModalProps {
  visible: boolean;
  sessionUserId: string;
  applicationId?: number;
  onClose: () => void;
  onOpenFileReport?: () => void;
}

const QUICK_SUGGESTIONS = [
  'Sino ang naka-login na account?',
  'Verified na ba ang account ko?',
  'Paano magpa-verify ng account?',
  'Paano gumagana ang ratings & reviews?',
  'Ano ang gagawin kapag may suspicious hirer?',
];

export default function SupportAiModal({
  visible,
  onClose,
  sessionUserId,
  applicationId,
}: SupportAiModalProps) {
  const { colors, isDark } = useDarkMode();
  const insets = useSafeAreaInsets();
  const markdownStyles = {
    body: { color: colors.text, fontFamily: 'Poppins-Regular', fontSize: 12, lineHeight: 18 },
    strong: { fontFamily: 'Poppins-Bold', fontWeight: '700' as const },
    heading1: { fontFamily: 'Poppins-Bold', fontSize: 16, lineHeight: 23, marginBottom: 6 },
    heading2: { fontFamily: 'Poppins-Bold', fontSize: 15, lineHeight: 22, marginBottom: 6 },
    heading3: { fontFamily: 'Poppins-Bold', fontSize: 14, lineHeight: 21, marginBottom: 6 },
    heading4: { fontFamily: 'Poppins-Bold', fontSize: 13, lineHeight: 20, marginBottom: 6 },
    heading5: { fontFamily: 'Poppins-Bold', fontSize: 12, lineHeight: 18, marginBottom: 6 },
    heading6: { fontFamily: 'Poppins-Bold', fontSize: 12, lineHeight: 18, marginBottom: 6 },
    paragraph: { marginTop: 0, marginBottom: 6 },
    bullet_list: { marginBottom: 6 },
    ordered_list: { marginBottom: 6 },
    bullet_list_icon: { marginLeft: 0, marginRight: 6 },
    ordered_list_icon: { marginLeft: 0, marginRight: 6 },
    link: { color: colors.accent },
    blocklink: { borderColor: colors.border },
    blockquote: { backgroundColor: colors.background, borderColor: colors.border, marginLeft: 0, paddingHorizontal: 8 },
    code_inline: { color: colors.text, backgroundColor: colors.background, borderColor: colors.border, padding: 2 },
    code_block: { color: colors.text, backgroundColor: colors.background, borderColor: colors.border, padding: 8 },
    fence: { color: colors.text, backgroundColor: colors.background, borderColor: colors.border, padding: 8 },
    table: { borderColor: colors.border },
    tr: { borderColor: colors.border },
    hr: { backgroundColor: colors.border, marginVertical: 6 },
  };
  const getInitialMessage = (): Message => ({
    id: 'welcome-1',
    role: 'model',
    text: 'Kumusta! Ako si DARA, ang AI support ng DiskarTech. Kaya kong ipaliwanag ang app process at basahin ang records na authorized sa naka-login mong account. Para sa status, interview, contract o certificate, buksan ang application at magtanong. May source ang sagot; sasabihin ko kapag kulang ang impormasyon. Hindi ako gumagawa ng account actions o nagkukumpirma ng sahod.\n\nPaano kita matutulungan?',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  });

  const [messages, setMessages] = useState<Message[]>([getInitialMessage()]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const sessionToken = useRef<string | null>(null);
  const [suggestions, setSuggestions] = useState(QUICK_SUGGESTIONS);
  const [accountLabel, setAccountLabel] = useState('Checking signed-in account...');

  useEffect(() => () => {
    generation.current++;
    pending.current?.abort();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await AsyncStorage.getItem('userToken');
        if (!token) throw new Error('Session unavailable');
        if (sessionToken.current && sessionToken.current !== token) {
          generation.current++; pending.current?.abort(); pending.current = null; setIsLoading(false);
          setMessages([getInitialMessage()]);
        }
        sessionToken.current = token;
        const res = await api.get('/support/context', { headers: { Authorization: `Bearer ${token}` } });
        if (cancelled || token !== await AsyncStorage.getItem('userToken')) return;
        if (String(res.data?.user_id) !== sessionUserId) throw new Error('Session changed');
        setAccountLabel(`${res.data.name || 'Signed-in account'} · ${res.data.role}`);
        if (Array.isArray(res.data.suggestions) && res.data.suggestions.every((value: unknown) => typeof value === 'string')) setSuggestions(res.data.suggestions);
      } catch {
        if (!cancelled) setAccountLabel('Unable to verify account context. Try reopening DARA.');
      }
    })();
    return () => { cancelled = true; };
  }, [visible, sessionUserId]);

  useEffect(() => {
    if (visible) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 200);
    }
  }, [visible, messages]);

  // Match app/chat.tsx: reserve keyboard space at the root, and apply the bottom
  // safe-area inset once at the composer instead of padding the entire chat twice.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 80);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleClose = () => {
    Keyboard.dismiss();
    setKeyboardHeight(0);
    onClose();
  };

  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      Keyboard.dismiss(); setKeyboardHeight(0); onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isLoading || pending.current) return;
    const requestGeneration = generation.current;
    const controller = new AbortController();
    pending.current = controller;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputText('');
    setIsLoading(true);

    try {
      // Build conversation history for context
      const token = await AsyncStorage.getItem('userToken');
      if (!token || (sessionToken.current && token !== sessionToken.current)) {
        throw new Error('Session changed. Reopen DARA.');
      }
      sessionToken.current = token;
      const historyPayload = messages.filter((m) => m.id !== 'welcome-1').slice(-6).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await api.post('/support/ai-chat', {
        message: text,
        history: historyPayload,
        session_user_id: sessionUserId,
        context_application_id: applicationId,
      }, { signal: controller.signal, headers: { Authorization: `Bearer ${token}` } });
      if (requestGeneration !== generation.current || controller.signal.aborted) return;
      if (token !== await AsyncStorage.getItem('userToken') || String(res.data?.user_id) !== sessionUserId) {
        setMessages([getInitialMessage()]);
        setAccountLabel('Account changed. Reopen DARA.');
        return;
      }

      const replyText =
        res.data?.reply ||
        'Hindi ko ma-verify ang sagot ngayon. Pakisubukang muli o tingnan ang Help Center.';

      const aiMessage: Message = {
        id: `ai-${Date.now()}`,
        role: 'model',
        text: replyText,
        source: typeof res.data?.source === 'string' ? res.data.source : undefined,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (err: any) {
      if (requestGeneration !== generation.current || controller.signal.aborted) return;
      if (sessionToken.current !== await AsyncStorage.getItem('userToken')) {
        setMessages([getInitialMessage()]); setAccountLabel('Account changed. Reopen DARA.'); return;
      }
      const errorMessage: Message = {
        id: `err-${Date.now()}`,
        role: 'model',
        text:
          err.response?.data?.reply ||
          'Hindi ko ma-verify ang sagot ngayon. Pakisubukang muli o tingnan ang Help Center.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      if (requestGeneration === generation.current) {
        pending.current = null;
        setIsLoading(false);
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    }
  };

  const handleResetChat = () => {
    generation.current++;
    pending.current?.abort(); pending.current = null;
    setIsLoading(false);
    setInputText('');
    setMessages([getInitialMessage()]);
  };

  if (!visible) return null;

  return (
    <View
      testID="dara-chat-overlay"
      accessibilityViewIsModal
      style={{
        ...StyleSheet.absoluteFillObject, zIndex: 80, backgroundColor: colors.surface,
        paddingBottom: keyboardHeight > 0 ? keyboardHeight + (Platform.OS === 'android' ? 14 : 4) : 0,
      }}
    >
      <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surface,
            width: '100%',
            flexDirection: 'column',
          }}
        >
          {/* Modal Header */}
          <SafeAreaView edges={['top']} style={{ backgroundColor: '#DC2626' }}>
          <View
            style={{
              backgroundColor: '#DC2626',
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 16,
                  backgroundColor: 'rgba(255, 255, 255, 0.2)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.3)',
                }}
              >
                <MaterialIcons name="smart-toy" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#FFFFFF' }}>DARA</Text>
                <Text style={{ fontSize: 11, color: '#FEE2E2' }}>
                  AI support
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <TouchableOpacity
                onPress={handleResetChat}
                accessibilityRole="button"
                style={{ padding: 8, borderRadius: 20, backgroundColor: 'rgba(255, 255, 255, 0.1)', marginRight: 4 }}
                accessibilityLabel="Restart Chat"
              >
                <MaterialIcons name="refresh" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel="Close DARA chat"
                style={{ padding: 8, borderRadius: 20, backgroundColor: 'rgba(255, 255, 255, 0.1)' }}
              >
                <MaterialIcons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
          </SafeAreaView>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, backgroundColor: colors.background, fontSize: 11, paddingHorizontal: 16, paddingVertical: 8 }}>{accountLabel}</Text>
          {applicationId && <Text style={{ color: colors.textSecondary, backgroundColor: colors.background, fontSize: 11, paddingHorizontal: 16, paddingBottom: 8 }}>Current screen: Application #{applicationId}. Access is checked by the server.</Text>}

          {/* Chat Messages Body */}
          <ScrollView
            ref={scrollViewRef}
            onLayout={() => scrollViewRef.current?.scrollToEnd({ animated: false })}
            style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.background }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingBottom: 20 }}
          >
            {/* Message List with Guaranteed Margins */}
            {messages.map((item) => {
              const isUser = item.role === 'user';
              return (
                <View
                  key={item.id}
                  style={{
                    flexDirection: 'row',
                    marginBottom: 14,
                    justifyContent: isUser ? 'flex-end' : 'flex-start',
                    paddingRight: isUser ? 0 : 48,
                    paddingLeft: isUser ? 48 : 0,
                  }}
                >
                  {!isUser && (
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: isDark ? 'rgba(220, 38, 38, 0.2)' : '#FEE2E2',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 8,
                        marginTop: 4,
                      }}
                    >
                      <MaterialIcons name="smart-toy" size={16} color={colors.accent} />
                    </View>
                  )}

                  <View
                    style={{
                      flexShrink: 1,
                      backgroundColor: isUser ? '#DC2626' : colors.surface,
                      borderColor: isUser ? 'transparent' : colors.border,
                      borderWidth: isUser ? 0 : 1,
                      borderRadius: 16,
                      borderTopRightRadius: isUser ? 2 : 16,
                      borderTopLeftRadius: !isUser ? 2 : 16,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    }}
                  >
                    {!isUser && (
                      <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#DC2626', marginBottom: 4 }}>
                        DARA
                      </Text>
                    )}
                    {isUser ? (
                      <Text style={{ fontSize: 12, lineHeight: 18, color: '#FFFFFF' }}>
                        {item.text}
                      </Text>
                    ) : (
                      <>
                      <Markdown style={markdownStyles}>{item.text}</Markdown>
                      {item.source && <Text style={{ color: colors.textSecondary, fontSize: 10, marginTop: 4 }}>Source: {item.source}</Text>}
                      </>
                    )}
                    <Text
                      style={{
                        fontSize: 9,
                        marginTop: 6,
                        alignSelf: 'flex-end',
                        color: isUser ? '#FECACA' : colors.textSecondary,
                      }}
                    >
                      {item.time}
                    </Text>
                  </View>
                </View>
              );
            })}

            {/* Typing indicator */}
            {isLoading && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 14,
                  paddingRight: 48,
                }}
              >
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: isDark ? 'rgba(220, 38, 38, 0.2)' : '#FEE2E2',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 8,
                    marginTop: 4,
                  }}
                >
                  <MaterialIcons name="smart-toy" size={16} color={colors.accent} />
                </View>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 16,
                    borderTopLeftRadius: 0,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <ActivityIndicator size="small" color="#DC2626" />
                  <Text style={{ fontSize: 12, color: colors.textSecondary, fontWeight: '500' }}>
                    DARA is checking...
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Quick Question Chips at the Bottom */}
          {messages.length <= 2 && (
            <View style={{ paddingBottom: 8, paddingTop: 6, backgroundColor: colors.background }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8 }}
              >
                {suggestions.map((suggestion, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleSend(suggestion)}
                    accessibilityRole="button"
                    disabled={isLoading}
                    style={{
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(220, 38, 38, 0.4)' : '#FECACA',
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      borderRadius: 20,
                    }}
                  >
                    <Text style={{ fontSize: 12, color: isDark ? colors.accent : '#B91C1C', fontWeight: '600' }}>
                      {suggestion}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Input Bar */}
          <View
            testID="dara-message-composer"
            style={{
              backgroundColor: colors.surface,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: keyboardHeight > 0 ? 12 : Math.max(insets.bottom, 12),
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
                borderRadius: 16,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <TextInput
                value={inputText}
                onChangeText={setInputText}
                placeholder="Magtanong kay DARA..."
                placeholderTextColor={colors.textSecondary}
                style={{
                  flex: 1,
                  fontSize: 12,
                  color: colors.text,
                  maxHeight: 96,
                  paddingVertical: 6,
                }}
                multiline={true}
                maxLength={1000}
                editable={!isLoading}
                onSubmitEditing={() => handleSend()}
              />
              <TouchableOpacity
                onPress={() => handleSend()}
                accessibilityRole="button"
                accessibilityLabel="Send message to DARA"
                disabled={!inputText.trim() || isLoading}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginLeft: 8,
                  backgroundColor: inputText.trim() && !isLoading ? '#DC2626' : (isDark ? 'rgba(255, 255, 255, 0.1)' : '#CBD5E1'),
                }}
              >
                <MaterialIcons name="send" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
