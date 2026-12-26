import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ChatMessage } from '../types';

interface DeleteMessageModalProps {
  message: ChatMessage | null;
  currentUserId: string;
  onCancel: () => void;
  onConfirm: (scope: 'me' | 'everyone') => Promise<void>;
}

export function DeleteMessageModal({
  message,
  currentUserId,
  onCancel,
  onConfirm,
}: DeleteMessageModalProps) {
  const [submitting, setSubmitting] = useState<'me' | 'everyone' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    setSubmitting(null);
  }, [message]);

  useEffect(() => {
    if (!message) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message, onCancel, submitting]);

  if (!message) return null;

  const canDeleteForEveryone =
    message.senderId === currentUserId && !message.deletedForEveryone;

  const previewLabel = message.deletedForEveryone
    ? 'This message was deleted'
    : message.type === 'image'
      ? message.text
        ? `Photo: ${message.text}`
        : 'Photo message'
      : message.type === 'audio'
        ? 'Voice message'
        : message.type === 'call'
          ? `${message.call?.kind === 'voice' ? 'Voice' : 'Video'} call invitation`
          : message.text;

  const handleAction = async (scope: 'me' | 'everyone') => {
    setError('');
    setSubmitting(scope);
    try {
      await onConfirm(scope);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete message.');
      setSubmitting(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111B21]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-message-title"
      onClick={() => {
        if (!submitting) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-[#E9EDEF] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 flex items-center justify-between border-b border-[#E9EDEF]">
          <h2 id="delete-message-title" className="text-base font-semibold text-[#111B21]">
            Delete message?
          </h2>
          <button
            type="button"
            disabled={Boolean(submitting)}
            onClick={onCancel}
            aria-label="Close delete confirmation"
            className="h-8 w-8 rounded-full flex items-center justify-center text-[#54656F] hover:bg-[#F0F2F5] cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-[#F0F2F5] border border-[#E9EDEF] px-3.5 py-2.5">
            <p className="text-xs text-[#667781] mb-0.5">{message.senderName}</p>
            <p className="text-sm text-[#111B21] line-clamp-2 break-words">
              {previewLabel}
            </p>
          </div>

          <p className="text-xs leading-relaxed text-[#667781]">
            {canDeleteForEveryone
              ? 'Choose whether to remove this message only from your screen, or replace it with "This message was deleted" for everyone in this chat.'
              : 'This will remove the message from your screen only. Other participants will still see it.'}
          </p>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            {canDeleteForEveryone && (
              <button
                type="button"
                disabled={Boolean(submitting)}
                onClick={() => void handleAction('everyone')}
                className="w-full h-10 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting === 'everyone' ? 'Deleting for everyone…' : 'Delete for everyone'}
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(submitting)}
              onClick={() => void handleAction('me')}
              className={`w-full h-10 px-4 rounded-xl text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                canDeleteForEveryone
                  ? 'bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
              }`}
            >
              {submitting === 'me' ? 'Deleting for you…' : 'Delete for me'}
            </button>
            <button
              type="button"
              disabled={Boolean(submitting)}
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
