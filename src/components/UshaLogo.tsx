import React from 'react';

interface UshaLogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const UshaLogo: React.FC<UshaLogoProps> = ({
  className = '',
  showWordmark = true,
  size = 'md',
}) => {
  const dimensions = {
    sm: { crest: 28, title: 'text-lg', sub: 'text-[10px]' },
    md: { crest: 38, title: 'text-2xl', sub: 'text-[11px]' },
    lg: { crest: 56, title: 'text-4xl', sub: 'text-xs' },
    xl: { crest: 74, title: 'text-6xl', sub: 'text-sm' },
  }[size];

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <svg
        width={dimensions.crest}
        height={dimensions.crest}
        viewBox="0 0 80 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="USHA Football Original Crest"
        className="shrink-0 drop-shadow-[0_4px_14px_rgba(139,92,246,0.45)]"
      >
        <defs>
          <linearGradient id="ushaShieldBg" x1="8" y1="4" x2="72" y2="84" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#161026" />
            <stop offset="55%" stopColor="#09070F" />
            <stop offset="100%" stopColor="#1E1038" />
          </linearGradient>
          <linearGradient id="ushaPurpleRim" x1="6" y1="4" x2="74" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C084FC" />
            <stop offset="50%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
          <linearGradient id="ushaCrown" x1="20" y1="18" x2="60" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="60%" stopColor="#E9D5FF" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        </defs>

        {/* Outer Crest Shield */}
        <path
          d="M40 4L73 16V44C73 63.5 58.6 77.8 40 84C21.4 77.8 7 63.5 7 44V16L40 4Z"
          fill="url(#ushaShieldBg)"
          stroke="url(#ushaPurpleRim)"
          strokeWidth="3.5"
        />

        {/* Inner Geometric Bevel */}
        <path
          d="M40 10.5L66.5 20.2V43.5C66.5 59.3 55 71 40 76.6C25 71 13.5 59.3 13.5 43.5V20.2L40 10.5Z"
          stroke="#7C3AED"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />

        {/* Winged Angular "U" Monogram */}
        <path
          d="M23 26H32.5V47.5C32.5 52.4 35.4 55.2 40 55.2C44.6 55.2 47.5 52.4 47.5 47.5V26H57V48C57 57.6 50.2 64.2 40 64.2C29.8 64.2 23 57.6 23 48V26Z"
          fill="url(#ushaCrown)"
        />

        {/* Dynamic Football Pentagon Center Accent */}
        <polygon
          points="40,21 46.5,25.8 44,33.5 36,33.5 33.5,25.8"
          fill="#8B5CF6"
          stroke="#F3E8FF"
          strokeWidth="1.4"
        />

        {/* Precision Purple Speed Chevrons */}
        <path d="M18 32L23 35.5V42L18 38.5V32Z" fill="#A855F7" />
        <path d="M62 32L57 35.5V42L62 38.5V32Z" fill="#A855F7" />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className={`font-display font-extrabold tracking-tight text-white ${dimensions.title}`}>
            USHA <span className="text-purple-400">FOOTBALL</span>
          </div>
          <span className={`font-medium tracking-[0.22em] text-purple-300/75 uppercase ${dimensions.sub}`}>
            PRO SIMULATION
          </span>
        </div>
      )}
    </div>
  );
};
