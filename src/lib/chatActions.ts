export interface ChatActionUser {
  id: string;
  starterSeeded?: boolean;
}

export interface ChatActionMessage {
  id: string;
  chatId: string;
  senderId: string;
  deletedFor?: string[];
  deletedForEveryone?: boolean;
  readBy: string[];
}

export interface ChatActionRoom {
  id: string;
  name: string;
  isGroup: boolean;
  memberIds: string[];
  leftUserIds?: string[];
  deletedFor?: string[];
  updatedAt: number;
}

export interface ChatActionStore<
  U extends ChatActionUser = ChatActionUser,
  C extends ChatActionRoom = ChatActionRoom,
  M extends ChatActionMessage = ChatActionMessage,
> {
  users: Record<string, U>;
  chats: Record<string, C>;
  messages: Record<string, M[]>;
}

export function userCanAccessChat(chat: ChatActionRoom | undefined, userId: string): boolean {
  if (!chat || !userId) return false;
  if (chat.deletedFor?.includes(userId)) return false;
  if (chat.leftUserIds?.includes(userId)) return false;
  return chat.memberIds.includes('*') || chat.memberIds.includes(userId);
}

export function shouldSeedStarterChat(user: ChatActionUser | undefined): boolean {
  return !user?.starterSeeded;
}

export function restoreDirectChatForUser(chat: ChatActionRoom, userId: string, now = Date.now()): boolean {
  if (!chat.deletedFor?.includes(userId)) return false;
  chat.deletedFor = chat.deletedFor.filter((id) => id !== userId);
  if (chat.deletedFor.length === 0) {
    delete chat.deletedFor;
  }
  chat.updatedAt = now;
  return true;
}

export function applyDeleteDirectChat<
  U extends ChatActionUser,
  C extends ChatActionRoom,
  M extends ChatActionMessage,
>(
  store: ChatActionStore<U, C, M>,
  chatId: string,
  userId: string
): { ok: true; targets: string[]; removedGlobally: boolean } | { ok: false; error: string; status: number } {
  const chat = store.chats[chatId];
  if (!chat || !userCanAccessChat(chat, userId)) {
    return { ok: false, error: 'Chat not found.', status: 404 };
  }
  if (chat.isGroup) {
    return { ok: false, error: 'Use group leave or delete for group chats.', status: 400 };
  }

  if (!chat.deletedFor) chat.deletedFor = [];
  if (!chat.deletedFor.includes(userId)) {
    chat.deletedFor.push(userId);
  }

  const msgs = store.messages[chatId] || [];
  for (const msg of msgs) {
    if (!msg.deletedFor) msg.deletedFor = [];
    if (!msg.deletedFor.includes(userId)) {
      msg.deletedFor.push(userId);
    }
  }

  const allHumanMembersDeleted = chat.memberIds
    .filter((id) => id !== '*')
    .every((id) => {
      const isSeedOrContact = id.startsWith('contact-') || id.startsWith('num-');
      return isSeedOrContact || Boolean(chat.deletedFor?.includes(id));
    });

  if (allHumanMembersDeleted) {
    delete store.chats[chatId];
    delete store.messages[chatId];
    return { ok: true, targets: [userId], removedGlobally: true };
  }

  return { ok: true, targets: [userId], removedGlobally: false };
}

export function applyLeaveGroup<
  U extends ChatActionUser,
  C extends ChatActionRoom,
  M extends ChatActionMessage,
>(
  store: ChatActionStore<U, C, M>,
  chatId: string,
  userId: string
):
  | { ok: true; targets: string[]; chat: C; notifyTargets: string[] | 'all' }
  | { ok: false; error: string; status: number } {
  const chat = store.chats[chatId];
  if (!chat || !userCanAccessChat(chat, userId)) {
    return { ok: false, error: 'Group not found.', status: 404 };
  }
  if (!chat.isGroup) {
    return { ok: false, error: 'Direct chats cannot be left; delete the chat instead.', status: 400 };
  }

  if (!chat.leftUserIds) chat.leftUserIds = [];
  if (!chat.leftUserIds.includes(userId)) {
    chat.leftUserIds.push(userId);
  }
  chat.memberIds = chat.memberIds.filter((id) => id !== userId);

  const notifyTargets: string[] | 'all' = chat.memberIds.includes('*')
    ? 'all'
    : chat.memberIds.filter((id) => !chat.leftUserIds?.includes(id));

  return { ok: true, targets: [userId], chat, notifyTargets };
}

export function applyDeleteGroup<
  U extends ChatActionUser,
  C extends ChatActionRoom,
  M extends ChatActionMessage,
>(
  store: ChatActionStore<U, C, M>,
  chatId: string,
  userId: string
):
  | { ok: true; targets: string[] | 'all' }
  | { ok: false; error: string; status: number } {
  const chat = store.chats[chatId];
  if (!chat || !userCanAccessChat(chat, userId)) {
    return { ok: false, error: 'Group not found.', status: 404 };
  }
  if (!chat.isGroup) {
    return { ok: false, error: 'Use direct chat delete for individual chats.', status: 400 };
  }

  const targets: string[] | 'all' = chat.memberIds.includes('*')
    ? 'all'
    : chat.memberIds.filter((id) => !chat.leftUserIds?.includes(id));

  delete store.chats[chatId];
  delete store.messages[chatId];

  return { ok: true, targets };
}

export function removeChatFromClientState<
  C extends { id: string },
  M,
>(params: {
  chats: C[];
  messagesByChat: Record<string, M[]>;
  activeChatId: string | null;
  chatId: string;
}): {
  chats: C[];
  messagesByChat: Record<string, M[]>;
  activeChatId: string | null;
} {
  const chats = params.chats.filter((c) => c.id !== params.chatId);
  const { [params.chatId]: _removed, ...restMessages } = params.messagesByChat;
  const activeChatId = params.activeChatId === params.chatId ? null : params.activeChatId;
  return {
    chats,
    messagesByChat: restMessages,
    activeChatId,
  };
}
