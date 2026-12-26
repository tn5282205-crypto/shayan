export type MessageType = 'text' | 'image' | 'audio' | 'call';

export type CallKind = 'voice' | 'video';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  photoUrl: string;
  about?: string;
  online?: boolean;
  lastSeen?: number;
}

export interface CallInvite {
  kind: CallKind;
  roomName: string;
  roomUrl: string;
  startedBy: string;
}

export interface ChatMessage {
  id: string;
  clientTempId?: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderPhotoUrl: string;
  type: MessageType;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDuration?: number;
  call?: CallInvite;
  createdAt: number;
  readBy: string[];
  deletedForEveryone?: boolean;
  deletedFor?: string[];
  status?: 'sending' | 'sent' | 'error';
}

export interface ChatRoom {
  id: string;
  name: string;
  isGroup: boolean;
  avatarUrl?: string;
  memberIds: string[];
  leftUserIds?: string[];
  deletedFor?: string[];
  description?: string;
  createdAt: number;
  updatedAt: number;
  lastMessage?: ChatMessage | null;
  unreadCount: number;
}

export interface BootstrapPayload {
  user: UserProfile;
  users: UserProfile[];
  chats: ChatRoom[];
  messagesByChat: Record<string, ChatMessage[]>;
}

export interface ActiveCall {
  chatId: string;
  chatName: string;
  kind: CallKind;
  roomName: string;
  roomUrl: string;
  startedAt: number;
}

export type ServerWsEvent =
  | { type: 'message:created'; message: ChatMessage; chat: Omit<ChatRoom, 'unreadCount'> }
  | {
      type: 'message:deleted';
      chatId: string;
      messageId: string;
      scope: 'me' | 'everyone';
      userId: string;
      message?: ChatMessage;
    }
  | { type: 'chat:created'; chat: Omit<ChatRoom, 'unreadCount'> }
  | {
      type: 'chat:updated';
      chat: Omit<ChatRoom, 'unreadCount' | 'lastMessage'>;
    }
  | {
      type: 'chat:deleted';
      chatId: string;
      userId: string;
      scope: 'me' | 'leave' | 'everyone';
    }
  | { type: 'chat:read'; chatId: string; userId: string }
  | { type: 'presence:update'; onlineUserIds: string[]; users: UserProfile[] }
  | { type: 'typing'; chatId: string; userId: string; userName: string; isTyping: boolean }
  | { type: 'pong' };
