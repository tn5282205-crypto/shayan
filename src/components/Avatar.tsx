import { useState } from 'react';
import { Users } from 'lucide-react';
import { getAvatarTone, getInitials } from '../lib/format';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  showOnline?: boolean;
  online?: boolean;
  imgClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-lg',
};

export function Avatar({
  name,
  src,
  size = 'md',
  isGroup = false,
  showOnline = false,
  online = false,
  imgClassName,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  return (
    <div className="relative shrink-0">
      {showImage ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src || '')}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-[#E9EDEF] ${imgClassName || 'bg-[#F0F2F5]'}`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} rounded-full flex items-center justify-center font-semibold select-none ${
            isGroup ? 'bg-[#008069] text-white' : getAvatarTone(name)
          }`}
        >
          {isGroup ? <Users className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} /> : getInitials(name)}
        </div>
      )}
      {showOnline && online && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#00A884] ring-2 ring-white"
        />
      )}
    </div>
  );
}
