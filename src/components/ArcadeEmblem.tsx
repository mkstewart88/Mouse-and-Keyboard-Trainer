import React from 'react';

export const ArcadeTitleEmblem: React.FC = () => (
  <svg
    viewBox="0 0 488 112"
    className="w-full max-w-[430px] h-auto select-none"
    role="img"
    aria-label="Input Arcade"
  >
    {/* Dark cabinet backing plaque */}
    <rect
      x="4"
      y="6"
      width="480"
      height="100"
      rx="8"
      fill="#141821"
      stroke="#2e3546"
      strokeWidth="3"
    />
    {/* Top subtle highlight rule */}
    <line x1="16" y1="14" x2="472" y2="14" stroke="#f5b700" strokeWidth="2.5" opacity="0.85" />
    <line x1="16" y1="98" x2="472" y2="98" stroke="#e8453c" strokeWidth="2" opacity="0.7" />

    {/* Left Arcade Target + 8-Way Compass Crest */}
    <g transform="translate(56, 56)">
      <circle r="30" fill="#101319" stroke="#f3efe6" strokeWidth="2.5" />
      <circle r="19" fill="none" stroke="#e8453c" strokeWidth="3.5" />
      <circle r="8" fill="#f5b700" stroke="#101319" strokeWidth="2" />
      {/* 4 cardinal sight ticks */}
      <line x1="0" y1="-35" x2="0" y2="-25" stroke="#2ee59d" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="0" y1="25" x2="0" y2="35" stroke="#2ee59d" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="-35" y1="0" x2="-25" y2="0" stroke="#2ee59d" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="25" y1="0" x2="35" y2="0" stroke="#2ee59d" strokeWidth="2.5" strokeLinecap="round" />
    </g>

    {/* Crisp retro arcade title lettering */}
    <text
      x="108"
      y="56"
      fill="#f3efe6"
      stroke="#080a0f"
      strokeWidth="5"
      paintOrder="stroke fill"
      fontFamily="Chakra Petch, sans-serif"
      fontWeight="700"
      fontSize="38"
      letterSpacing="3"
    >
      INPUT ARCADE
    </text>
    <text
      x="110"
      y="82"
      fill="#9aa3b5"
      fontFamily="JetBrains Mono, monospace"
      fontWeight="600"
      fontSize="11"
      letterSpacing="1.8"
    >
      AIM · MAZE · CHORDS · TACTICAL ARENA
    </text>
  </svg>
);

export const TargetIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#101319" stroke="#f3efe6" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="5.5" fill="none" stroke="#e8453c" strokeWidth="2.2" />
    <circle cx="12" cy="12" r="2.2" fill="#f5b700" />
  </svg>
);

export const MazeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" fill="#101319" stroke="#f3efe6" strokeWidth="1.8" />
    <path d="M3 10h8v6h5" stroke="#2ee59d" strokeWidth="2.2" strokeLinecap="square" />
    <path d="M15 3v7h6" stroke="#f5b700" strokeWidth="2.2" strokeLinecap="square" />
    <circle cx="17.5" cy="16.5" r="2" fill="#2ee59d" />
  </svg>
);

export const VectorIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#101319" stroke="#f3efe6" strokeWidth="1.8" />
    <path d="M8.5 15.5L15.5 8.5M15.5 8.5H10.5M15.5 8.5V13.5" stroke="#f5b700" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CrossfireIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#101319" stroke="#4da3ff" strokeWidth="1.8" />
    <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" stroke="#f3efe6" strokeWidth="1.8" strokeLinecap="round" />
    <polygon points="15,12 9.5,8.5 11,12 9.5,15.5" fill="#e8453c" stroke="#f3efe6" strokeWidth="1" />
  </svg>
);

export const KeystoneIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="#101319" stroke="#c580ff" strokeWidth="1.8" />
    <rect x="5.5" y="7.5" width="3.5" height="3.5" rx="0.7" fill="#f3efe6" />
    <rect x="10.25" y="7.5" width="3.5" height="3.5" rx="0.7" fill="#f5b700" />
    <rect x="15" y="7.5" width="3.5" height="3.5" rx="0.7" fill="#f3efe6" />
    <rect x="6.5" y="13" width="11" height="3.2" rx="0.8" fill="#2ee59d" />
  </svg>
);

export const ApexIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <polygon points="12,2.5 21,8 21,16 12,21.5 3,16 3,8" fill="#101319" stroke="#f5b700" strokeWidth="1.8" />
    <polygon points="12,6.5 17,14.5 12,12.5 7,14.5" fill="#e8453c" />
    <circle cx="12" cy="17" r="1.8" fill="#2ee59d" />
  </svg>
);

export const TrophyIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M7 4h10v5a5 5 0 0 1-10 0V4Z"
      fill="#f5b700"
      stroke="#0c0f15"
      strokeWidth="1.6"
    />
    <path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" stroke="#f5b700" strokeWidth="1.8" />
    <path d="M12 14v4M8.5 20h7" stroke="#f3efe6" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SoundOnIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M4 9.5h4l5-4v13l-5-4H4v-5Z" fill="#f3efe6" stroke="#0c0f15" strokeWidth="1.4" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="#2ee59d" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SoundOffIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M4 9.5h4l5-4v13l-5-4H4v-5Z" fill="#9aa3b5" stroke="#0c0f15" strokeWidth="1.4" />
    <path d="M16 9l5 6M21 9l-5 6" stroke="#e8453c" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const MusicOnIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M10 17V6l9-2v11" stroke="#f3efe6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="7.5" cy="17.5" r="2.6" fill="#2ee59d" stroke="#0c0f15" strokeWidth="1.2" />
    <circle cx="16.5" cy="15.5" r="2.6" fill="#f5b700" stroke="#0c0f15" strokeWidth="1.2" />
  </svg>
);

export const MusicOffIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path d="M10 17V6l9-2v11" stroke="#9aa3b5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.6" />
    <circle cx="7.5" cy="17.5" r="2.4" fill="#9aa3b5" opacity="0.6" />
    <circle cx="16.5" cy="15.5" r="2.4" fill="#9aa3b5" opacity="0.6" />
    <path d="M4 4l16 16" stroke="#e8453c" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

export const PauseIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <rect x="6" y="5" width="4.5" height="14" rx="1" fill="#f3efe6" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1" fill="#f3efe6" />
  </svg>
);

export const RestartIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <path
      d="M5 12a7 7 0 1 1 2 4.9"
      stroke="#f3efe6"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path d="M5 7.5V12h4.5" stroke="#f5b700" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
