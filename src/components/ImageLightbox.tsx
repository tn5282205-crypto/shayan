import { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { formatMessageTime } from '../lib/format';
import type { ChatMessage } from '../types';

interface ImageLightboxProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export function ImageLightbox({ message, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!message) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message, onClose]);

  if (!message || !message.imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B141A]/92 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
      onClick={onClose}
    >
      <header
        className="h-[60px] px-4 sm:px-6 flex items-center justify-between text-white shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{message.senderName}</p>
          <p className="text-xs text-white/65 tabular-nums">{formatMessageTime(message.createdAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={message.imageUrl}
            download={`vervechat-image-${message.id.slice(0, 8)}`}
            aria-label="Download image"
            className="h-10 w-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Download className="h-5 w-5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            className="h-10 w-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 min-h-0">
        <img
          src={message.imageUrl}
          alt={message.text || `Photo shared by ${message.senderName}`}
          referrerPolicy="no-referrer"
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
        />
        {message.text && (
          <p
            onClick={(e) => e.stopPropagation()}
            className="mt-4 max-w-2xl text-center text-sm text-white/90"
          >
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}
