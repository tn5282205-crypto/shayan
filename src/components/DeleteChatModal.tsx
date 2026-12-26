import { useEffect, useState } from 'react';
import { LogOut, Trash2, X } from 'lucide-react';
import type { ChatRoom } from '../types';

export type ChatActionMode = 'delete-direct' | 'leave-group' | 'delete-group';

export interface ChatActionTarget {
  chat: ChatRoom;
  displayName: string;
  mode: ChatActionMode;
}

interface DeleteChatModalProps {
  target: ChatActionTarget | null;
  onCancel: () => void;
  onConfirm: (target: ChatActionTarget) => Promise<void>;
}

export function DeleteChatModal({ target, onCancel, onConfirm }: DeleteChatModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSubmitting(false);
    setError('');
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onCancel, submitting]);

  if (!target) return null;

  const isLeave = target.mode === 'leave-group';
  const isDeleteGroup = target.mode === 'delete-group';

  const title = isLeave
    ? 'Leave group?'
    : isDeleteGroup
      ? 'Delete group?'
      : 'Delete chat?';

  const description = isLeave
    ? `You will leave "${target.displayName}" and it will be removed from your sidebar.`
    : isDeleteGroup
      ? `This will permanently delete "${target.displayName}" and its messages for everyone in the group.`
      : `This will remove your conversation with ${target.displayName} from the sidebar and clear its messages for you.`;

  const confirmLabel = submitting
    ? isLeave
      ? 'Leaving…'
      : 'Deleting…'
    : isLeave
      ? 'Leave group'
      : isDeleteGroup
        ? 'Delete group'
        : 'Delete chat';

  const handleConfirm = async () => {
    setError('');
    setSubmitting(true);
    try {
      await onConfirm(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111B21]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-chat-title"
      onClick={() => {
        if (!submitting) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-[#E9EDEF] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 flex items-center justify-between border-b border-[#E9EDEF]">
          <h2 id="delete-chat-title" className="text-base font-semibold text-[#111B21]">
            {title}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close confirmation"
            className="h-8 w-8 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#F0F2F5] cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-[#F0F2F5] border border-[#E9EDEF] px-3.5 py-2.5 flex items-center gap-2.5">
            {isLeave ? (
              <LogOut className="h-4 w-4 text-[#54656F] shrink-0" />
            ) : (
              <Trash2 className="h-4 w-4 text-[#B91C1C] shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs text-[#667781]">
                {target.chat.isGroup ? 'Group conversation' : 'Direct chat'}
              </p>
              <p className="text-sm font-medium text-[#111B21] truncate">{target.displayName}</p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#667781]">{description}</p>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirm()}
              className={`w-full h-10 px-4 rounded-xl text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                isLeave
                  ? 'bg-[#008069] hover:bg-[#016B57]'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C]'
              }`}
            >
              {confirmLabel}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="w-full h-10 px-4 rounded-xl bg-[#F0F2F5] hover:bg-[#E1E5E8] text-[#111B21] text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
