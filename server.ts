import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  applyDeleteDirectChat,
  applyDeleteGroup,
  applyLeaveGroup,
  restoreDirectChatForUser,
  shouldSeedStarterChat,
  userCanAccessChat,
} from './src/lib/chatActions.ts';

interface UserRecord {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  photoUrl: string;
  about: string;
  lastSeen: number;
  starterSeeded?: boolean;
}

interface CallInvite {
  kind: 'voice' | 'video';
  roomName: string;
  roomUrl: string;
  startedBy: string;
}

interface MessageRecord {
  id: string;
  clientTempId?: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderPhotoUrl: string;
  type: 'text' | 'image' | 'audio' | 'call';
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDuration?: number;
  call?: CallInvite;
  createdAt: number;
  readBy: string[];
  deletedForEveryone?: boolean;
  deletedFor?: string[];
}

interface ChatRecord {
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
}

interface PersistedState {
  users: Record<string, UserRecord>;
  chats: Record<string, ChatRecord>;
  messages: Record<string, MessageRecord[]>;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const SAFE_UPLOAD_FILE = /^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif|webm|ogg|mp4|m4a|mp3|wav)$/;
const ALLOWED_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const ALLOWED_AUDIO_EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const APP_LOGO_URL = '/assets/aistudio/3e1e7a4c-2f96-4f59-bbda-ba910896ebfe_7d5eb489.webp';
const LEGACY_DEMO_AVATAR_RE = /\/src\/assets\/images\/avatar_(?:maya|marcus|priya)_[^"'\\]+/i;
const LEGACY_TARIQ_RE = /\bTariq(?:\s+Nawaz)?\b/gi;

function createSeedState(): PersistedState {
  const now = Date.now();
  const min = 60_000;

  const maya: UserRecord = {
    id: 'contact-maya',
    name: 'Maya Lin',
    email: 'maya.lin@studio.example',
    photoUrl: APP_LOGO_URL,
    about: 'Product design & weekend hiking',
    lastSeen: now - 4 * min,
  };
  const marcus: UserRecord = {
    id: 'contact-marcus',
    name: 'Marcus Reid',
    email: 'marcus.reid@studio.example',
    photoUrl: APP_LOGO_URL,
    about: 'Building calm web software',
    lastSeen: now - 18 * min,
  };
  const priya: UserRecord = {
    id: 'contact-priya',
    name: 'Priya Patel',
    email: 'priya.patel@studio.example',
    photoUrl: APP_LOGO_URL,
    about: 'Architecture, coffee & books',
    lastSeen: now - 42 * min,
  };

  const loungeChat: ChatRecord = {
    id: 'group-general-lounge',
    name: 'General Lounge',
    isGroup: true,
    memberIds: ['*', maya.id, marcus.id, priya.id],
    description: 'Open room for everyone who signs in to VerveChat.',
    createdAt: now - 180 * min,
    updatedAt: now - 6 * min,
  };

  const designChat: ChatRecord = {
    id: 'group-design-studio',
    name: 'Design Studio',
    isGroup: true,
    memberIds: ['*', maya.id, priya.id],
    description: 'Share screenshots, sketches, and quick call links.',
    createdAt: now - 120 * min,
    updatedAt: now - 28 * min,
  };

  const loungeMessages: MessageRecord[] = [
    {
      id: 'seed-msg-1',
      chatId: loungeChat.id,
      senderId: maya.id,
      senderName: maya.name,
      senderPhotoUrl: maya.photoUrl,
      type: 'text',
      text: 'Welcome to VerveChat! Open this link on a second device or browser tab to send messages in real time.',
      createdAt: now - 22 * min,
      readBy: [maya.id, marcus.id, priya.id],
    },
    {
      id: 'seed-msg-2',
      chatId: loungeChat.id,
      senderId: marcus.id,
      senderName: marcus.name,
      senderPhotoUrl: marcus.photoUrl,
      type: 'text',
      text: 'You can also share images with the attachment button or start a Jitsi voice or video call from the chat header.',
      createdAt: now - 6 * min,
      readBy: [maya.id, marcus.id],
    },
  ];

  const designMessages: MessageRecord[] = [
    {
      id: 'seed-msg-3',
      chatId: designChat.id,
      senderId: priya.id,
      senderName: priya.name,
      senderPhotoUrl: priya.photoUrl,
      type: 'text',
      text: 'Dropped our updated color tokens and spacing notes here—let us hop on a quick video call whenever you are ready.',
      createdAt: now - 28 * min,
      readBy: [priya.id, maya.id],
    },
  ];

  return {
    users: {
      [maya.id]: maya,
      [marcus.id]: marcus,
      [priya.id]: priya,
    },
    chats: {
      [loungeChat.id]: loungeChat,
      [designChat.id]: designChat,
    },
    messages: {
      [loungeChat.id]: loungeMessages,
      [designChat.id]: designMessages,
    },
  };
}

function migrateLegacyState(target: PersistedState): boolean {
  let changed = false;

  for (const user of Object.values(target.users)) {
    if (LEGACY_DEMO_AVATAR_RE.test(user.photoUrl || '')) {
      user.photoUrl = APP_LOGO_URL;
      changed = true;
    }
    const nextUserName = (user.name || '').replace(LEGACY_TARIQ_RE, 'Shayan');
    if (
      user.email.toLowerCase() === 'tn5282205@gmail.com' ||
      nextUserName !== user.name
    ) {
      if (user.name !== 'Shayan') {
        user.name = 'Shayan';
        changed = true;
      }
      if (!user.photoUrl) {
        user.photoUrl = APP_LOGO_URL;
        changed = true;
      }
    }
  }

  for (const chat of Object.values(target.chats)) {
    if (chat.avatarUrl && LEGACY_DEMO_AVATAR_RE.test(chat.avatarUrl)) {
      chat.avatarUrl = APP_LOGO_URL;
      changed = true;
    }
  }

  for (const list of Object.values(target.messages)) {
    for (const msg of list) {
      if (LEGACY_DEMO_AVATAR_RE.test(msg.senderPhotoUrl || '')) {
        msg.senderPhotoUrl = APP_LOGO_URL;
        changed = true;
      }
      const nextSender = (msg.senderName || '').replace(LEGACY_TARIQ_RE, 'Shayan');
      if (nextSender !== msg.senderName) {
        msg.senderName = nextSender;
        changed = true;
      }
      const nextText = (msg.text || '').replace(LEGACY_TARIQ_RE, 'Shayan');
      if (nextText !== msg.text) {
        msg.text = nextText;
        changed = true;
      }
    }
  }

  return changed;
}

function loadState(): PersistedState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && parsed.users && parsed.chats && parsed.messages) {
        if (migrateLegacyState(parsed)) {
          saveStateImmediate(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seed state if file is missing or unreadable
  }
  const seeded = createSeedState();
  saveStateImmediate(seeded);
  return seeded;
}

function saveStateImmediate(target: PersistedState): void {
  try {
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(target), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Ignore transient persistence errors
  }
}

const state = loadState();
let persistTimer: NodeJS.Timeout | null = null;
function scheduleSave(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    saveStateImmediate(state);
  }, 400);
}

const socketsByUser = new Map<string, Set<WebSocket>>();
const userBySocket = new Map<WebSocket, string>();

function getOnlineUserIds(): string[] {
  const ids: string[] = [];
  for (const [userId, sockets] of socketsByUser.entries()) {
    if (sockets.size > 0) ids.push(userId);
  }
  return ids;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function sanitizeUrl(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/aistudio/')
  ) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed) && trimmed.length < 300_000) {
    return trimmed;
  }
  return '';
}

function verifyImageMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'gif') {
    return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
  }
  if (ext === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function verifyAudioMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === 'webm') {
    return (
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    );
  }
  if (ext === 'ogg') {
    return buffer.subarray(0, 4).toString('ascii') === 'OggS';
  }
  if (ext === 'm4a' || ext === 'mp4') {
    return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (ext === 'wav') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WAVE'
    );
  }
  if (ext === 'mp3') {
    if (buffer.subarray(0, 3).toString('ascii') === 'ID3') return true;
    return buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0;
  }
  return false;
}

function getSerializedUsers(): Array<UserRecord & { online: boolean }> {
  const onlineSet = new Set(getOnlineUserIds());
  return Object.values(state.users).map((u) => ({
    ...u,
    online: onlineSet.has(u.id),
  }));
}

function getVisibleMessagesForUser(chatId: string, userId: string): MessageRecord[] {
  const msgs = state.messages[chatId] || [];
  return msgs.filter((m) => !m.deletedFor?.includes(userId));
}

function buildChatSummary(chat: ChatRecord, viewerId: string) {
  const msgs = getVisibleMessagesForUser(chat.id, viewerId);
  const lastMessage = msgs.length > 0 ? msgs[msgs.length - 1] : null;
  const unreadCount = msgs.filter(
    (m) => m.senderId !== viewerId && !m.readBy.includes(viewerId) && !m.deletedForEveryone
  ).length;
  return {
    ...chat,
    lastMessage,
    unreadCount,
  };
}

function broadcastToUsers(targetIds: string[] | 'all', payload: unknown, exclude?: WebSocket): void {
  const encoded = JSON.stringify(payload);
  if (targetIds === 'all') {
    for (const sockets of socketsByUser.values()) {
      for (const ws of sockets) {
        if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
          ws.send(encoded);
        }
      }
    }
    return;
  }
  const seen = new Set<WebSocket>();
  for (const uid of targetIds) {
    const sockets = socketsByUser.get(uid);
    if (!sockets) continue;
    for (const ws of sockets) {
      if (ws !== exclude && !seen.has(ws) && ws.readyState === WebSocket.OPEN) {
        seen.add(ws);
        ws.send(encoded);
      }
    }
  }
}

function broadcastPresence(): void {
  broadcastToUsers('all', {
    type: 'presence:update',
    onlineUserIds: getOnlineUserIds(),
    users: getSerializedUsers(),
  });
}

function createOrGetDirectChat(
  userA: string,
  userB: string,
  options?: { restoreForUserId?: string }
): { chat: ChatRecord; created: boolean; restored: boolean } {
  const existing = Object.values(state.chats).find(
    (c) =>
      !c.isGroup &&
      c.memberIds.length === 2 &&
      c.memberIds.includes(userA) &&
      c.memberIds.includes(userB)
  );
  if (existing) {
    const restored = options?.restoreForUserId
      ? restoreDirectChatForUser(existing, options.restoreForUserId)
      : false;
    if (restored) scheduleSave();
    return { chat: existing, created: false, restored };
  }
  const sorted = [userA, userB].sort();
  const id = `dm-${crypto.createHash('sha1').update(sorted.join(':')).digest('hex').slice(0, 12)}`;
  const peer = state.users[userB];
  const now = Date.now();
  const chat: ChatRecord = {
    id,
    name: peer ? peer.name : 'Direct chat',
    isGroup: false,
    avatarUrl: peer?.photoUrl,
    memberIds: sorted,
    createdAt: now,
    updatedAt: now,
  };
  state.chats[id] = chat;
  state.messages[id] = state.messages[id] || [];
  scheduleSave();
  return { chat, created: true, restored: false };
}

function createMessage(params: {
  chatId: string;
  senderId: string;
  type: 'text' | 'image' | 'audio' | 'call';
  text?: string;
  imageUrl?: string;
  audioUrl?: string;
  audioDuration?: number;
  call?: CallInvite;
  clientTempId?: string;
}): MessageRecord | null {
  const chat = state.chats[params.chatId];
  const sender = state.users[params.senderId];
  if (!chat || !sender) return null;
  if (!userCanAccessChat(chat, sender.id)) return null;

  const list = state.messages[chat.id] || [];
  if (params.clientTempId) {
    const duplicate = list.find((m) => m.clientTempId === params.clientTempId);
    if (duplicate) return duplicate;
  }

  const text = sanitizeText(params.text, 4000);
  const imageUrl = sanitizeUrl(params.imageUrl);
  const audioUrl = sanitizeUrl(params.audioUrl);
  const audioDuration =
    typeof params.audioDuration === 'number' && Number.isFinite(params.audioDuration)
      ? Math.max(0, Math.min(3600, Math.round(params.audioDuration)))
      : 0;
  if (params.type === 'text' && !text) return null;
  if (params.type === 'image' && !imageUrl) return null;
  if (params.type === 'audio' && !audioUrl) return null;
  if (params.type === 'call' && (!params.call || !/^https:\/\/meet\.jit\.si\/[A-Za-z0-9._-]+/i.test(params.call.roomUrl))) {
    return null;
  }

  const message: MessageRecord = {
    id: crypto.randomUUID(),
    clientTempId: params.clientTempId ? sanitizeText(params.clientTempId, 120) : undefined,
    chatId: chat.id,
    senderId: sender.id,
    senderName: sender.name,
    senderPhotoUrl: sender.photoUrl,
    type: params.type,
    text,
    imageUrl: params.type === 'image' ? imageUrl : undefined,
    audioUrl: params.type === 'audio' ? audioUrl : undefined,
    audioDuration: params.type === 'audio' ? audioDuration : undefined,
    call:
      params.type === 'call' && params.call
        ? {
            kind: params.call.kind === 'voice' ? 'voice' : 'video',
            roomName: sanitizeText(params.call.roomName, 120),
            roomUrl: params.call.roomUrl,
            startedBy: sender.name,
          }
        : undefined,
    createdAt: Date.now(),
    readBy: [sender.id],
  };

  list.push(message);
  if (list.length > 500) {
    list.splice(0, list.length - 500);
  }
  state.messages[chat.id] = list;
  chat.updatedAt = message.createdAt;
  scheduleSave();

  const targets = chat.memberIds.includes('*') ? 'all' : chat.memberIds;
  broadcastToUsers(targets, {
    type: 'message:created',
    message,
    chat: {
      ...chat,
      lastMessage: message,
    },
  });

  return message;
}

async function main() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!SAFE_UPLOAD_FILE.test(filename)) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const filePath = path.join(UPLOAD_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  app.post('/api/uploads', (req: Request, res: Response) => {
    const { dataUrl, mimeType } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Missing image data' });
      return;
    }
    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only PNG, JPEG, WebP, or GIF images are supported.' });
      return;
    }
    const declaredMime = (typeof mimeType === 'string' && ALLOWED_EXTENSIONS[mimeType]) ? mimeType : match[1];
    const ext = ALLOWED_EXTENSIONS[declaredMime];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported image format.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Image must be smaller than 8 MB.' });
      return;
    }
    if (!verifyImageMagicBytes(buffer, ext)) {
      res.status(400).json({ error: 'File content does not match a valid image format.' });
      return;
    }

    const fileName = `${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buffer);
    res.status(201).json({ url: `/uploads/${fileName}` });
  });

  app.post('/api/uploads/audio', (req: Request, res: Response) => {
    const { dataUrl, mimeType } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Missing audio data.' });
      return;
    }
    const match = /^data:(audio\/[A-Za-z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl
    );
    if (!match) {
      res.status(400).json({ error: 'Unsupported audio format.' });
      return;
    }
    const baseMime = match[1].toLowerCase();
    const rawDeclared =
      typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : baseMime;
    const ext = ALLOWED_AUDIO_EXTENSIONS[rawDeclared] || ALLOWED_AUDIO_EXTENSIONS[baseMime];
    if (!ext) {
      res.status(400).json({ error: 'Only WebM, OGG, MP4/M4A, MP3, or WAV voice notes are supported.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Voice note must be smaller than 10 MB.' });
      return;
    }
    if (!verifyAudioMagicBytes(buffer, ext)) {
      res.status(400).json({ error: 'Uploaded file does not match a valid audio container.' });
      return;
    }

    const fileName = `${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buffer);
    res.status(201).json({ url: `/uploads/${fileName}` });
  });

  app.post('/api/auth/session', (req: Request, res: Response) => {
    const rawId = sanitizeText(req.body?.id, 80);
    const rawName = sanitizeText(req.body?.name, 60);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const isShayanAccount =
      email === 'tn5282205@gmail.com' || /^tariq\s+nawaz$/i.test(rawName);
    const name = isShayanAccount ? 'Shayan' : rawName;
    const rawPhotoUrl = sanitizeUrl(req.body?.photoUrl);
    const photoUrl =
      isShayanAccount && !rawPhotoUrl
        ? '/assets/aistudio/3e1e7a4c-2f96-4f59-bbda-ba910896ebfe_7d5eb489.webp'
        : rawPhotoUrl || '/assets/aistudio/3e1e7a4c-2f96-4f59-bbda-ba910896ebfe_7d5eb489.webp';

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid display name and email address.' });
      return;
    }

    const id =
      rawId && /^[A-Za-z0-9_-]{3,80}$/.test(rawId)
        ? rawId
        : `user-${crypto.createHash('sha1').update(email).digest('hex').slice(0, 12)}`;

    const existingUser = state.users[id];
    const shouldSeedStarter = shouldSeedStarterChat(existingUser);

    const user: UserRecord = {
      id,
      name,
      email,
      photoUrl,
      about: sanitizeText(req.body?.about, 120) || existingUser?.about || 'Available',
      lastSeen: Date.now(),
      starterSeeded: true,
    };
    state.users[id] = user;

    // Ensure every brand-new user has a welcoming starter direct chat with Maya Lin once
    if (shouldSeedStarter && state.users['contact-maya'] && id !== 'contact-maya') {
      const { chat, created } = createOrGetDirectChat(id, 'contact-maya');
      if (created) {
        const welcome: MessageRecord = {
          id: crypto.randomUUID(),
          chatId: chat.id,
          senderId: 'contact-maya',
          senderName: state.users['contact-maya'].name,
          senderPhotoUrl: state.users['contact-maya'].photoUrl,
          type: 'text',
          text: `Hey ${name.split(' ')[0]}! Good to see you here. Try sending a photo or tapping the call icon above.`,
          createdAt: Date.now(),
          readBy: ['contact-maya'],
        };
        state.messages[chat.id] = [welcome];
        chat.updatedAt = welcome.createdAt;
      }
    }

    saveStateImmediate(state);
    broadcastPresence();
    res.json({ user: { ...user, online: true } });
  });

  app.get('/api/bootstrap', (req: Request, res: Response) => {
    const userId = sanitizeText(req.query.userId, 80);
    const user = state.users[userId];
    if (!user) {
      res.status(404).json({ error: 'Session not found. Please sign in again.' });
      return;
    }

    const chats = Object.values(state.chats)
      .filter((c) => userCanAccessChat(c, userId))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((c) => buildChatSummary(c, userId));

    const messagesByChat: Record<string, MessageRecord[]> = {};
    for (const chat of chats) {
      messagesByChat[chat.id] = getVisibleMessagesForUser(chat.id, userId);
    }

    res.json({
      user: { ...user, online: true },
      users: getSerializedUsers(),
      chats,
      messagesByChat,
    });
  });

  app.post('/api/chats', (req: Request, res: Response) => {
    const userId = sanitizeText(req.body?.userId, 80);
    const isGroup = Boolean(req.body?.isGroup);
    if (!state.users[userId]) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }

    if (!isGroup) {
      const peerId = sanitizeText(req.body?.peerId, 80);
      if (!state.users[peerId] || peerId === userId) {
        res.status(400).json({ error: 'Select a valid contact to chat with.' });
        return;
      }
      const { chat, created, restored } = createOrGetDirectChat(userId, peerId, {
        restoreForUserId: userId,
      });
      if (created) {
        broadcastToUsers(chat.memberIds, {
          type: 'chat:created',
          chat: { ...chat, lastMessage: null },
        });
      } else if (restored) {
        broadcastToUsers([userId], {
          type: 'chat:created',
          chat: buildChatSummary(chat, userId),
        });
      }
      res.status(created ? 201 : 200).json({
        chat: buildChatSummary(chat, userId),
        messages: getVisibleMessagesForUser(chat.id, userId),
      });
      return;
    }

    const name = sanitizeText(req.body?.name, 60);
    const rawMembers = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
    const validMembers = Array.from(
      new Set([
        userId,
        ...rawMembers
          .filter((m: unknown): m is string => typeof m === 'string' && Boolean(state.users[m]))
          .slice(0, 50),
      ])
    );

    if (!name) {
      res.status(400).json({ error: 'Enter a group name.' });
      return;
    }
    if (validMembers.length < 2) {
      res.status(400).json({ error: 'Add at least one other member to the group.' });
      return;
    }

    const now = Date.now();
    const chat: ChatRecord = {
      id: `group-${crypto.randomUUID().slice(0, 12)}`,
      name,
      isGroup: true,
      memberIds: validMembers,
      description: sanitizeText(req.body?.description, 160) || `Created by ${state.users[userId].name}`,
      createdAt: now,
      updatedAt: now,
    };
    state.chats[chat.id] = chat;
    state.messages[chat.id] = [
      {
        id: crypto.randomUUID(),
        chatId: chat.id,
        senderId: userId,
        senderName: state.users[userId].name,
        senderPhotoUrl: state.users[userId].photoUrl,
        type: 'text',
        text: `${state.users[userId].name} created "${name}".`,
        createdAt: now,
        readBy: [userId],
      },
    ];
    scheduleSave();

    const summary = { ...chat, lastMessage: state.messages[chat.id][0] };
    broadcastToUsers(validMembers, { type: 'chat:created', chat: summary });
    res.status(201).json({
      chat: buildChatSummary(chat, userId),
      messages: state.messages[chat.id],
    });
  });

  app.get('/api/chats/:chatId/messages', (req: Request, res: Response) => {
    const chatId = sanitizeText(req.params.chatId, 80);
    const userId = sanitizeText(req.query.userId, 80);
    const chat = state.chats[chatId];
    if (!chat || !userCanAccessChat(chat, userId)) {
      res.status(404).json({ error: 'Chat not found' });
      return;
    }
    res.json({ messages: getVisibleMessagesForUser(chatId, userId) });
  });

  app.post('/api/contacts/by-number', (req: Request, res: Response) => {
    const userId = sanitizeText(req.body?.userId, 80);
    if (!state.users[userId]) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const rawNumber = sanitizeText(req.body?.phoneNumber, 32);
    const digitsOnly = rawNumber.replace(/\D/g, '');
    if (
      !rawNumber ||
      !/^[+\d\s().-]+$/.test(rawNumber) ||
      digitsOnly.length < 3 ||
      digitsOnly.length > 20
    ) {
      res.status(400).json({ error: 'Enter a valid in-app contact number (3 to 20 digits).' });
      return;
    }

    const contactId = `num-${crypto.createHash('sha1').update(digitsOnly).digest('hex').slice(0, 12)}`;
    const suppliedName = sanitizeText(req.body?.name, 60);
    const existing = state.users[contactId];
    const displayName = suppliedName || existing?.name || rawNumber;

    const contact: UserRecord = {
      id: contactId,
      name: displayName,
      email: existing?.email || `${digitsOnly}@contact.local`,
      phoneNumber: rawNumber,
      photoUrl: existing?.photoUrl || '',
      about: `In-app contact ID (${rawNumber})`,
      lastSeen: existing?.lastSeen || Date.now(),
    };
    state.users[contactId] = contact;

    const { chat, created, restored } = createOrGetDirectChat(userId, contactId, {
      restoreForUserId: userId,
    });
    if (!chat.isGroup && suppliedName) {
      chat.name = displayName;
    }
    saveStateImmediate(state);
    broadcastPresence();
    if (created) {
      broadcastToUsers(chat.memberIds, {
        type: 'chat:created',
        chat: { ...chat, lastMessage: null },
      });
    } else if (restored) {
      broadcastToUsers([userId], {
        type: 'chat:created',
        chat: buildChatSummary(chat, userId),
      });
    }

    res.status(created ? 201 : 200).json({
      contact: { ...contact, online: false },
      chat: buildChatSummary(chat, userId),
      messages: getVisibleMessagesForUser(chat.id, userId),
    });
  });

  app.post('/api/chats/:chatId/messages', (req: Request, res: Response) => {
    const chatId = sanitizeText(req.params.chatId, 80);
    const senderId = sanitizeText(req.body?.senderId, 80);
    const rawType = req.body?.type;
    const type =
      rawType === 'image'
        ? 'image'
        : rawType === 'audio'
          ? 'audio'
          : rawType === 'call'
            ? 'call'
            : 'text';
    const message = createMessage({
      chatId,
      senderId,
      type,
      text: req.body?.text,
      imageUrl: req.body?.imageUrl,
      audioUrl: req.body?.audioUrl,
      audioDuration: req.body?.audioDuration,
      call: req.body?.call,
      clientTempId: req.body?.clientTempId,
    });
    if (!message) {
      res.status(400).json({ error: 'Could not send message.' });
      return;
    }
    res.status(201).json({ message });
  });

  app.post('/api/chats/:chatId/read', (req: Request, res: Response) => {
    const chatId = sanitizeText(req.params.chatId, 80);
    const userId = sanitizeText(req.body?.userId, 80);
    const chat = state.chats[chatId];
    if (!chat || !userCanAccessChat(chat, userId)) {
      res.status(404).json({ error: 'Chat not found' });
      return;
    }
    const msgs = state.messages[chatId] || [];
    let updated = false;
    for (const msg of msgs) {
      if (msg.senderId !== userId && !msg.readBy.includes(userId)) {
        msg.readBy.push(userId);
        updated = true;
      }
    }
    if (updated) {
      scheduleSave();
      const targets = chat.memberIds.includes('*') ? 'all' : chat.memberIds;
      broadcastToUsers(targets, { type: 'chat:read', chatId, userId });
    }
    res.json({ ok: true });
  });

  app.post('/api/chats/:chatId/messages/:messageId/delete', (req: Request, res: Response) => {
    const chatId = sanitizeText(req.params.chatId, 80);
    const messageId = sanitizeText(req.params.messageId, 120);
    const userId = sanitizeText(req.body?.userId, 80);
    const scope = req.body?.scope === 'everyone' ? 'everyone' : 'me';

    const chat = state.chats[chatId];
    if (!chat || !state.users[userId] || !userCanAccessChat(chat, userId)) {
      res.status(404).json({ error: 'Chat not found.' });
      return;
    }

    const list = state.messages[chatId] || [];
    const msg = list.find((m) => m.id === messageId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    if (scope === 'everyone') {
      if (msg.senderId !== userId) {
        res.status(403).json({ error: 'You can only delete your own messages for everyone.' });
        return;
      }
      msg.deletedForEveryone = true;
      msg.type = 'text';
      msg.text = 'This message was deleted';
      delete msg.imageUrl;
      delete msg.audioUrl;
      delete msg.audioDuration;
      delete msg.call;
      scheduleSave();

      const targets = chat.memberIds.includes('*') ? 'all' : chat.memberIds;
      broadcastToUsers(targets, {
        type: 'message:deleted',
        chatId,
        messageId,
        scope: 'everyone',
        userId,
        message: msg,
      });
      res.json({ ok: true, scope: 'everyone', message: msg });
      return;
    }

    if (!msg.deletedFor) msg.deletedFor = [];
    if (!msg.deletedFor.includes(userId)) {
      msg.deletedFor.push(userId);
      scheduleSave();
    }
    broadcastToUsers([userId], {
      type: 'message:deleted',
      chatId,
      messageId,
      scope: 'me',
      userId,
    });
    res.json({ ok: true, scope: 'me' });
  });

  app.post('/api/chats/:chatId/leave', (req: Request, res: Response) => {
    const chatId = sanitizeText(req.params.chatId, 80);
    const userId = sanitizeText(req.body?.userId, 80);
    if (!userId || !state.users[userId]) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }

    const result = applyLeaveGroup(state, chatId, userId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    saveStateImmediate(state);
    broadcastToUsers(result.targets, {
      type: 'chat:deleted',
      chatId,
      userId,
      scope: 'leave',
    });
    broadcastToUsers(result.notifyTargets, {
      type: 'chat:updated',
      chat: result.chat,
    });
    res.json({ ok: true, scope: 'leave', chatId });
  });

  app.post('/api/chats/:chatId/delete', (req: Request, res: Response) => {
    const chatId = sanitizeText(req.params.chatId, 80);
    const userId = sanitizeText(req.body?.userId, 80);
    if (!userId || !state.users[userId]) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }

    const chat = state.chats[chatId];
    if (!chat) {
      res.status(404).json({ error: 'Chat not found.' });
      return;
    }

    if (chat.isGroup) {
      const result = applyDeleteGroup(state, chatId, userId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      saveStateImmediate(state);
      broadcastToUsers(result.targets, {
        type: 'chat:deleted',
        chatId,
        userId,
        scope: 'everyone',
      });
      res.json({ ok: true, scope: 'everyone', chatId });
      return;
    }

    const result = applyDeleteDirectChat(state, chatId, userId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    saveStateImmediate(state);
    broadcastToUsers(result.targets, {
      type: 'chat:deleted',
      chatId,
      userId,
      scope: 'me',
    });
    res.json({ ok: true, scope: 'me', chatId });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = data.type;
      if (type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
        return;
      }

      if (type === 'join') {
        const userId = sanitizeText(data.userId, 80);
        if (!userId || !state.users[userId]) return;
        const previous = userBySocket.get(ws);
        if (previous && socketsByUser.has(previous)) {
          socketsByUser.get(previous)?.delete(ws);
        }
        userBySocket.set(ws, userId);
        if (!socketsByUser.has(userId)) {
          socketsByUser.set(userId, new Set());
        }
        socketsByUser.get(userId)!.add(ws);
        state.users[userId].lastSeen = Date.now();
        scheduleSave();
        broadcastPresence();
        return;
      }

      const activeUserId = userBySocket.get(ws);
      if (!activeUserId) return;

      if (type === 'typing') {
        const chatId = sanitizeText(data.chatId, 80);
        const chat = state.chats[chatId];
        if (!chat || !userCanAccessChat(chat, activeUserId)) return;
        const user = state.users[activeUserId];
        const targets = chat.memberIds.includes('*') ? 'all' : chat.memberIds;
        broadcastToUsers(
          targets,
          {
            type: 'typing',
            chatId,
            userId: activeUserId,
            userName: user?.name || 'Someone',
            isTyping: Boolean(data.isTyping),
          },
          ws
        );
        return;
      }

      if (type === 'message:send') {
        const chatId = sanitizeText(data.chatId, 80);
        const rawType = data.messageType;
        const msgType =
          rawType === 'image'
            ? 'image'
            : rawType === 'audio'
              ? 'audio'
              : rawType === 'call'
                ? 'call'
                : 'text';
        createMessage({
          chatId,
          senderId: activeUserId,
          type: msgType,
          text: typeof data.text === 'string' ? data.text : '',
          imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
          audioUrl: typeof data.audioUrl === 'string' ? data.audioUrl : undefined,
          audioDuration: typeof data.audioDuration === 'number' ? data.audioDuration : undefined,
          call: data.call as CallInvite | undefined,
          clientTempId: typeof data.clientTempId === 'string' ? data.clientTempId : undefined,
        });
      }
    });

    ws.on('close', () => {
      const uid = userBySocket.get(ws);
      userBySocket.delete(ws);
      if (uid && socketsByUser.has(uid)) {
        const set = socketsByUser.get(uid)!;
        set.delete(ws);
        if (set.size === 0) {
          socketsByUser.delete(uid);
          if (state.users[uid]) {
            state.users[uid].lastSeen = Date.now();
            scheduleSave();
          }
        }
        broadcastPresence();
      }
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VerveChat listening on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start VerveChat server:', err);
  process.exit(1);
});
