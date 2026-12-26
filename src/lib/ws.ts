import type { BootstrapPayload, CallInvite, ChatMessage, ChatRoom, ServerWsEvent, UserProfile } from '../types';

export async function apiCreateSession(profile: {
  id?: string;
  name: string;
  email: string;
  photoUrl?: string;
  about?: string;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not sign in.');
  }
  return data.user as UserProfile;
}

export async function apiBootstrap(userId: string): Promise<BootstrapPayload> {
  const res = await fetch(`/api/bootstrap?userId=${encodeURIComponent(userId)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not load chats.');
  }
  return data as BootstrapPayload;
}

export async function apiUploadImage(file: File): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    throw new Error('Please choose a PNG, JPEG, WebP, or GIF image.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Images must be smaller than 8 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl, mimeType: file.type, fileName: file.name }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Image upload failed.');
  }
  return data.url as string;
}

export async function apiUploadAudio(blob: Blob): Promise<string> {
  if (blob.size === 0) {
    throw new Error('Recording is empty. Try speaking a bit longer.');
  }
  if (blob.size > 10 * 1024 * 1024) {
    throw new Error('Voice note must be smaller than 10 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });

  const mimeType = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
  const res = await fetch('/api/uploads/audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl, mimeType }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Voice note upload failed.');
  }
  return data.url as string;
}

export async function apiAddContactByNumber(params: {
  userId: string;
  phoneNumber: string;
  name?: string;
}): Promise<{ contact: UserProfile; chat: ChatRoom; messages: ChatMessage[] }> {
  const res = await fetch('/api/contacts/by-number', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not save contact number.');
  }
  return data;
}

export async function apiCreateChat(params: {
  userId: string;
  isGroup: boolean;
  peerId?: string;
  name?: string;
  memberIds?: string[];
}): Promise<{ chat: ChatRoom; messages: ChatMessage[] }> {
  const res = await fetch('/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not create conversation.');
  }
  return data;
}

export async function apiSendMessage(params: {
  chatId: string;
  senderId: string;
  type: 'text' | 'image' | 'audio' | 'call';
  text?: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDuration?: number;
  call?: CallInvite;
  clientTempId?: string;
}): Promise<ChatMessage> {
  const res = await fetch(`/api/chats/${encodeURIComponent(params.chatId)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Message failed to send.');
  }
  return data.message as ChatMessage;
}

export async function apiMarkChatRead(chatId: string, userId: string): Promise<void> {
  await fetch(`/api/chats/${encodeURIComponent(chatId)}/read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
}

export async function apiDeleteMessage(params: {
  chatId: string;
  messageId: string;
  userId: string;
  scope: 'me' | 'everyone';
}): Promise<{ ok: boolean; scope: 'me' | 'everyone'; message?: ChatMessage }> {
  const res = await fetch(
    `/api/chats/${encodeURIComponent(params.chatId)}/messages/${encodeURIComponent(params.messageId)}/delete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: params.userId, scope: params.scope }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not delete message.');
  }
  return data;
}

export async function apiDeleteChat(params: {
  chatId: string;
  userId: string;
}): Promise<{ ok: boolean; scope: 'me' | 'everyone'; chatId: string }> {
  const res = await fetch(`/api/chats/${encodeURIComponent(params.chatId)}/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: params.userId }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not delete chat.');
  }
  return data;
}

export async function apiLeaveGroup(params: {
  chatId: string;
  userId: string;
}): Promise<{ ok: boolean; scope: 'leave'; chatId: string }> {
  const res = await fetch(`/api/chats/${encodeURIComponent(params.chatId)}/leave`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: params.userId }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not leave group.');
  }
  return data;
}

export class RealtimeClient {
  private ws: WebSocket | null = null;
  private userId: string | null = null;
  private listeners = new Set<(event: ServerWsEvent) => void>();
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private backoffMs = 800;
  private closedManually = false;

  onEvent(cb: (event: ServerWsEvent) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  connect(userId: string): void {
    this.userId = userId;
    this.closedManually = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  sendTyping(chatId: string, isTyping: boolean): void {
    this.send({ type: 'typing', chatId, isTyping });
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private openSocket(): void {
    if (this.closedManually || !this.userId) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.backoffMs = 800;
      if (this.userId) {
        this.send({ type: 'join', userId: this.userId });
      }
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.send({ type: 'ping' }), 25_000);
    };

    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as ServerWsEvent;
        if (parsed.type === 'pong') return;
        for (const cb of this.listeners) cb(parsed);
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.ws = null;
      if (!this.closedManually) {
        const delay = this.backoffMs;
        this.backoffMs = Math.min(8000, Math.round(this.backoffMs * 1.6));
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }
}
