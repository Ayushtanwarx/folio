import React, { useState } from 'react';
import type { CoverTone } from '../types/library';

export function FolioLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="8"
        className="fill-indigo-600 dark:fill-indigo-500"
      />
      <path
        d="M10.5 11.5C10.5 10.6716 11.1716 10 12 10H16.5C17.3284 10 18 10.6716 18 11.5V25.5C17.2 24.7 16 24.3 14.5 24.3H11.5C10.9477 24.3 10.5 23.8523 10.5 23.3V11.5Z"
        className="fill-white/95"
      />
      <path
        d="M25.5 11.5C25.5 10.6716 24.8284 10 24 10H19.5C18.6716 10 18 10.6716 18 11.5V25.5C18.8 24.7 20 24.3 21.5 24.3H24.5C25.0523 24.3 25.5 23.8523 25.5 23.3V11.5Z"
        className="fill-white/75"
      />
    </svg>
  );
}

const TONE_CLASSES: Record<
  CoverTone,
  { bg: string; foil: string; spine: string; text: string }
> = {
  lapis: {
    bg: 'from-[#1B365D] to-[#11223D]',
    foil: 'border-amber-200/40 text-amber-100',
    spine: 'bg-white/15',
    text: 'text-white',
  },
  forest: {
    bg: 'from-[#1A4331] to-[#0F2A1E]',
    foil: 'border-amber-200/35 text-amber-100',
    spine: 'bg-white/15',
    text: 'text-white',
  },
  ivory: {
    bg: 'from-[#EDE8DE] to-[#DDD5C7]',
    foil: 'border-stone-700/30 text-stone-800',
    spine: 'bg-stone-900/10',
    text: 'text-stone-900',
  },
  burgundy: {
    bg: 'from-[#5A1E2B] to-[#3B111A]',
    foil: 'border-amber-200/40 text-amber-100',
    spine: 'bg-white/15',
    text: 'text-white',
  },
  slate: {
    bg: 'from-[#283548] to-[#18202C]',
    foil: 'border-sky-200/35 text-sky-100',
    spine: 'bg-white/15',
    text: 'text-white',
  },
  ochre: {
    bg: 'from-[#7C4D1E] to-[#523212]',
    foil: 'border-amber-100/40 text-amber-50',
    spine: 'bg-white/15',
    text: 'text-white',
  },
};

export function BookCoverVisual({
  title,
  author,
  category,
  coverUrl,
  coverTone = 'lapis',
  className = '',
}: {
  title: string;
  author: string;
  category: string;
  coverUrl?: string;
  coverTone?: CoverTone;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const tone = TONE_CLASSES[coverTone] || TONE_CLASSES.lapis;

  if (coverUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden bg-stone-100 dark:bg-slate-800 ${className}`}
      >
        <img
          src={coverUrl}
          alt={`Cover of ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${tone.bg} p-4 flex flex-col justify-between select-none ${className}`}
    >
      {/* Subtle book spine groove */}
      <div
        className={`absolute inset-y-0 left-3 w-px ${tone.spine}`}
        aria-hidden="true"
      />
      <div className="pl-3 pt-1">
        <p className={`text-[10px] tracking-widest uppercase opacity-75 ${tone.text}`}>
          {category}
        </p>
      </div>
      <div className={`ml-3 my-auto border-y py-3 ${tone.foil}`}>
        <p className={`font-display text-base font-semibold leading-snug line-clamp-3 ${tone.text}`}>
          {title}
        </p>
      </div>
      <div className="pl-3 pb-1 flex items-end justify-between gap-2">
        <p className={`text-xs opacity-80 truncate ${tone.text}`}>{author}</p>
        <svg
          viewBox="0 0 24 24"
          className={`w-4 h-4 shrink-0 opacity-60 ${tone.text}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7" />
          <path d="M12 5v14M5 12h14" />
        </svg>
      </div>
    </div>
  );
}
