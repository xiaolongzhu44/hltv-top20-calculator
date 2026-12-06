import React, { useState, useEffect } from 'react';

interface PlayerAvatarProps {
  nickname: string;
  teamTag: string;
  teamColor?: string;
  countryCode?: string;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  rank?: number;
  highlight?: 'sky' | 'gold' | 'none';
}

const SIZE_MAP = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-base',
  xl: 'w-20 h-20 text-lg',
};

function getInitials(nickname: string): string {
  const cleaned = nickname.replace(/[^a-zA-Z0-9]/g, '');
  if (!cleaned) return nickname.slice(0, 2).toUpperCase();
  if (cleaned.length <= 3) return cleaned.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

function sanitizeHexColor(hex?: string): string {
  if (!hex || !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) {
    return '#38bdf8';
  }
  return hex;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  nickname,
  teamTag,
  teamColor,
  countryCode,
  photoUrl,
  size = 'md',
  rank,
  highlight = 'none',
}) => {
  const [imgState, setImgState] = useState<'idle' | 'loaded' | 'error'>(
    photoUrl ? 'idle' : 'error',
  );

  useEffect(() => {
    setImgState(photoUrl ? 'idle' : 'error');
  }, [photoUrl]);

  const accent = sanitizeHexColor(teamColor);
  const initials = getInitials(nickname);
  const proxiedSrc = photoUrl
    ? `/api/photo-proxy?url=${encodeURIComponent(photoUrl)}`
    : '';

  const ringClass =
    highlight === 'gold'
      ? 'ring-2 ring-amber-400/90 shadow-glow-gold'
      : highlight === 'sky'
        ? 'ring-2 ring-sky-400/90 shadow-glow-sky'
        : rank === 1
          ? 'ring-2 ring-amber-400/80'
          : rank === 2
            ? 'ring-2 ring-slate-300/70'
            : rank === 3
              ? 'ring-2 ring-amber-600/75'
              : 'ring-1 ring-[#2a3b55]';

  const gradId = `jersey-${nickname.replace(/[^a-zA-Z0-9]/g, '')}-${size}`;

  return (
    <div
      className={`relative shrink-0 rounded-xl overflow-hidden bg-[#0e1626] select-none ${SIZE_MAP[size]} ${ringClass}`}
      title={`${nickname} (${teamTag})`}
    >
      {/* Sleek SVG Broadcast Jersey Portrait Fallback (always rendered underneath for zero-flicker) */}
      <svg
        viewBox="0 0 80 80"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${gradId}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
            <stop offset="55%" stopColor="#131e33" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#090f1d" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`${gradId}-jersey`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.92" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.48" />
          </linearGradient>
        </defs>

        {/* Background */}
        <rect width="80" height="80" fill={`url(#${gradId}-bg)`} />

        {/* Subtle diagonal tactical stripe */}
        <path
          d="M -10 22 L 32 -10 L 44 -10 L -10 34 Z"
          fill={accent}
          fillOpacity="0.14"
        />

        {/* Stylized pro player head & shoulders silhouette */}
        <circle cx="40" cy="27" r="12.5" fill="#1e2d47" stroke={accent} strokeOpacity="0.45" strokeWidth="1.2" />
        {/* Headset arc */}
        <path
          d="M 27 27 A 13 13 0 0 1 53 27"
          fill="none"
          stroke={accent}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <rect x="25" y="24" width="3.5" height="7" rx="1.5" fill={accent} />
        <rect x="51.5" y="24" width="3.5" height="7" rx="1.5" fill={accent} />

        {/* Esports jersey torso */}
        <path
          d="M 13 80 C 14 57 23 48 40 48 C 57 48 66 57 67 80 Z"
          fill={`url(#${gradId}-jersey)`}
        />
        {/* Jersey collar V */}
        <path
          d="M 33 48.5 L 40 56 L 47 48.5"
          fill="none"
          stroke="#0b1120"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Crisp player initials */}
        <text
          x="40"
          y="71"
          textAnchor="middle"
          fill="#f8fafc"
          fontSize="14.5"
          fontWeight="800"
          fontFamily="Inter, system-ui, sans-serif"
          letterSpacing="0.04em"
        >
          {initials}
        </text>
      </svg>

      {/* Real photo overlay via safe proxy; hidden until loaded and removed on error */}
      {proxiedSrc && imgState !== 'error' && (
        <img
          src={proxiedSrc}
          alt={nickname}
          referrerPolicy="no-referrer"
          onLoad={() => setImgState('loaded')}
          onError={() => setImgState('error')}
          className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-200 ${
            imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Bottom team color accent bar */}
      <div
        className="absolute bottom-0 inset-x-0 h-[2.5px]"
        style={{ backgroundColor: accent }}
      />

      {/* Tiny country badge on lg/xl */}
      {countryCode && (size === 'lg' || size === 'xl') && (
        <span className="absolute top-1 right-1 px-1 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase bg-[#0b1120]/85 text-slate-200 border border-slate-700/80 leading-none">
          {countryCode}
        </span>
      )}
    </div>
  );
};
