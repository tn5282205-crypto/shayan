import { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';
import { formatCallDuration } from '../lib/format';

interface VoiceMessagePlayerProps {
  src: string;
  initialDuration?: number;
  isOwn: boolean;
}

export function VoiceMessagePlayer({
  src,
  initialDuration = 0,
  isOwn,
}: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(initialDuration);
    setLoadError(false);
  }, [initialDuration, src]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || loadError) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch {
        setLoadError(true);
      }
    } else {
      audio.pause();
    }
  };

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[215px] sm:min-w-[245px] py-0.5">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(Math.round(d));
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => setLoadError(true)}
        className="hidden"
      />

      <button
        type="button"
        onClick={() => void togglePlayback()}
        disabled={loadError}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
          isOwn
            ? 'bg-[#008069] hover:bg-[#016B57] text-white'
            : 'bg-[#00A884] hover:bg-[#008069] text-white'
        }`}
      >
        {playing ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        {loadError ? (
          <p className="text-xs text-[#B91C1C]">Audio unavailable</p>
        ) : (
          <>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.1}
              value={Math.min(currentTime, duration > 0 ? duration : 1)}
              aria-label="Seek voice message"
              onChange={(e) => {
                const next = Number(e.target.value);
                if (audioRef.current) audioRef.current.currentTime = next;
                setCurrentTime(next);
              }}
              className="w-full h-1.5 rounded-full accent-[#008069] cursor-pointer block"
              style={{
                background: `linear-gradient(to right, #008069 ${progress}%, rgba(17,27,33,0.16) ${progress}%)`,
              }}
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-[#667781] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Mic className="h-3 w-3 text-[#008069]" />
                <span>{formatCallDuration(Math.floor(playing || currentTime > 0 ? currentTime : duration))}</span>
              </span>
              {duration > 0 && playing && (
                <span>{formatCallDuration(Math.floor(duration))}</span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
