import { useMemo, useState, type FormEvent } from 'react';
import { Check, Hash, Search, Users, X } from 'lucide-react';
import type { UserProfile } from '../types';
import { Avatar } from './Avatar';

interface NewChatModalProps {
  open: boolean;
  currentUser: UserProfile;
  users: UserProfile[];
  onClose: () => void;
  onStartDirectChat: (peerId: string) => Promise<void>;
  onCreateGroup: (name: string, memberIds: string[]) => Promise<void>;
  onAddByNumber: (phoneNumber: string, name?: string) => Promise<void>;
}

export function NewChatModal({
  open,
  currentUser,
  users,
  onClose,
  onStartDirectChat,
  onCreateGroup,
  onAddByNumber,
}: NewChatModalProps) {
  const [mode, setMode] = useState<'direct' | 'number' | 'group'>('direct');
  const [search, setSearch] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [contactName, setContactName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const availableContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (u.id === currentUser.id) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phoneNumber || '').toLowerCase().includes(q)
      );
    });
  }, [currentUser.id, search, users]);

  if (!open) return null;

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const resetAndClose = () => {
    setMode('direct');
    setSearch('');
    setPhoneNumber('');
    setContactName('');
    setGroupName('');
    setSelectedIds([]);
    setError('');
    onClose();
  };

  const handleCreateGroup = async () => {
    setError('');
    if (!groupName.trim()) {
      setError('Enter a group name.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one person to add.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateGroup(groupName.trim(), selectedIds);
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirect = async (peerId: string) => {
    setError('');
    setSubmitting(true);
    try {
      await onStartDirectChat(peerId);
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open chat.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddNumberSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = phoneNumber.trim();
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (!trimmed || !/^[+\d\s().-]+$/.test(trimmed) || digitsOnly.length < 3 || digitsOnly.length > 20) {
      setError('Enter a valid contact number (3 to 20 digits).');
      return;
    }
    setSubmitting(true);
    try {
      await onAddByNumber(trimmed, contactName.trim() || undefined);
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save contact number.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111B21]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-title"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E9EDEF] overflow-hidden flex flex-col max-h-[84vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#F0F2F5] border-b border-[#E9EDEF] flex items-center justify-between">
          <h2 id="new-chat-title" className="text-base font-semibold text-[#111B21]">
            New conversation
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close new chat dialog"
            className="h-9 w-9 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#E1E5E8] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 border-b border-[#E9EDEF]">
          <div className="flex items-center gap-1 p-1 bg-[#F0F2F5] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('direct');
                setError('');
              }}
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                mode === 'direct' ? 'bg-white text-[#008069] shadow-sm' : 'text-[#54656F]'
              }`}
            >
              Contacts
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('number');
                setError('');
              }}
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1 cursor-pointer ${
                mode === 'number' ? 'bg-white text-[#008069] shadow-sm' : 'text-[#54656F]'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              <span>Add by number</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('group');
                setError('');
              }}
              className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors inline-flex items-center justify-center gap-1 cursor-pointer ${
                mode === 'group' ? 'bg-white text-[#008069] shadow-sm' : 'text-[#54656F]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Group</span>
            </button>
          </div>

          {mode === 'group' && (
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Weekend Trip)"
              className="w-full h-10 px-3.5 rounded-lg border border-[#D1D7DB] text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:border-[#008069]"
            />
          )}

          {mode !== 'number' && (
            <div className="relative">
              <Search className="h-4 w-4 text-[#667781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or contact number"
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#F0F2F5] text-sm text-[#111B21] placeholder:text-[#667781] focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-[#C62828] font-medium">
              {error}
            </p>
          )}
        </div>

        {mode === 'number' ? (
          <form onSubmit={handleAddNumberSubmit} className="p-5 space-y-4">
            <div className="rounded-xl bg-[#F0F2F5] border border-[#E9EDEF] p-3 text-xs leading-relaxed text-[#54656F]">
              Saved as an <span className="font-semibold text-[#111B21]">in-app contact ID</span> only—it does not send cellular SMS or connect to PSTN phone networks.
            </div>

            <div>
              <label htmlFor="custom-contact-number" className="block text-xs font-medium text-[#54656F] mb-1">
                In-app contact number / ID
              </label>
              <input
                id="custom-contact-number"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+92 300 1234567"
                autoFocus
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D7DB] text-sm text-[#111B21] tabular-nums placeholder:text-[#8696A0] focus:outline-none focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15"
              />
            </div>

            <div>
              <label htmlFor="custom-contact-name" className="block text-xs font-medium text-[#54656F] mb-1">
                Display name (optional)
              </label>
              <input
                id="custom-contact-name"
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Ali"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1D7DB] text-sm text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !phoneNumber.trim()}
              className="w-full h-11 px-5 rounded-xl bg-[#008069] hover:bg-[#016B57] disabled:bg-[#B6C0C6] text-white text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? 'Saving…' : 'Save & open chat'}
            </button>
          </form>
        ) : (
          <ul className="flex-1 overflow-y-auto wa-scrollbar divide-y divide-[#F0F2F5]">
            {availableContacts.length === 0 ? (
              <li className="px-6 py-10 text-center text-xs text-[#667781]">
                No matching contacts found. Try &ldquo;Add by number&rdquo; to save a custom in-app contact ID.
              </li>
            ) : (
              availableContacts.map((contact) => {
                const selected = selectedIds.includes(contact.id);
                return (
                  <li key={contact.id}>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        mode === 'direct' ? void handleDirect(contact.id) : toggleMember(contact.id)
                      }
                      className="w-full px-5 py-3 flex items-center gap-3 hover:bg-[#F5F6F6] transition-colors text-left cursor-pointer disabled:opacity-60"
                    >
                      <Avatar
                        name={contact.name}
                        src={contact.photoUrl}
                        size="md"
                        showOnline
                        online={Boolean(contact.online)}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#111B21] truncate">{contact.name}</p>
                        <p className="text-xs text-[#667781] truncate tabular-nums">
                          {contact.online
                            ? 'Online'
                            : contact.phoneNumber
                              ? `${contact.phoneNumber} · In-app ID`
                              : contact.email}
                        </p>
                      </div>
                      {mode === 'group' && (
                        <div
                          className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[#008069] border-[#008069] text-white'
                              : 'border-[#B6C0C6]'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        )}

        {mode === 'group' && (
          <div className="px-5 py-3.5 bg-[#F7F8FA] border-t border-[#E9EDEF] flex items-center justify-between gap-3">
            <span className="text-xs text-[#667781] tabular-nums">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              disabled={submitting || selectedIds.length === 0 || !groupName.trim()}
              onClick={() => void handleCreateGroup()}
              className="h-10 px-5 rounded-xl bg-[#008069] hover:bg-[#016B57] disabled:bg-[#B6C0C6] text-white text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? 'Creating…' : 'Create group'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
