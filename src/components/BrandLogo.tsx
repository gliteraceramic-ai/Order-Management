import { useState } from 'react';
import { GLITERA_LOGO_URL } from '../data/seedData';

interface BrandLogoProps {
  className?: string;
  decorative?: boolean;
}

export function BrandLogo({ className = 'h-8 w-auto object-contain', decorative = false }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    if (decorative) {
      return (
        <div className="flex items-center gap-4 text-light-on-surface select-none">
          <svg width="96" height="96" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill="#22614F" />
            <path
              d="M7 19V9L14 14L21 9V19"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-5xl font-bold tracking-tight">Glitera Ceramic</span>
        </div>
      );
    }

    return (
      <div className="inline-flex items-center gap-2.5 text-light-on-surface whitespace-nowrap shrink-0">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect width="28" height="28" rx="6" fill="#22614F" />
          <path
            d="M7 19V9L14 14L21 9V19"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="font-headline text-title-md text-light-on-surface">Glitera Ceramic</span>
      </div>
    );
  }

  return (
    <img
      src={GLITERA_LOGO_URL}
      alt={decorative ? '' : 'Glitera Ceramic'}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={className}
    />
  );
}
