import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
} from 'lucide-react';
import { formatCallDuration } from '../lib/format';
import type { ActiveCall } from '../types';

interface CallModalProps {
  call: ActiveCall | null;
  onEndCall: () => void;
}

type MediaCheckState =
  | { status: 'checking' }
  | { status: 'ready' }
  | { status: 'blocked'; message: string; isIframe: boolean };

function detectIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function CallModal({ call, onEndCall }: CallModalProps) {
  const [elapsed, setElapsed] = useState(0);
  const [copied, setCopied] = useState(false);
  const [mediaState, setMediaState] = useState<MediaCheckState>({ status: 'checking' });
  const [forceEmbed, setForceEmbed] = useState(false);

  const checkMediaPermissions = useCallback(async (kind: 'voice' | 'video') => {
    setMediaState({ status: 'checking' });
    const isIframe = detectIframe();

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaState({
        status: 'blocked',
        isIframe,
        message: isIframe
          ? 'This preview frame blocks direct camera and microphone access. Open the Jitsi Meet room in a new tab to join with audio and video.'
          : 'Your browser does not expose camera or microphone access here. Open the Jitsi Meet room in a new tab or check your browser settings.',
      });
      return;
    }

    try {
      const constraints: MediaStreamConstraints =
        kind === 'voice' ? { audio: true, video: false } : { audio: true, video: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      for (const track of stream.getTracks()) {
        track.stop();
      }
      setMediaState({ status: 'ready' });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      let message: string;
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        message =
          kind === 'voice'
            ? 'No microphone was detected on this device. Connect a mic or open the Jitsi room in a new tab to listen in.'
            : 'No camera or microphone was detected on this device. Open the Jitsi room in a new tab to join with available devices.';
      } else if (isIframe) {
        message =
          'Camera or microphone permission is blocked inside this embedded preview frame. Click "Open Jitsi room in new tab" below to join with full mic/camera access.';
      } else {
        message =
          kind === 'voice'
            ? 'Microphone permission is blocked. Allow microphone access in your browser site settings (lock icon in the address bar), then retry or open the call in a new tab.'
            : 'Camera or microphone permission is blocked. Allow camera and mic access in your browser site settings (lock icon in the address bar), then retry or open the call in a new tab.';
      }
      setMediaState({ status: 'blocked', message, isIframe });
    }
  }, []);

  useEffect(() => {
    if (!call) {
      setElapsed(0);
      setForceEmbed(false);
      setMediaState({ status: 'checking' });
      return;
    }
    setForceEmbed(false);
    void checkMediaPermissions(call.kind);
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - call.startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [call, checkMediaPermissions]);

  useEffect(() => {
    if (!call) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onEndCall();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [call, onEndCall]);

  if (!call) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(call.roomUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be restricted
    }
  };

  const showIframe = mediaState.status === 'ready' || forceEmbed;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B141A] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`${call.kind === 'voice' ? 'Voice' : 'Video'} call with ${call.chatName}`}
    >
      <header className="h-[64px] px-4 sm:px-6 bg-[#111B21] border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0 text-white">
          <div className="h-9 w-9 rounded-full bg-[#008069] flex items-center justify-center shrink-0">
            {call.kind === 'voice' ? (
              <Phone className="h-4 w-4" />
            ) : (
              <Video className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{call.chatName}</p>
            <p className="text-xs text-white/65 tabular-nums truncate">
              {call.kind === 'voice' ? 'Voice call' : 'Video call'} · {formatCallDuration(elapsed)} · Room {call.roomName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#00A884]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Link copied' : 'Copy link'}</span>
          </button>
          <a
            href={call.roomUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3 rounded-lg bg-[#008069] hover:bg-[#016B57] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Open in new tab</span>
          </a>
          <button
            type="button"
            onClick={onEndCall}
            className="h-9 px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            <span>Leave</span>
          </button>
        </div>
      </header>

      <div className="flex-1 bg-[#0B141A] relative flex flex-col">
        {mediaState.status === 'blocked' && (
          <div
            role="alert"
            className="px-4 sm:px-6 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold">
                  {call.kind === 'voice' ? 'Microphone' : 'Camera / microphone'} access blocked
                </p>
                <p className="text-xs text-[#92400E]/90 leading-relaxed mt-0.5">
                  {mediaState.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <a
                href={call.roomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-lg bg-[#008069] hover:bg-[#016B57] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open Jitsi room in new tab</span>
              </a>
              <button
                type="button"
                onClick={() => void checkMediaPermissions(call.kind)}
                className="h-8 px-3 rounded-lg bg-white border border-[#D1D7DB] hover:bg-[#F7F8FA] text-[#111B21] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}

        {showIframe ? (
          <iframe
            src={call.roomUrl}
            title={`Jitsi ${call.kind} call room ${call.roomName}`}
            allow="camera; microphone; fullscreen; display-capture; autoplay"
            className="w-full flex-1 border-0 bg-[#0B141A]"
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-[#111B21] border border-white/10 rounded-2xl p-7 text-center text-white">
              <div className="h-14 w-14 mx-auto rounded-2xl bg-[#008069] flex items-center justify-center">
                {call.kind === 'voice' ? (
                  <Phone className="h-6 w-6" />
                ) : (
                  <Video className="h-6 w-6" />
                )}
              </div>
              <h2 className="mt-4 text-lg font-semibold">
                {mediaState.status === 'checking'
                  ? 'Checking microphone & camera…'
                  : 'Join your Jitsi Meet room'}
              </h2>
              <p className="mt-2 text-xs text-white/70 leading-relaxed">
                Shared room ID:{' '}
                <span className="font-mono text-white/95">{call.roomName}</span>
                <br />
                Everyone in this chat joins the exact same room URL.
              </p>

              <div className="mt-6 flex flex-col gap-2.5">
                <a
                  href={call.roomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 px-4 rounded-xl bg-[#008069] hover:bg-[#016B57] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open Jitsi call in new tab</span>
                </a>
                {mediaState.status === 'blocked' && (
                  <button
                    type="button"
                    onClick={() => setForceEmbed(true)}
                    className="w-full h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white/90 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Try embedded frame anyway
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
