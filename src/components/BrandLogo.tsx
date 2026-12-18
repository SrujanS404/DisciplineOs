import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 30, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="DisciplineOS logo"
      className={`shrink-0 ${className}`.trim()}
    >
      <rect x="2" y="2" width="60" height="60" rx="15" fill="#2563EB" />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="14.25"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />

      {/* Left open hand cradling D */}
      <path
        d="M 28.5 52.5 C 17 50.8 10 43.8 8.4 33.8 C 7.5 28.2 7.8 24.5 9.2 23.8 C 10.4 23.2 11.1 24.5 11.4 26.2 L 10.9 20.0 C 10.8 18.2 12.8 17.6 13.7 19.2 L 14.3 20.5 L 14.2 16.4 C 14.2 14.7 16.4 14.4 17.0 16.2 L 17.8 26.8 L 19.6 24.5 C 20.8 23.1 22.7 24.2 21.8 26.0 L 18.4 33.4 C 17.4 37.8 20.2 43.6 29.2 47.8 Z"
        fill="#DBEAFE"
      />

      {/* Right open hand cradling D */}
      <path
        d="M 35.5 52.5 C 47 50.8 54 43.8 55.6 33.8 C 56.5 28.2 56.2 24.5 54.8 23.8 C 53.6 23.2 52.9 24.5 52.6 26.2 L 53.1 20.0 C 53.2 18.2 51.2 17.6 50.3 19.2 L 49.7 20.5 L 49.8 16.4 C 49.8 14.7 47.6 14.4 47.0 16.2 L 46.2 26.8 L 44.4 24.5 C 43.2 23.1 41.3 24.2 42.2 26.0 L 45.6 33.4 C 46.6 37.8 43.8 43.6 34.8 47.8 Z"
        fill="#DBEAFE"
      />

      {/* Central bold D monogram */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M 25.5 17 H 31.8 C 36.4 17 39 21.5 39 29 C 39 36.5 36.4 41 31.8 41 H 25.5 Z M 29.5 21.4 V 36.6 H 31.5 C 33.8 36.6 35 33.8 35 29 C 35 24.2 33.8 21.4 31.5 21.4 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
