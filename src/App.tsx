import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { CallModal } from './components/CallModal';
import { ChatWindow } from './components/ChatWindow';
import { DeleteChatModal, type ChatActionTarget } from './components/DeleteChatModal';
import { DeleteMessageModal } from './components/DeleteMessageModal';
import { ImageLightbox } from './components/ImageLightbox';
import { LoginScreen } from './components/LoginScreen';
import { NewChatModal } from './components/NewChatModal';
import { ProfileBadgeModal } from './components/ProfileBadgeModal';
import { SetupGuideModal } from './components/SetupGuideModal';
import { Sidebar } from './components/Sidebar';
import { APP_LOGO_URL, resolveDisplayName } from './lib/brand';
import { removeChatFromClientState } from './lib/chatActions';
import { buildJitsiRoom } from './lib/format';
import {
  apiAddContactByNumber,
  apiBootstrap,
  apiCreateChat,
  apiCreateSession,
  apiDeleteChat,
  apiDeleteMessage,
  apiLeaveGroup,
  apiMarkChatRead,
  apiSendMessage,
  RealtimeClient,
} from './lib/ws';
import type {
  ActiveCall,
  CallInvite,
  CallKind,
  ChatMessage,
  ChatRoom,
  ServerWsEvent,
  UserProfile,
} from './types';

const SESSION_KEY = 'vervechat_user_session';

function readSavedSession(): UserProfile | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    return parsed?.id && parsed?.name && parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [chats, setChats] = useState<ChatRoom[]>([]);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>({});
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [typingByChat, setTypingByChat] = useState<Record<string, Record<string, string>>>({});
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [previewImage, setPreviewImage] = useState<ChatMessage | null>(null);
  const [messageToDelete, setMessageToDelete] = useState<ChatMessage | null>(null);
  const [chatActionTarget, setChatActionTarget] = useState<ChatActionTarget | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [showProfileBadge, setShowProfileBadge] = useState(false);

  const clientRef = useRef<RealtimeClient | null>(null);
  const activeChatRef = useRef<string | null>(null);
  const currentUserRef = useRef<UserProfile | null>(null);

  useEffect(() => {
    activeChatRef.current = activeChatId;
  }, [activeChatId]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const hydrateWorkspace = useCallback(async (user: UserProfile) => {
    const payload = await apiBootstrap(user.id);
    setCurrentUser(payload.user);
    setUsers(payload.users);
    setChats(payload.chats);
    setMessagesByChat(payload.messagesByChat);
    setActiveChatId((prev) => {
      if (prev && payload.chats.some((c) => c.id === prev)) return prev;
      return window.innerWidth >= 768 ? payload.chats[0]?.id || null : null;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = readSavedSession();
      if (!saved) {
        if (!cancelled) setBooting(false);
        return;
      }
      try {
        const normalized: UserProfile = {
          ...saved,
          name: resolveDisplayName(saved.name, saved.email),
          photoUrl: APP_LOGO_URL,
        };
        const refreshed = await apiCreateSession(normalized);
        if (!cancelled) {
          const finalUser: UserProfile = {
            ...refreshed,
            name: resolveDisplayName(refreshed.name, refreshed.email),
            photoUrl: refreshed.photoUrl || APP_LOGO_URL,
          };
          window.localStorage.setItem(SESSION_KEY, JSON.stringify(finalUser));
          await hydrateWorkspace(finalUser);
        }
      } catch {
        window.localStorage.removeItem(SESSION_KEY);
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateWorkspace]);

  const handleWsEvent = useCallback((event: ServerWsEvent) => {
    const me = currentUserRef.current;
    if (!me) return;

    if (event.type === 'presence:update') {
      setUsers(event.users);
      return;
    }

    if (event.type === 'chat:created') {
      setChats((prev) => {
        if (prev.some((c) => c.id === event.chat.id)) return prev;
        return [{ ...event.chat, unreadCount: 0 }, ...prev];
      });
      setMessagesByChat((prev) =>
        prev[event.chat.id] ? prev : { ...prev, [event.chat.id]: [] }
      );
      return;
    }

    if (event.type === 'chat:updated') {
      setChats((prev) =>
        prev.map((c) => (c.id === event.chat.id ? { ...c, ...event.chat } : c))
      );
      return;
    }

    if (event.type === 'chat:deleted') {
      if (event.scope !== 'everyone' && event.userId !== me.id) return;
      setChats((prev) => prev.filter((c) => c.id !== event.chatId));
      setMessagesByChat((prev) => {
        if (!prev[event.chatId]) return prev;
        const { [event.chatId]: _removed, ...rest } = prev;
        return rest;
      });
      setTypingByChat((prev) => {
        if (!prev[event.chatId]) return prev;
        const { [event.chatId]: _removed, ...rest } = prev;
        return rest;
      });
      setActiveChatId((prev) => (prev === event.chatId ? null : prev));
      setMessageToDelete((prev) => (prev?.chatId === event.chatId ? null : prev));
      setPreviewImage((prev) => (prev?.chatId === event.chatId ? null : prev));
      return;
    }

    if (event.type === 'chat:read') {
      setMessagesByChat((prev) => {
        const list = prev[event.chatId];
        if (!list) return prev;
        return {
          ...prev,
          [event.chatId]: list.map((m) =>
            m.readBy.includes(event.userId)
              ? m
              : { ...m, readBy: [...m.readBy, event.userId] }
          ),
        };
      });
      if (event.userId === me.id) {
        setChats((prev) =>
          prev.map((c) => (c.id === event.chatId ? { ...c, unreadCount: 0 } : c))
        );
      }
      return;
    }

    if (event.type === 'typing') {
      if (event.userId === me.id) return;
      setTypingByChat((prev) => {
        const room = { ...(prev[event.chatId] || {}) };
        if (event.isTyping) {
          room[event.userId] = event.userName;
        } else {
          delete room[event.userId];
        }
        return { ...prev, [event.chatId]: room };
      });
      return;
    }

    if (event.type === 'message:created') {
      const msg = event.message;
      const isViewing = activeChatRef.current === msg.chatId;

      setMessagesByChat((prev) => {
        const existing = prev[msg.chatId] || [];
        if (existing.some((m) => m.id === msg.id)) return prev;
        const tempIdx = msg.clientTempId
          ? existing.findIndex((m) => m.clientTempId === msg.clientTempId)
          : -1;
        const nextList =
          tempIdx >= 0
            ? existing.map((m, i) => (i === tempIdx ? { ...msg, status: 'sent' as const } : m))
            : [...existing, { ...msg, status: 'sent' as const }];
        return { ...prev, [msg.chatId]: nextList };
      });

      setChats((prev) => {
        const exists = prev.find((c) => c.id === event.chat.id);
        const unreadIncrement = msg.senderId !== me.id && !isViewing ? 1 : 0;
        const updatedChat: ChatRoom = exists
          ? {
              ...exists,
              ...event.chat,
              unreadCount: isViewing ? 0 : exists.unreadCount + unreadIncrement,
            }
          : { ...event.chat, unreadCount: unreadIncrement };
        return [updatedChat, ...prev.filter((c) => c.id !== event.chat.id)].sort(
          (a, b) => b.updatedAt - a.updatedAt
        );
      });

      if (msg.senderId !== me.id && isViewing) {
        void apiMarkChatRead(msg.chatId, me.id);
      }

      setTypingByChat((prev) => {
        const room = prev[msg.chatId];
        if (!room || !room[msg.senderId]) return prev;
        const nextRoom = { ...room };
        delete nextRoom[msg.senderId];
        return { ...prev, [msg.chatId]: nextRoom };
      });
      return;
    }

    if (event.type === 'message:deleted') {
      const { chatId, messageId, scope, userId, message } = event;
      if (scope === 'me' && userId !== me.id) return;

      setMessagesByChat((prev) => {
        const existing = prev[chatId] || [];
        const updatedList =
          scope === 'me'
            ? existing.filter((m) => m.id !== messageId)
            : existing.map((m) =>
                m.id === messageId
                  ? {
                      ...(message || m),
                      deletedForEveryone: true,
                      type: 'text' as const,
                      text: 'This message was deleted',
                      imageUrl: undefined,
                      audioUrl: undefined,
                      audioDuration: undefined,
                      call: undefined,
                    }
                  : m
              );

        setChats((prevChats) =>
          prevChats.map((c) => {
            if (c.id !== chatId) return c;
            const lastMessage =
              updatedList.length > 0 ? updatedList[updatedList.length - 1] : null;
            const unreadCount = updatedList.filter(
              (m) =>
                m.senderId !== me.id &&
                !m.readBy.includes(me.id) &&
                !m.deletedForEveryone
            ).length;
            return { ...c, lastMessage, unreadCount };
          })
        );

        return { ...prev, [chatId]: updatedList };
      });
    }
  }, []);

  useEffect(() => {
    if (!currentUser) {
      clientRef.current?.disconnect();
      clientRef.current = null;
      return;
    }
    const client = new RealtimeClient();
    clientRef.current = client;
    const unsubscribe = client.onEvent(handleWsEvent);
    client.connect(currentUser.id);
    return () => {
      unsubscribe();
      client.disconnect();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [currentUser?.id, handleWsEvent]);

  const handleSignedIn = async (user: UserProfile) => {
    const normalized: UserProfile = {
      ...user,
      name: resolveDisplayName(user.name, user.email),
      photoUrl: user.photoUrl || APP_LOGO_URL,
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(normalized));
    setCurrentUser(normalized);
    await hydrateWorkspace(normalized);
  };

  const handleSignOut = () => {
    clientRef.current?.disconnect();
    window.localStorage.removeItem(SESSION_KEY);
    setCurrentUser(null);
    setUsers([]);
    setChats([]);
    setMessagesByChat({});
    setActiveChatId(null);
    setActiveCall(null);
  };

  const handleSelectChat = (chatId: string) => {
    setActiveChatId(chatId);
    if (!currentUser) return;
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
    );
    void apiMarkChatRead(chatId, currentUser.id);
  };

  const sendMessageWithOptimism = async (params: {
    type: 'text' | 'image' | 'audio' | 'call';
    text: string;
    imageUrl?: string;
    audioUrl?: string;
    audioDuration?: number;
    call?: CallInvite;
  }) => {
    if (!currentUser || !activeChatId) return;
    const clientTempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimistic: ChatMessage = {
      id: clientTempId,
      clientTempId,
      chatId: activeChatId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderPhotoUrl: currentUser.photoUrl,
      type: params.type,
      text: params.text,
      imageUrl: params.imageUrl,
      audioUrl: params.audioUrl,
      audioDuration: params.audioDuration,
      call: params.call,
      createdAt: Date.now(),
      readBy: [currentUser.id],
      status: 'sending',
    };

    setMessagesByChat((prev) => ({
      ...prev,
      [activeChatId]: [...(prev[activeChatId] || []), optimistic],
    }));

    try {
      const saved = await apiSendMessage({
        chatId: activeChatId,
        senderId: currentUser.id,
        type: params.type,
        text: params.text,
        imageUrl: params.imageUrl,
        audioUrl: params.audioUrl,
        audioDuration: params.audioDuration,
        call: params.call,
        clientTempId,
      });
      setMessagesByChat((prev) => {
        const list = prev[activeChatId] || [];
        if (list.some((m) => m.id === saved.id)) {
          return {
            ...prev,
            [activeChatId]: list.filter((m) => m.id !== clientTempId),
          };
        }
        return {
          ...prev,
          [activeChatId]: list.map((m) =>
            m.clientTempId === clientTempId ? { ...saved, status: 'sent' } : m
          ),
        };
      });
      setChats((prev) =>
        prev
          .map((c) =>
            c.id === activeChatId
              ? { ...c, updatedAt: saved.createdAt, lastMessage: saved }
              : c
          )
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
    } catch (err) {
      setMessagesByChat((prev) => ({
        ...prev,
        [activeChatId]: (prev[activeChatId] || []).filter((m) => m.id !== clientTempId),
      }));
      throw err;
    }
  };

  const handleTypingChange = useCallback(
    (isTyping: boolean) => {
      if (!activeChatId) return;
      clientRef.current?.sendTyping(activeChatId, isTyping);
    },
    [activeChatId]
  );

  const handleStartCall = (kind: CallKind) => {
    if (!activeChat || !currentUser) return;
    const { roomName, roomUrl } = buildJitsiRoom(activeChat.id, kind, currentUser.name);
    const invite: CallInvite = {
      kind,
      roomName,
      roomUrl,
      startedBy: currentUser.name,
    };
    setActiveCall({
      chatId: activeChat.id,
      chatName: activeChat.name,
      kind,
      roomName,
      roomUrl,
      startedAt: Date.now(),
    });
    void sendMessageWithOptimism({
      type: 'call',
      text: `${kind === 'voice' ? 'Voice' : 'Video'} call · ${roomName}`,
      call: invite,
    }).catch(() => {
      // Keep the active Jitsi room open even if posting the chat invite fails
    });
  };

  const handleJoinCall = (call: CallInvite, chatName: string) => {
    if (!activeChatId) return;
    setActiveCall({
      chatId: activeChatId,
      chatName,
      kind: call.kind,
      roomName: call.roomName,
      roomUrl: call.roomUrl,
      startedAt: Date.now(),
    });
  };

  const handleStartDirectChat = async (peerId: string) => {
    if (!currentUser) return;
    const { chat, messages } = await apiCreateChat({
      userId: currentUser.id,
      isGroup: false,
      peerId,
    });
    setChats((prev) =>
      [chat, ...prev.filter((c) => c.id !== chat.id)].sort((a, b) => b.updatedAt - a.updatedAt)
    );
    setMessagesByChat((prev) => ({ ...prev, [chat.id]: messages }));
    setActiveChatId(chat.id);
  };

  const handleCreateGroup = async (name: string, memberIds: string[]) => {
    if (!currentUser) return;
    const { chat, messages } = await apiCreateChat({
      userId: currentUser.id,
      isGroup: true,
      name,
      memberIds,
    });
    setChats((prev) =>
      [chat, ...prev.filter((c) => c.id !== chat.id)].sort((a, b) => b.updatedAt - a.updatedAt)
    );
    setMessagesByChat((prev) => ({ ...prev, [chat.id]: messages }));
    setActiveChatId(chat.id);
  };

  const handleAddByNumber = async (phoneNumber: string, name?: string) => {
    if (!currentUser) return;
    const { contact, chat, messages } = await apiAddContactByNumber({
      userId: currentUser.id,
      phoneNumber,
      name,
    });
    setUsers((prev) => {
      const idx = prev.findIndex((u) => u.id === contact.id);
      if (idx >= 0) {
        return prev.map((u, i) => (i === idx ? contact : u));
      }
      return [...prev, contact];
    });
    setChats((prev) =>
      [chat, ...prev.filter((c) => c.id !== chat.id)].sort((a, b) => b.updatedAt - a.updatedAt)
    );
    setMessagesByChat((prev) => ({ ...prev, [chat.id]: messages }));
    setActiveChatId(chat.id);
  };

  const handleConfirmDeleteMessage = async (scope: 'me' | 'everyone') => {
    if (!currentUser || !messageToDelete) return;
    const target = messageToDelete;
    await apiDeleteMessage({
      chatId: target.chatId,
      messageId: target.id,
      userId: currentUser.id,
      scope,
    });
    if (previewImage?.id === target.id) {
      setPreviewImage(null);
    }
    setMessageToDelete(null);
  };

  const handleConfirmChatAction = async (target: ChatActionTarget) => {
    if (!currentUser) return;
    if (target.mode === 'leave-group') {
      await apiLeaveGroup({ chatId: target.chat.id, userId: currentUser.id });
    } else {
      await apiDeleteChat({ chatId: target.chat.id, userId: currentUser.id });
    }
    const next = removeChatFromClientState({
      chats,
      messagesByChat,
      activeChatId,
      chatId: target.chat.id,
    });
    setChats(next.chats);
    setMessagesByChat(next.messagesByChat);
    setActiveChatId(next.activeChatId);
    setTypingByChat((prev) => {
      if (!prev[target.chat.id]) return prev;
      const { [target.chat.id]: _removed, ...rest } = prev;
      return rest;
    });
    if (messageToDelete?.chatId === target.chat.id) setMessageToDelete(null);
    if (previewImage?.chatId === target.chat.id) setPreviewImage(null);
    setChatActionTarget(null);
  };

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  const typingNamesByChat = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [chatId, userMap] of Object.entries(typingByChat)) {
      out[chatId] = Object.values(userMap);
    }
    return out;
  }, [typingByChat]);

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#008069]">
          <img
            src={APP_LOGO_URL}
            alt="VerveChat logo"
            className="h-10 w-10 rounded-full object-cover ring-2 ring-[#008069]/20"
          />
          <span className="text-sm font-medium text-[#54656F]">Loading VerveChat…</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginScreen
          onSignedIn={handleSignedIn}
          onOpenSetupGuide={() => setShowSetupGuide(true)}
        />
        <SetupGuideModal open={showSetupGuide} onClose={() => setShowSetupGuide(false)} />
      </>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F0F2F5] flex">
      <div className={`${activeChat ? 'hidden md:flex' : 'flex'} h-full w-full md:w-auto`}>
        <Sidebar
          currentUser={currentUser}
          users={users}
          chats={chats}
          activeChatId={activeChatId}
          typingByChat={typingNamesByChat}
          onSelectChat={handleSelectChat}
          onNewChat={() => setShowNewChat(true)}
          onOpenSetupGuide={() => setShowSetupGuide(true)}
          onOpenProfileBadge={() => setShowProfileBadge(true)}
          onSignOut={handleSignOut}
          onRequestChatAction={(chat, displayName, mode) =>
            setChatActionTarget({ chat, displayName, mode })
          }
        />
      </div>

      <main className={`${activeChat ? 'flex' : 'hidden md:flex'} flex-1 h-full min-w-0`}>
        {activeChat ? (
          <ChatWindow
            currentUser={currentUser}
            users={users}
            chat={activeChat}
            messages={messagesByChat[activeChat.id] || []}
            typingUsers={typingNamesByChat[activeChat.id] || []}
            onBackMobile={() => setActiveChatId(null)}
            onSendText={(text) => sendMessageWithOptimism({ type: 'text', text })}
            onSendImage={(imageUrl, caption) =>
              sendMessageWithOptimism({ type: 'image', text: caption, imageUrl })
            }
            onSendAudio={(audioUrl, durationSec) =>
              sendMessageWithOptimism({
                type: 'audio',
                text: 'Voice message',
                audioUrl,
                audioDuration: durationSec,
              })
            }
            onStartCall={handleStartCall}
            onJoinCall={handleJoinCall}
            onTypingChange={handleTypingChange}
            onPreviewImage={setPreviewImage}
            onRequestDelete={setMessageToDelete}
          />
        ) : (
          <div className="flex-1 wa-wallpaper flex items-center justify-center p-8">
            <div className="max-w-md text-center bg-white/95 p-8 rounded-2xl border border-[#E9EDEF] shadow-sm">
              <img
                src={APP_LOGO_URL}
                alt="VerveChat logo"
                className="h-16 w-16 mx-auto rounded-full object-cover ring-2 ring-[#008069]/20 shadow-sm"
              />
              <h2 className="mt-5 text-xl font-semibold text-[#111B21]">
                Select a conversation
              </h2>
              <p className="mt-2 text-sm text-[#667781] leading-relaxed">
                Pick a chat on the left to send real-time messages, share images, or start a voice or video call.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="h-10 px-4 rounded-xl bg-[#008069] hover:bg-[#016B57] text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  New chat
                </button>
                <button
                  type="button"
                  onClick={() => setShowSetupGuide(true)}
                  className="h-10 px-4 rounded-xl border border-[#D1D7DB] hover:bg-[#F0F2F5] text-[#54656F] text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Firebase guide</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <NewChatModal
        open={showNewChat}
        currentUser={currentUser}
        users={users}
        onClose={() => setShowNewChat(false)}
        onStartDirectChat={handleStartDirectChat}
        onCreateGroup={handleCreateGroup}
        onAddByNumber={handleAddByNumber}
      />

      <DeleteMessageModal
        message={messageToDelete}
        currentUserId={currentUser.id}
        onCancel={() => setMessageToDelete(null)}
        onConfirm={handleConfirmDeleteMessage}
      />

      <DeleteChatModal
        target={chatActionTarget}
        onCancel={() => setChatActionTarget(null)}
        onConfirm={handleConfirmChatAction}
      />

      <ProfileBadgeModal
        open={showProfileBadge}
        user={currentUser}
        onClose={() => setShowProfileBadge(false)}
      />
      <SetupGuideModal open={showSetupGuide} onClose={() => setShowSetupGuide(false)} />
      <ImageLightbox message={previewImage} onClose={() => setPreviewImage(null)} />
      <CallModal call={activeCall} onEndCall={() => setActiveCall(null)} />
    </div>
  );
}
