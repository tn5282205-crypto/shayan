import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  ExternalLink,
  Image as ImageIcon,
  Info,
  Mic,
  MicOff,
  Phone,
  Search,
  Send,
  Smile,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  formatCallDuration,
  formatDateDivider,
  formatLastSeen,
  formatMessageTime,
  isSameDay,
} from '../lib/format';
import { apiUploadAudio, apiUploadImage } from '../lib/ws';
import type { CallInvite, CallKind, ChatMessage, ChatRoom, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🙌', '🔥', '👏', '🎉', '😊', '🙏', '✨', '👌', '😄', '🚀', '☕', '📷', '💯'];

interface ChatWindowProps {
  currentUser: UserProfile;
  users: UserProfile[];
  chat: ChatRoom;
  messages: ChatMessage[];
  typingUsers: string[];
  onBackMobile: () => void;
  onSendText: (text: string) => Promise<void>;
  onSendImage: (imageUrl: string, caption: string) => Promise<void>;
  onSendAudio: (audioUrl: string, durationSec: number) => Promise<void>;
  onStartCall: (kind: CallKind) => void;
  onJoinCall: (call: CallInvite, chatName: string) => void;
  onTypingChange: (isTyping: boolean) => void;
  onPreviewImage: (message: ChatMessage) => void;
  onRequestDelete: (message: ChatMessage) => void;
}

export function ChatWindow({
  currentUser,
  users,
  chat,
  messages,
  typingUsers,
  onBackMobile,
  onSendText,
  onSendImage,
  onSendAudio,
  onStartCall,
  onJoinCall,
  onTypingChange,
  onPreviewImage,
  onRequestDelete,
}: ChatWindowProps) {
  const [draft, setDraft] = useState('');
  const [pendingImage, setPendingImage] = useState<{ file: File; previewUrl: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micBlockedInfo, setMicBlockedInfo] = useState<{
    reason: string;
    isIframe: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);
  const discardRecordingRef = useRef<boolean>(false);

  const usersById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const peer = useMemo(() => {
    if (chat.isGroup) return null;
    const peerId = chat.memberIds.find((id) => id !== currentUser.id) || currentUser.id;
    return usersById.get(peerId) || null;
  }, [chat, currentUser.id, usersById]);

  const displayName = chat.isGroup ? chat.name : peer?.name || chat.name;
  const displayAvatar = chat.isGroup ? chat.avatarUrl : peer?.photoUrl || chat.avatarUrl;

  const groupMembers = useMemo(() => {
    if (!chat.isGroup) return [];
    if (chat.memberIds.includes('*')) return users;
    return chat.memberIds
      .map((id) => usersById.get(id))
      .filter((u): u is UserProfile => Boolean(u));
  }, [chat, users, usersById]);

  const statusLine = useMemo(() => {
    if (typingUsers.length > 0) {
      return chat.isGroup ? `${typingUsers.join(', ')} typing…` : 'typing…';
    }
    if (chat.isGroup) {
      const onlineCount = groupMembers.filter((m) => m.online).length;
      return onlineCount > 0
        ? `${groupMembers.length} members · ${onlineCount} online`
        : `${groupMembers.length} members`;
    }
    if (peer?.online) return 'Online';
    return formatLastSeen(peer?.lastSeen);
  }, [chat.isGroup, groupMembers, peer?.lastSeen, peer?.online, typingUsers]);

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  const sharedImages = useMemo(
    () => messages.filter((m) => m.type === 'image' && m.imageUrl),
    [messages]
  );

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chat.id, messages.length]);

  useEffect(() => {
    return () => {
      if (pendingImage) URL.revokeObjectURL(pendingImage.previewUrl);
    };
  }, [pendingImage]);

  const stopRecordingResources = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSec(0);
  };

  useEffect(() => {
    return () => {
      discardRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopRecordingResources();
    };
  }, []);

  useEffect(() => {
    setShowSearch(false);
    setSearchQuery('');
    setShowEmoji(false);
    setError('');
    setMicBlockedInfo(null);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRecordingRef.current = true;
      mediaRecorderRef.current.stop();
      stopRecordingResources();
    }
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }
  }, [chat.id, onTypingChange]);

  const notifyTyping = (nextValue: string) => {
    if (nextValue.trim() && !isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange(true);
    }
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingChange(false);
      }
    }, 1800);
  };

  const handleFileSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('Only PNG, JPEG, WebP, or GIF images are supported.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image must be smaller than 8 MB.');
      return;
    }
    if (pendingImage) URL.revokeObjectURL(pendingImage.previewUrl);
    setPendingImage({ file, previewUrl: URL.createObjectURL(file) });
  };

  const clearPendingImage = () => {
    if (pendingImage) URL.revokeObjectURL(pendingImage.previewUrl);
    setPendingImage(null);
  };

  const handleSend = async () => {
    if (sending || uploading) return;
    setError('');
    if (pendingImage) {
      setUploading(true);
      try {
        const imageUrl = await apiUploadImage(pendingImage.file);
        const caption = draft.trim();
        setDraft('');
        clearPendingImage();
        if (isTypingRef.current) {
          isTypingRef.current = false;
          onTypingChange(false);
        }
        await onSendImage(imageUrl, caption);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to upload image.');
      } finally {
        setUploading(false);
      }
      return;
    }

    const trimmed = draft.trim();
    if (!trimmed) return;
    setSending(true);
    setDraft('');
    setShowEmoji(false);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }
    try {
      await onSendText(trimmed);
    } catch (err) {
      setDraft(trimmed);
      setError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const detectIframe = () => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  };

  const estimateAudioDuration = (file: File): Promise<number> => {
    return new Promise((resolve) => {
      const objectUrl = URL.createObjectURL(file);
      const audio = document.createElement('audio');
      const finish = (seconds: number) => {
        URL.revokeObjectURL(objectUrl);
        resolve(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0);
      };
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => finish(audio.duration);
      audio.onerror = () => finish(0);
      audio.src = objectUrl;
      window.setTimeout(() => finish(0), 2500);
    });
  };

  const handleAudioFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const durationSec = await estimateAudioDuration(file);
      const audioUrl = await apiUploadAudio(file);
      await onSendAudio(audioUrl, durationSec);
      setMicBlockedInfo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload audio file.');
    } finally {
      setUploading(false);
    }
  };

  const handleStartRecording = async () => {
    if (isRecording || sending || uploading) return;
    setError('');
    setMicBlockedInfo(null);
    setShowEmoji(false);
    const isIframe = detectIframe();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicBlockedInfo({
        reason: isIframe
          ? 'Live microphone recording is unavailable inside this preview frame. Open VerveChat in a new tab to allow mic access, or upload an audio file instead.'
          : 'Live microphone recording is not supported in this browser. Upload an audio file instead.',
        isIframe,
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;
      recordingStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const shouldDiscard = discardRecordingRef.current;
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        const mimeType = recorder.mimeType || chosenType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];
        stopRecordingResources();

        if (shouldDiscard) return;
        setUploading(true);
        try {
          const audioUrl = await apiUploadAudio(blob);
          await onSendAudio(audioUrl, durationSec);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not send voice note.');
        } finally {
          setUploading(false);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSec(Math.floor((Date.now() - recordingStartRef.current) / 1000));
      }, 500);
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      const isMissingMic = errName === 'NotFoundError' || errName === 'DevicesNotFoundError';
      const reason = isMissingMic
        ? 'No microphone was detected on this device. You can upload an audio file to send a voice note instead.'
        : isIframe
          ? 'Microphone access is blocked inside this embedded preview frame. Open VerveChat in a new tab to allow microphone access, or upload an audio file.'
          : 'Microphone access was denied. Allow microphone permissions in your browser site settings (lock/camera icon in the address bar), or upload an audio file.';
      setMicBlockedInfo({ reason, isIframe });
      stopRecordingResources();
    }
  };

  const handleCancelRecording = () => {
    discardRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingResources();
    }
  };

  const handleFinishAndSendRecording = () => {
    discardRecordingRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="flex-1 flex h-full min-w-0 bg-[#EFEAE2]">
      <div className="flex-1 flex flex-col min-w-0 h-full">
        <header className="h-[64px] px-3 sm:px-4 bg-[#F0F2F5] border-b border-[#E9EDEF] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to chats"
              className="md:hidden h-10 w-10 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowInfo((prev) => !prev)}
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
            >
              <Avatar
                name={displayName}
                src={displayAvatar}
                isGroup={chat.isGroup}
                showOnline={!chat.isGroup}
                online={Boolean(peer?.online)}
                size="sm"
              />
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[#111B21] truncate leading-tight">
                  {displayName}
                </h2>
                <p
                  className={`text-xs truncate leading-tight mt-0.5 ${
                    typingUsers.length > 0 ? 'text-[#008069] font-medium' : 'text-[#667781]'
                  }`}
                >
                  {statusLine}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onStartCall('voice')}
              title="Start voice call"
              aria-label="Start voice call"
              className="h-10 w-10 rounded-full flex items-center justify-center text-[#008069] hover:bg-[#008069]/10 transition-colors cursor-pointer"
            >
              <Phone className="h-[19px] w-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => onStartCall('video')}
              title="Start video call"
              aria-label="Start video call"
              className="h-10 w-10 rounded-full flex items-center justify-center text-[#008069] hover:bg-[#008069]/10 transition-colors cursor-pointer"
            >
              <Video className="h-5 w-5" />
            </button>
            <div className="h-5 w-px bg-[#D1D7DB] mx-1 hidden sm:block" />
            <button
              type="button"
              onClick={() => setShowSearch((prev) => !prev)}
              title="Search in chat"
              aria-label="Search in chat"
              className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showSearch
                  ? 'bg-[#E1E5E8] text-[#111B21]'
                  : 'text-[#54656F] hover:bg-[#E1E5E8] hover:text-[#111B21]'
              }`}
            >
              <Search className="h-[19px] w-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => setShowInfo((prev) => !prev)}
              title="Chat details"
              aria-label="Chat details"
              className={`h-10 w-10 rounded-full hidden sm:flex items-center justify-center transition-colors cursor-pointer ${
                showInfo
                  ? 'bg-[#E1E5E8] text-[#111B21]'
                  : 'text-[#54656F] hover:bg-[#E1E5E8] hover:text-[#111B21]'
              }`}
            >
              <Info className="h-[19px] w-[19px]" />
            </button>
          </div>
        </header>

        {showSearch && (
          <div className="px-4 py-2 bg-white border-b border-[#E9EDEF] flex items-center gap-2 shrink-0">
            <Search className="h-4 w-4 text-[#667781] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search messages in this conversation"
              autoFocus
              className="flex-1 text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none"
            />
            {searchQuery && (
              <span className="text-xs text-[#667781] tabular-nums">
                {visibleMessages.length} found
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setShowSearch(false);
                setSearchQuery('');
              }}
              aria-label="Close message search"
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#F0F2F5] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto wa-wallpaper wa-scrollbar px-4 sm:px-8 lg:px-14 py-5 space-y-1.5">
          {visibleMessages.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <div className="bg-white/90 px-5 py-3 rounded-xl text-center shadow-sm max-w-xs">
                <p className="text-sm font-medium text-[#111B21]">
                  {searchQuery ? 'No messages match your search' : `Start chatting in ${displayName}`}
                </p>
                <p className="text-xs text-[#667781] mt-1">
                  {searchQuery
                    ? 'Try a shorter word or clear the search.'
                    : 'Send a text message, drop an image, or start a quick call.'}
                </p>
              </div>
            </div>
          ) : (
            visibleMessages.map((msg, idx) => {
              const prev = idx > 0 ? visibleMessages[idx - 1] : null;
              const showDateDivider = !prev || !isSameDay(prev.createdAt, msg.createdAt);
              const isOwn = msg.senderId === currentUser.id;
              const isConsecutive =
                Boolean(prev) &&
                !showDateDivider &&
                prev?.senderId === msg.senderId;
              const isReadByOther = msg.readBy.some((uid) => uid !== currentUser.id);

              return (
                <div key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center my-4">
                      <span className="px-3 py-1 rounded-lg bg-white/90 text-[#54656F] text-[12px] font-medium shadow-[0_1px_1px_rgba(17,27,33,0.08)]">
                        {formatDateDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`group flex items-center gap-1.5 animate-msg-in ${
                      isOwn ? 'justify-end' : 'justify-start'
                    } ${isConsecutive ? 'mt-0.5' : 'mt-2.5'}`}
                  >
                    {isOwn && msg.status !== 'sending' && (
                      <button
                        type="button"
                        onClick={() => onRequestDelete(msg)}
                        title="Delete message"
                        aria-label="Delete message"
                        className="h-8 w-8 rounded-full flex items-center justify-center text-[#667781] hover:text-[#B91C1C] hover:bg-white/80 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}

                    <div
                      className={`max-w-[82%] sm:max-w-[68%] lg:max-w-[62%] rounded-xl shadow-[0_1px_1px_rgba(17,27,33,0.09)] ${
                        isOwn
                          ? 'bg-[#D9FDD3] rounded-tr-sm'
                          : 'bg-white rounded-tl-sm'
                      } ${msg.type === 'image' && !msg.deletedForEveryone ? 'p-1.5' : 'px-3 py-2'}`}
                    >
                      {chat.isGroup && !isOwn && !isConsecutive && (
                        <p
                          className={`text-[12px] font-semibold text-[#008069] mb-0.5 ${
                            msg.type === 'image' && !msg.deletedForEveryone ? 'px-1.5 pt-1' : ''
                          }`}
                        >
                          {msg.senderName}
                        </p>
                      )}

                      {msg.deletedForEveryone ? (
                        <div className="flex items-center gap-2 text-[#667781]">
                          <Ban className="h-3.5 w-3.5 shrink-0" />
                          <p className="text-[13.5px] italic leading-snug">
                            This message was deleted
                          </p>
                          <span className="text-[11px] tabular-nums whitespace-nowrap shrink-0 ml-1">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                      ) : msg.type === 'image' && msg.imageUrl ? (
                        <div>
                          <button
                            type="button"
                            onClick={() => onPreviewImage(msg)}
                            className="block w-full overflow-hidden rounded-lg bg-[#E9EDEF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
                          >
                            <img
                              src={msg.imageUrl}
                              alt={msg.text || `Photo shared by ${msg.senderName}`}
                              referrerPolicy="no-referrer"
                              className="max-h-[320px] w-full object-cover hover:opacity-95 transition-opacity"
                            />
                          </button>
                          <div className="px-1.5 pt-1.5 pb-0.5 flex items-end justify-between gap-3">
                            {msg.text ? (
                              <p className="text-[14px] leading-snug text-[#111B21] whitespace-pre-wrap break-words">
                                {msg.text}
                              </p>
                            ) : (
                              <span />
                            )}
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#667781] tabular-nums whitespace-nowrap shrink-0">
                              {formatMessageTime(msg.createdAt)}
                              {isOwn &&
                                (isReadByOther ? (
                                  <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                                ) : (
                                  <Check className="h-3.5 w-3.5 text-[#667781]" />
                                ))}
                            </span>
                          </div>
                        </div>
                      ) : msg.type === 'audio' && msg.audioUrl ? (
                        <div>
                          <VoiceMessagePlayer
                            src={msg.audioUrl}
                            initialDuration={msg.audioDuration}
                            isOwn={isOwn}
                          />
                          <div className="mt-1 flex justify-end items-center gap-1 text-[11px] text-[#667781] tabular-nums">
                            {formatMessageTime(msg.createdAt)}
                            {isOwn &&
                              (msg.status === 'sending' ? (
                                <Check className="h-3.5 w-3.5 text-[#8696A0]" />
                              ) : isReadByOther ? (
                                <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-[#667781]" />
                              ))}
                          </div>
                        </div>
                      ) : msg.type === 'call' && msg.call ? (
                        <div className="min-w-[230px]">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0">
                              {msg.call.kind === 'voice' ? (
                                <Phone className="h-4 w-4" />
                              ) : (
                                <Video className="h-4 w-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-[#111B21]">
                                {msg.call.kind === 'voice' ? 'Voice call' : 'Video call'}
                              </p>
                              <p className="text-xs text-[#667781] truncate">
                                Started by {msg.call.startedBy}
                              </p>
                              <p className="text-[11px] text-[#667781] font-mono truncate">
                                {msg.call.roomName}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onJoinCall(msg.call!, displayName)}
                              className="flex-1 h-9 px-3 rounded-lg bg-[#008069] hover:bg-[#016B57] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Join call
                            </button>
                            <a
                              href={msg.call.roomUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open Jitsi call in a new tab"
                              className="h-9 w-9 rounded-lg border border-[#008069]/30 text-[#008069] hover:bg-[#008069]/10 flex items-center justify-center shrink-0"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                          <div className="mt-1.5 flex justify-end items-center gap-1 text-[11px] text-[#667781] tabular-nums">
                            {formatMessageTime(msg.createdAt)}
                            {isOwn &&
                              (isReadByOther ? (
                                <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-[#667781]" />
                              ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-end justify-end gap-x-2.5 gap-y-0.5">
                          <p className="text-[14.5px] leading-[1.45] text-[#111B21] whitespace-pre-wrap break-words flex-1 min-w-[60px]">
                            {msg.text}
                          </p>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#667781] tabular-nums whitespace-nowrap shrink-0 ml-auto pt-1">
                            {formatMessageTime(msg.createdAt)}
                            {isOwn &&
                              (msg.status === 'sending' ? (
                                <Check className="h-3.5 w-3.5 text-[#8696A0]" />
                              ) : isReadByOther ? (
                                <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-[#667781]" />
                              ))}
                          </span>
                        </div>
                      )}
                    </div>

                    {!isOwn && (
                      <button
                        type="button"
                        onClick={() => onRequestDelete(msg)}
                        title="Delete message"
                        aria-label="Delete message"
                        className="h-8 w-8 rounded-full flex items-center justify-center text-[#667781] hover:text-[#B91C1C] hover:bg-white/80 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        <footer className="bg-[#F0F2F5] border-t border-[#E9EDEF] shrink-0 relative">
          <input
            ref={audioFileInputRef}
            type="file"
            accept="audio/webm,audio/ogg,audio/mp4,audio/mpeg,audio/wav,audio/x-m4a,.mp3,.wav,.m4a,.ogg,.webm"
            onChange={(e) => void handleAudioFileSelected(e)}
            className="hidden"
          />

          {micBlockedInfo && (
            <div
              role="status"
              className="px-4 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <MicOff className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#92400E]">
                    {micBlockedInfo.isIframe ? 'Allow microphone in a new tab' : 'Microphone access blocked'}
                  </p>
                  <p className="text-xs text-[#92400E]/90 leading-relaxed mt-0.5">
                    {micBlockedInfo.reason}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-[#008069] hover:bg-[#016B57] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open in new tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  disabled={uploading}
                  className="h-8 px-3 rounded-lg bg-white border border-[#D1D7DB] hover:bg-[#F7F8FA] text-[#111B21] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading…' : 'Upload audio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMicBlockedInfo(null)}
                  aria-label="Dismiss microphone helper"
                  className="h-8 w-8 rounded-full flex items-center justify-center text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-4 py-2 bg-[#FEF2F2] border-b border-[#FECACA] text-xs text-[#B91C1C] flex items-center justify-between gap-2"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError('')}
                className="font-medium hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {pendingImage && (
            <div className="px-4 py-3 bg-[#E9EDEF]/80 border-b border-[#D1D7DB] flex items-center gap-3">
              <div className="relative h-16 w-16 rounded-lg overflow-hidden border border-white shadow-sm shrink-0 bg-white">
                <img
                  src={pendingImage.previewUrl}
                  alt="Selected photo preview"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={clearPendingImage}
                  aria-label="Remove selected image"
                  className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-[#111B21]/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#111B21] truncate">
                  {pendingImage.file.name}
                </p>
                <p className="text-xs text-[#667781] tabular-nums">
                  {Math.max(1, Math.round(pendingImage.file.size / 1024))} KB · Add a caption below or hit send
                </p>
              </div>
            </div>
          )}

          {showEmoji && (
            <div className="absolute bottom-[70px] left-3 bg-white rounded-2xl shadow-lg border border-[#E9EDEF] p-2.5 grid grid-cols-8 gap-1 z-20">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    const next = draft + emoji;
                    setDraft(next);
                    notifyTyping(next);
                  }}
                  className="h-9 w-9 rounded-lg hover:bg-[#F0F2F5] flex items-center justify-center text-lg cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {isRecording ? (
            <div className="px-3 py-2.5 flex items-center gap-3">
              <button
                type="button"
                onClick={handleCancelRecording}
                title="Cancel recording"
                aria-label="Cancel voice recording"
                className="h-11 w-11 rounded-full flex items-center justify-center text-[#DC2626] hover:bg-[#FEE2E2] shrink-0 transition-colors cursor-pointer"
              >
                <Trash2 className="h-5 w-5" />
              </button>

              <div className="flex-1 h-11 px-4 rounded-xl bg-white flex items-center gap-3 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626] animate-pulse shrink-0" />
                <span className="text-sm font-medium text-[#111B21] tabular-nums">
                  {formatCallDuration(recordingSec)}
                </span>
                <span className="text-xs text-[#667781] truncate">Recording voice message…</span>
              </div>

              <button
                type="button"
                onClick={handleFinishAndSendRecording}
                aria-label="Send voice message"
                className="h-11 w-11 rounded-full bg-[#008069] hover:bg-[#016B57] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="h-[18px] w-[18px]" />
              </button>
            </div>
          ) : (
            <div className="px-3 py-2.5 flex items-end gap-2">
              <button
                type="button"
                onClick={() => setShowEmoji((prev) => !prev)}
                aria-label="Toggle emoji picker"
                className={`h-11 w-11 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  showEmoji
                    ? 'bg-[#E1E5E8] text-[#008069]'
                    : 'text-[#54656F] hover:bg-[#E1E5E8]'
                }`}
              >
                <Smile className="h-[22px] w-[22px]" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Share image"
                aria-label="Share image"
                className="h-11 w-11 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] shrink-0 transition-colors cursor-pointer"
              >
                <ImageIcon className="h-[21px] w-[21px]" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileSelected}
                className="hidden"
              />

              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  notifyTyping(e.target.value);
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  uploading
                    ? 'Uploading…'
                    : pendingImage
                      ? 'Add a caption…'
                      : 'Type a message'
                }
                rows={1}
                className="flex-1 max-h-32 min-h-[44px] py-2.5 px-4 rounded-xl bg-white text-[15px] text-[#111B21] placeholder:text-[#667781] resize-none focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
              />

              {draft.trim() || pendingImage ? (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sending || uploading}
                  aria-label="Send message"
                  className="h-11 w-11 rounded-full bg-[#008069] hover:bg-[#016B57] disabled:bg-[#B6C0C6] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Send className="h-[18px] w-[18px]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  disabled={uploading || sending}
                  title="Record voice message"
                  aria-label="Record voice message"
                  className="h-11 w-11 rounded-full bg-[#008069] hover:bg-[#016B57] disabled:bg-[#B6C0C6] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Mic className="h-[19px] w-[19px]" />
                </button>
              )}
            </div>
          )}
        </footer>
      </div>

      {showInfo && (
        <aside className="hidden lg:flex w-[300px] border-l border-[#E9EDEF] bg-white flex-col shrink-0 h-full">
          <div className="h-[64px] px-4 bg-[#F0F2F5] border-b border-[#E9EDEF] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#111B21]">
              {chat.isGroup ? 'Group info' : 'Contact info'}
            </h3>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              aria-label="Close details"
              className="h-9 w-9 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto wa-scrollbar">
            <div className="p-6 text-center border-b border-[#E9EDEF]">
              <div className="flex justify-center">
                <Avatar
                  name={displayName}
                  src={displayAvatar}
                  isGroup={chat.isGroup}
                  size="xl"
                />
              </div>
              <p className="mt-3 text-base font-semibold text-[#111B21]">{displayName}</p>
              <p className="mt-1 text-xs text-[#667781]">
                {chat.isGroup
                  ? chat.description || `${groupMembers.length} members`
                  : peer?.phoneNumber
                    ? `${peer.phoneNumber} · In-app contact ID (not SMS/PSTN)`
                    : peer?.email}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartCall('voice')}
                  className="h-9 px-3.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E1E5E8] text-[#008069] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Voice</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall('video')}
                  className="h-9 px-3.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E1E5E8] text-[#008069] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Video</span>
                </button>
              </div>
            </div>

            {sharedImages.length > 0 && (
              <div className="p-4 border-b border-[#E9EDEF]">
                <p className="text-xs font-semibold text-[#54656F] mb-2.5">
                  Shared photos ({sharedImages.length})
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {sharedImages.slice(-9).reverse().map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => onPreviewImage(img)}
                      className="aspect-square rounded-lg overflow-hidden bg-[#F0F2F5] cursor-pointer"
                    >
                      <img
                        src={img.imageUrl}
                        alt={img.text || 'Shared photo'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover hover:opacity-90 transition-opacity"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chat.isGroup && (
              <div className="p-4">
                <p className="text-xs font-semibold text-[#54656F] mb-2.5">
                  Members ({groupMembers.length})
                </p>
                <ul className="space-y-2.5">
                  {groupMembers.map((member) => (
                    <li key={member.id} className="flex items-center gap-2.5">
                      <Avatar
                        name={member.name}
                        src={member.photoUrl}
                        size="sm"
                        showOnline
                        online={Boolean(member.online)}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111B21] truncate">
                          {member.id === currentUser.id ? `${member.name} (You)` : member.name}
                        </p>
                        <p className="text-xs text-[#667781] truncate">
                          {member.online ? 'Online' : member.about || 'Available'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
