import { useEffect, useState } from 'react';
import { Check, Copy, Mail, ShieldCheck, X } from 'lucide-react';
import { APP_LOGO_URL, resolveDisplayName } from '../lib/brand';
import type { UserProfile } from '../types';

interface ProfileBadgeModalProps {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
}

export function ProfileBadgeModal({ open, user, onClose }: ProfileBadgeModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const displayName = resolveDisplayName(user.name, user.email);
  const avatarSrc = user.photoUrl || APP_LOGO_URL;

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(user.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111B21]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-badge-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-[#E9EDEF] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-24 bg-[#008069] px-5 pt-4 flex items-start justify-between">
          <div className="flex items-center gap-2 text-white">
            <img
              src={APP_LOGO_URL}
              alt="VerveChat logo"
              className="h-7 w-7 rounded-full object-cover ring-2 ring-white/40"
            />
            <span className="text-sm font-semibold tracking-tight">VerveChat ID</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile ID badge"
            className="h-8 w-8 rounded-full flex items-center justify-center text-white/85 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pb-6 -mt-12 text-center">
          <div className="mx-auto h-24 w-24 rounded-full p-1 bg-white shadow-md">
            <img
              src={avatarSrc}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-full object-cover"
            />
          </div>

          <h2 id="profile-badge-title" className="mt-3 text-xl font-semibold text-[#111B21]">
            {displayName}
          </h2>
          <p className="mt-0.5 text-xs text-[#008069] font-medium inline-flex items-center gap-1 justify-center">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Active profile</span>
          </p>

          <div className="mt-5 p-3.5 rounded-xl bg-[#F0F2F5] border border-[#E9EDEF] text-left space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#667781]">Google account email</p>
                <p className="text-sm font-medium text-[#111B21] truncate flex items-center gap-1.5 mt-0.5">
                  <Mail className="h-3.5 w-3.5 text-[#54656F] shrink-0" />
                  <span className="truncate">{user.email}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyEmail()}
                aria-label="Copy email address"
                className="h-8 px-2.5 rounded-lg bg-white border border-[#D1D7DB] hover:bg-[#F7F8FA] text-xs font-medium text-[#54656F] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-[#008069]" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="pt-2 border-t border-[#E1E5E8] flex items-center justify-between gap-3 text-xs">
              <span className="text-[#667781]">Display name</span>
              <span className="font-semibold text-[#111B21]">{displayName}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full h-10 rounded-xl bg-[#008069] hover:bg-[#016B57] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
