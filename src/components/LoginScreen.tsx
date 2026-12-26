import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Camera } from 'lucide-react';
import {
  APP_LOGO_URL,
  DEFAULT_DISPLAY_NAME,
  DEFAULT_USER_EMAIL,
  resolveDisplayName,
} from '../lib/brand';
import { apiCreateSession, apiUploadImage } from '../lib/ws';
import type { UserProfile } from '../types';
import { Avatar } from './Avatar';

interface LoginScreenProps {
  onSignedIn: (user: UserProfile) => void;
  onOpenSetupGuide: () => void;
}

const PRESET_AVATARS = [
  { label: 'Shayan portrait', url: APP_LOGO_URL },
];

export function LoginScreen({ onSignedIn, onOpenSetupGuide }: LoginScreenProps) {
  const [step, setStep] = useState<'welcome' | 'account'>('welcome');
  const [name, setName] = useState(DEFAULT_DISPLAY_NAME);
  const [email, setEmail] = useState(DEFAULT_USER_EMAIL);
  const [photoUrl, setPhotoUrl] = useState(APP_LOGO_URL);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingPhoto(true);
    try {
      const url = await apiUploadImage(file);
      setPhotoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Enter your display name.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await apiCreateSession({
        name: resolveDisplayName(name, email),
        email: email.trim(),
        photoUrl: photoUrl || APP_LOGO_URL,
      });
      onSignedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex flex-col">
      <div className="h-44 bg-[#008069] w-full shrink-0" />

      <main className="flex-1 flex items-start justify-center px-4 sm:px-6 -mt-28 pb-12">
        <div className="w-full max-w-5xl bg-white rounded-2xl shadow-[0_12px_40px_rgba(17,27,33,0.08)] border border-[#E9EDEF] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <section className="lg:col-span-6 p-8 sm:p-11 flex flex-col justify-between bg-white">
            <div>
              <div className="flex items-center gap-3">
                <img
                  src={APP_LOGO_URL}
                  alt="VerveChat logo"
                  className="h-11 w-11 rounded-full object-cover ring-2 ring-[#008069]/20 shadow-sm"
                />
                <span className="font-semibold text-xl tracking-tight text-[#111B21]">VerveChat</span>
              </div>

              <h1 className="mt-8 text-3xl sm:text-[2.15rem] font-semibold tracking-tight text-[#111B21] leading-[1.18] [text-wrap:balance]">
                Fast, calm messaging across all your devices.
              </h1>
              <p className="mt-4 text-[15px] leading-relaxed text-[#54656F] max-w-md">
                Send real-time text messages, share photos right in the thread, and start voice or video calls directly from any chat header.
              </p>

              {step === 'welcome' ? (
                <div className="mt-9 space-y-4 max-w-sm">
                  <button
                    type="button"
                    onClick={() => setStep('account')}
                    className="w-full h-12 px-5 rounded-xl bg-white border border-[#D1D7DB] hover:bg-[#F7F8FA] hover:border-[#B6C0C6] transition-colors flex items-center justify-center gap-3 text-[15px] font-medium text-[#111B21] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    <span>Sign in with Google</span>
                  </button>

                  <p className="text-xs leading-relaxed text-[#667781]">
                    Running with VerveChat&apos;s built-in real-time server. Choose a profile on the next step to start chatting immediately, or connect your own Firebase project later.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-7 space-y-4 max-w-sm">
                  <div className="flex items-center gap-4">
                    <Avatar name={name || 'You'} src={photoUrl} size="xl" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#111B21]">Profile photo</p>
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        {PRESET_AVATARS.map((preset) => (
                          <button
                            key={preset.url}
                            type="button"
                            onClick={() => setPhotoUrl(preset.url)}
                            aria-label={preset.label}
                            className={`h-8 w-8 rounded-full overflow-hidden border-2 transition-transform cursor-pointer ${
                              photoUrl === preset.url
                                ? 'border-[#008069] scale-105'
                                : 'border-transparent hover:border-[#B6C0C6]'
                            }`}
                          >
                            <img
                              src={preset.url}
                              alt={preset.label}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingPhoto}
                          className="h-8 px-2.5 rounded-full border border-[#D1D7DB] text-xs font-medium text-[#54656F] hover:bg-[#F7F8FA] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>{uploadingPhoto ? 'Uploading…' : 'Upload'}</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handlePhotoChange}
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="login-name" className="block text-xs font-medium text-[#54656F] mb-1">
                      Full name
                    </label>
                    <input
                      id="login-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      autoFocus
                      className="w-full h-11 px-3.5 rounded-xl border border-[#D1D7DB] bg-white text-[15px] text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-[#54656F] mb-1">
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@gmail.com"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#D1D7DB] bg-white text-[15px] text-[#111B21] placeholder:text-[#8696A0] focus:outline-none focus:border-[#008069] focus:ring-2 focus:ring-[#008069]/15"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-xs text-[#C62828] font-medium">
                      {error}
                    </p>
                  )}

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={submitting || uploadingPhoto}
                      className="flex-1 h-11 px-5 rounded-xl bg-[#008069] hover:bg-[#016B57] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <span>{submitting ? 'Signing in…' : 'Continue to chats'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('welcome');
                        setError('');
                      }}
                      className="h-11 px-4 rounded-xl text-sm font-medium text-[#54656F] hover:bg-[#F0F2F5] transition-colors cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="mt-10 pt-5 border-t border-[#E9EDEF] flex items-center justify-between gap-4 text-xs text-[#667781]">
              <span>Real-time chat · Image sharing · Voice & video calls</span>
              <button
                type="button"
                onClick={onOpenSetupGuide}
                className="inline-flex items-center gap-1.5 text-[#008069] hover:text-[#016B57] font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Firebase guide</span>
              </button>
            </div>
          </section>

          <aside className="lg:col-span-6 relative min-h-[280px] bg-[#E8EFEA] overflow-hidden">
            <img
              src="/src/assets/images/login_desk_scene_1798275276494.jpg"
              alt="Sunlit desk with a ceramic emerald mug and smartphone displaying green message bubbles"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111B21]/75 via-[#111B21]/15 to-transparent flex items-end p-8 sm:p-10">
              <div className="max-w-sm text-white">
                <p className="text-sm font-semibold">Open a second window to test live sync</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-white/85">
                  Messages, photos, typing indicators, and Jitsi call invites arrive instantly across tabs and devices.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
