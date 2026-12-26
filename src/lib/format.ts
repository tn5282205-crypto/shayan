export function formatMessageTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatChatListTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;

  if (timestamp >= startToday) {
    return formatMessageTime(timestamp);
  }
  if (timestamp >= startYesterday) {
    return 'Yesterday';
  }
  if (now.getTime() - timestamp < 6 * 86_400_000) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateDivider(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;

  if (timestamp >= startToday) return 'Today';
  if (timestamp >= startYesterday) return 'Yesterday';
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

export function formatLastSeen(timestamp?: number): string {
  if (!timestamp) return 'Offline';
  const diffMin = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));
  if (diffMin < 2) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  return `Last seen ${formatChatListTime(timestamp)} at ${formatMessageTime(timestamp)}`;
}

export function formatCallDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_TONES = [
  'bg-[#008069] text-white',
  'bg-[#1D5B79] text-white',
  'bg-[#4A6FA5] text-white',
  'bg-[#6D597A] text-white',
  'bg-[#3A6B5C] text-white',
  'bg-[#8E5B3E] text-white',
];

export function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function buildJitsiRoom(
  chatId: string,
  kind: 'voice' | 'video',
  displayName?: string
): { roomName: string; roomUrl: string } {
  const cleanChat = chatId.replace(/[^A-Za-z0-9]/g, '').slice(0, 32) || 'general';
  const roomName = `VerveChat-${cleanChat}`;
  const params = [
    'config.prejoinPageEnabled=true',
    'config.disableDeepLinking=true',
    'interfaceConfig.SHOW_JITSI_WATERMARK=false',
  ];
  if (kind === 'voice') {
    params.push('config.startWithVideoMuted=true');
  }
  if (displayName?.trim()) {
    params.push(`userInfo.displayName=${encodeURIComponent(`"${displayName.trim()}"`)}`);
  }
  return {
    roomName,
    roomUrl: `https://meet.jit.si/${roomName}#${params.join('&')}`,
  };
}

export function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}
