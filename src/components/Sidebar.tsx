import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  CheckCheck,
  Image as ImageIcon,
  LogOut,
  MessageSquarePlus,
  Mic,
  MoreVertical,
  Phone,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { APP_LOGO_URL, resolveDisplayName } from '../lib/brand';
import { formatCallDuration, formatChatListTime } from '../lib/format';
import type { ChatRoom, UserProfile } from '../types';
import { Avatar } from './Avatar';
import type { ChatActionMode } from './DeleteChatModal';

type ChatFilter = 'all' | 'unread' | 'groups';

interface SidebarProps {
  currentUser: UserProfile;
  users: UserProfile[];
  chats: ChatRoom[];
  activeChatId: string | null;
  typingByChat: Record<string, string[]>;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onOpenSetupGuide: () => void;
  onOpenProfileBadge: () => void;
  onSignOut: () => void;
  onRequestChatAction: (chat: ChatRoom, displayName: string, mode: ChatActionMode) => void;
}

export function Sidebar({
  currentUser,
  users,
  chats,
  activeChatId,
  typingByChat,
  onSelectChat,
  onNewChat,
  onOpenSetupGuide,
  onOpenProfileBadge,
  onSignOut,
  onRequestChatAction,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [openMenuChatId, setOpenMenuChatId] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuChatId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(`[data-chat-menu-root="${openMenuChatId}"]`)) return;
      setOpenMenuChatId(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuChatId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuChatId]);

  const usersById = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const resolveChatMeta = (chat: ChatRoom) => {
    if (chat.isGroup) {
      return { name: chat.name, photoUrl: chat.avatarUrl, online: false, isDirect: false };
    }
    const peerId = chat.memberIds.find((id) => id !== currentUser.id) || currentUser.id;
    const peer = usersById.get(peerId);
    return {
      name: peer?.name || chat.name,
      photoUrl: peer?.photoUrl || chat.avatarUrl,
      online: Boolean(peer?.online),
      isDirect: true,
    };
  };

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((chat) => {
      if (filter === 'unread' && chat.unreadCount === 0) return false;
      if (filter === 'groups' && !chat.isGroup) return false;
      if (!q) return true;
      const peerId = chat.isGroup ? '' : chat.memberIds.find((id) => id !== currentUser.id) || '';
      const peer = peerId ? usersById.get(peerId) : undefined;
      const peerName = peer?.name || '';
      const peerNumber = peer?.phoneNumber || '';
      const lastText = chat.lastMessage?.text || '';
      return (
        chat.name.toLowerCase().includes(q) ||
        peerName.toLowerCase().includes(q) ||
        peerNumber.toLowerCase().includes(q) ||
        lastText.toLowerCase().includes(q)
      );
    });
  }, [chats, currentUser.id, filter, query, usersById]);

  const totalUnread = useMemo(
    () => chats.reduce((acc, c) => acc + c.unreadCount, 0),
    [chats]
  );

  return (
    <aside className="flex flex-col h-full bg-white border-r border-[#E9EDEF] w-full md:w-[340px] lg:w-[380px] shrink-0">
      <header className="h-[64px] px-4 bg-[#F0F2F5] border-b border-[#E9EDEF] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenProfileBadge}
          title="View profile ID badge"
          className="flex items-center gap-3 min-w-0 text-left rounded-xl py-1 pr-2 -ml-1 pl-1 hover:bg-[#E1E5E8]/70 transition-colors cursor-pointer"
        >
          <Avatar
            name={resolveDisplayName(currentUser.name, currentUser.email)}
            src={currentUser.photoUrl || APP_LOGO_URL}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111B21] truncate">
              {resolveDisplayName(currentUser.name, currentUser.email)}
            </p>
            <p className="text-xs text-[#667781] truncate">{currentUser.email}</p>
          </div>
        </button>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onNewChat}
            title="New chat or group"
            aria-label="New chat or group"
            className="h-10 w-10 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] hover:text-[#111B21] transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSetupGuide}
            title="Firebase setup guide"
            aria-label="Firebase setup guide"
            className="h-10 w-10 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] hover:text-[#111B21] transition-colors cursor-pointer"
          >
            <BookOpen className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="h-10 w-10 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] hover:text-[#C62828] transition-colors cursor-pointer"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="px-3 py-2.5 border-b border-[#E9EDEF] space-y-2.5 shrink-0">
        <div className="relative">
          <Search className="h-4 w-4 text-[#667781] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or start a new chat"
            aria-label="Search chats"
            className="w-full h-10 pl-10 pr-9 rounded-lg bg-[#F0F2F5] text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:ring-2 focus:ring-[#008069]/25"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="h-7 w-7 rounded-full flex items-center justify-center text-[#667781] hover:bg-[#E1E5E8] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-lg" role="tablist" aria-label="Filter chats">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'unread', label: totalUnread > 0 ? `Unread (${totalUnread})` : 'Unread' },
              { id: 'groups', label: 'Groups' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#008069] shadow-sm'
                  : 'text-[#54656F] hover:text-[#111B21]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto wa-scrollbar">
        {filteredChats.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#111B21]">
              {query ? 'No matching chats' : filter === 'unread' ? 'You are all caught up' : 'No conversations yet'}
            </p>
            <p className="mt-1.5 text-xs text-[#667781]">
              {query
                ? 'Try a different name or message keyword.'
                : 'Start a direct chat or create a group with your contacts.'}
            </p>
            {!query && (
              <button
                type="button"
                onClick={onNewChat}
                className="mt-4 h-10 px-4 rounded-xl bg-[#008069] hover:bg-[#016B57] text-white text-xs font-medium transition-colors cursor-pointer"
              >
                New chat
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#F0F2F5]">
            {filteredChats.map((chat, index) => {
              const meta = resolveChatMeta(chat);
              const isActive = chat.id === activeChatId;
              const typingNames = typingByChat[chat.id] || [];
              const last = chat.lastMessage;
              const isOwnLast = last?.senderId === currentUser.id;
              const isReadByOther = Boolean(
                last && last.readBy.some((uid) => uid !== currentUser.id)
              );

              const isMenuOpen = openMenuChatId === chat.id;
              const openUpward =
                filteredChats.length >= 4 && index === filteredChats.length - 1;
              const hoverBackdrop = isActive
                ? 'md:bg-gradient-to-l md:from-[#F0F2F5] md:via-[#F0F2F5]/95 md:to-transparent'
                : 'md:bg-gradient-to-l md:from-[#F5F6F6] md:via-[#F5F6F6]/95 md:to-transparent';

              return (
                <li
                  key={chat.id}
                  className={`group relative flex items-center transition-colors ${
                    isActive ? 'bg-[#F0F2F5]' : 'hover:bg-[#F5F6F6]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuChatId(null);
                      onSelectChat(chat.id);
                    }}
                    className="flex-1 min-w-0 px-3.5 py-3 flex items-center gap-3 text-left min-h-[68px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#008069]"
                  >
                    <Avatar
                      name={meta.name}
                      src={meta.photoUrl}
                      isGroup={chat.isGroup}
                      showOnline={meta.isDirect}
                      online={meta.online}
                      size="lg"
                      imgClassName={index === 3 ? 'bg-[#004bbc]' : undefined}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[15px] font-medium text-[#111B21] truncate">
                          {meta.name}
                        </span>
                        <span
                          className={`text-[12px] tabular-nums whitespace-nowrap shrink-0 ${
                            chat.unreadCount > 0 ? 'text-[#008069] font-medium' : 'text-[#667781]'
                          }`}
                        >
                          {last ? formatChatListTime(last.createdAt) : ''}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0 text-[13px] text-[#667781]">
                          {typingNames.length > 0 ? (
                            <span className="text-[#008069] font-medium truncate">
                              {chat.isGroup ? `${typingNames[0]} is typing…` : 'typing…'}
                            </span>
                          ) : last ? (
                            <>
                              {last.deletedForEveryone ? (
                                <>
                                  <Ban className="h-3.5 w-3.5 shrink-0 text-[#8696A0]" />
                                  <span className="truncate italic text-[#8696A0]">
                                    This message was deleted
                                  </span>
                                </>
                              ) : (
                                <>
                                  {isOwnLast &&
                                    (isReadByOther ? (
                                      <CheckCheck className="h-4 w-4 text-[#53BDEB] shrink-0" />
                                    ) : (
                                      <Check className="h-4 w-4 text-[#8696A0] shrink-0" />
                                    ))}
                                  {last.type === 'image' && (
                                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#667781]" />
                                  )}
                                  {last.type === 'audio' && (
                                    <Mic className="h-3.5 w-3.5 shrink-0 text-[#008069]" />
                                  )}
                                  {last.type === 'call' &&
                                    (last.call?.kind === 'voice' ? (
                                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#008069]" />
                                    ) : (
                                      <Video className="h-3.5 w-3.5 shrink-0 text-[#008069]" />
                                    ))}
                                  <span className="truncate">
                                    {chat.isGroup && !isOwnLast
                                      ? `${last.senderName.split(' ')[0]}: `
                                      : ''}
                                    {last.type === 'image'
                                      ? last.text || 'Photo'
                                      : last.type === 'audio'
                                        ? `Voice message${last.audioDuration ? ` · ${formatCallDuration(last.audioDuration)}` : ''}`
                                        : last.type === 'call'
                                          ? `${last.call?.kind === 'voice' ? 'Voice' : 'Video'} call started`
                                          : last.text}
                                  </span>
                                </>
                              )}
                            </>
                          ) : (
                            <span className="truncate italic text-[#8696A0]">No messages yet</span>
                          )}
                        </div>

                        {chat.unreadCount > 0 && (
                          <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-[#00A884] text-white text-[11px] font-semibold tabular-nums flex items-center justify-center shrink-0">
                            {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {chat.isGroup ? (
                    <div
                      className={`shrink-0 mr-2 md:mr-0 md:absolute md:right-0 md:inset-y-0 md:flex md:items-center md:pr-2.5 md:pl-6 transition-opacity z-10 ${hoverBackdrop} ${
                        isMenuOpen
                          ? 'opacity-100 pointer-events-auto'
                          : 'opacity-80 md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-focus-within:opacity-100 md:group-focus-within:pointer-events-auto'
                      }`}
                      data-chat-menu-root={chat.id}
                    >
                      <button
                        type="button"
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        aria-label={`Group options for ${meta.name}`}
                        title={`Group options for ${meta.name}`}
                        onClick={() =>
                          setOpenMenuChatId((prev) => (prev === chat.id ? null : chat.id))
                        }
                        className={`h-8 w-8 rounded-full flex items-center justify-center bg-white border border-[#E9EDEF] shadow-sm text-[#54656F] hover:text-[#111B21] hover:bg-[#F0F2F5] cursor-pointer ${
                          isMenuOpen ? 'ring-2 ring-[#008069]/25' : ''
                        }`}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          aria-label={`${meta.name} options`}
                          className={`absolute right-2.5 ${
                            openUpward ? 'bottom-[calc(100%-8px)]' : 'top-[calc(100%-8px)]'
                          } z-30 w-44 rounded-xl bg-white border border-[#E9EDEF] shadow-lg py-1`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuChatId(null);
                              onRequestChatAction(chat, meta.name, 'leave-group');
                            }}
                            className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#111B21] hover:bg-[#F0F2F5] flex items-center gap-2.5 cursor-pointer"
                          >
                            <LogOut className="h-4 w-4 text-[#54656F] shrink-0" />
                            <span>Leave group</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuChatId(null);
                              onRequestChatAction(chat, meta.name, 'delete-group');
                            }}
                            className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2.5 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4 shrink-0" />
                            <span>Delete group</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`shrink-0 mr-2 md:mr-0 md:absolute md:right-0 md:inset-y-0 md:flex md:items-center md:pr-2.5 md:pl-6 transition-opacity z-10 ${hoverBackdrop} opacity-80 md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-focus-within:opacity-100 md:group-focus-within:pointer-events-auto`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuChatId(null);
                          onRequestChatAction(chat, meta.name, 'delete-direct');
                        }}
                        title={`Delete chat with ${meta.name}`}
                        aria-label={`Delete chat with ${meta.name}`}
                        className="h-8 w-8 rounded-full flex items-center justify-center bg-white border border-[#E9EDEF] shadow-sm text-[#667781] hover:text-[#B91C1C] hover:bg-[#FEF2F2] hover:border-[#FECACA] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
