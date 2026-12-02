import React from 'react';

interface SealStampGlyphProps {
  topText: string;
  bottomText: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const SealStampGlyph: React.FC<SealStampGlyphProps> = ({
  topText,
  bottomText,
  size = 'md',
  className = '',
}) => {
  const dimensions =
    size === 'sm'
      ? 'w-11 h-11'
      : size === 'lg'
        ? 'w-40 h-40'
        : 'w-14 h-14';

  const fontSize = size === 'sm' ? 20 : size === 'lg' ? 25 : 22;

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`${dimensions} shrink-0 select-none ${className}`}
    >
      {/* Outer cinnabar vermilion frame */}
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="7"
        fill="rgba(185, 28, 28, 0.06)"
        stroke="#B91C1C"
        strokeWidth="4.5"
      />
      {/* Inner hairline carving */}
      <rect
        x="11"
        y="11"
        width="78"
        height="78"
        rx="3"
        fill="none"
        stroke="#B91C1C"
        strokeWidth="1.5"
        strokeOpacity="0.8"
      />
      {/* Corner registration notches for authentic engraved chop feel */}
      <path
        d="M11 24 H16 M84 24 H89 M11 76 H16 M84 76 H89"
        stroke="#B91C1C"
        strokeWidth="1.2"
        strokeOpacity="0.5"
      />
      {/* Top 2 characters */}
      <text
        x="50"
        y="43"
        textAnchor="middle"
        fill="#B91C1C"
        fontSize={fontSize}
        fontWeight="900"
        letterSpacing="4"
        style={{ fontFamily: 'var(--font-serif-editorial)' }}
      >
        {topText}
      </text>
      {/* Subtle horizontal seal divider */}
      <line
        x1="22"
        y1="51"
        x2="78"
        y2="51"
        stroke="#B91C1C"
        strokeWidth="1"
        strokeOpacity="0.35"
      />
      {/* Bottom 2 characters */}
      <text
        x="50"
        y="78"
        textAnchor="middle"
        fill="#B91C1C"
        fontSize={fontSize}
        fontWeight="900"
        letterSpacing="4"
        style={{ fontFamily: 'var(--font-serif-editorial)' }}
      >
        {bottomText}
      </text>
    </svg>
  );
};
