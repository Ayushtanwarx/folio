import React, { useMemo, useState } from 'react';
import { ArrowDownRight, BookOpen, Clock, Compass, MapPin, QrCode } from 'lucide-react';
import { LIBRARY_WINGS, STUDY_MOODS, type LibraryWing } from '../data/libraryWings';
import type { Book } from '../types/library';
import { BookCoverVisual } from './FolioLogo';

interface CampusWingsShowcaseProps {
  books: Book[];
  activeWingId: string | null;
  onSelectWing: (wing: LibraryWing) => void;
  onInspectBook: (book: Book) => void;
  onViewQr: (book: Book) => void;
  onIssueBook: (book: Book) => void;
  monthlyLimitReached?: boolean;
}

export function CampusWingsShowcase({
  books,
  activeWingId,
  onSelectWing,
  onInspectBook,
  onViewQr,
  onIssueBook,
  monthlyLimitReached = false,
}: CampusWingsShowcaseProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [activeMoodId, setActiveMoodId] = useState<string>(STUDY_MOODS[0].id);

  const wingStats = useMemo(() => {
    const map: Record<string, { titles: number; available: number; total: number }> = {};
    for (const wing of LIBRARY_WINGS) {
      const matching = books.filter((b) => wing.categories.includes(b.category));
      map[wing.id] = {
        titles: matching.length,
        available: matching.reduce((sum, b) => sum + b.availableCopies, 0),
        total: matching.reduce((sum, b) => sum + b.totalCopies, 0),
      };
    }
    return map;
  }, [books]);

  const activeMood = useMemo(
    () => STUDY_MOODS.find((m) => m.id === activeMoodId) || STUDY_MOODS[0],
    [activeMoodId]
  );

  const moodWing = useMemo(
    () => LIBRARY_WINGS.find((w) => w.id === activeMood.wingId) || LIBRARY_WINGS[0],
    [activeMood.wingId]
  );

  const moodBooks = useMemo(() => {
    const matching = books.filter((b) => activeMood.categories.includes(b.category));
    const sorted = [...matching].sort((a, b) => b.availableCopies - a.availableCopies);
    return sorted.slice(0, 4);
  }, [books, activeMood.categories]);

  const moodAvailableTotal = useMemo(
    () =>
      books
        .filter((b) => activeMood.categories.includes(b.category))
        .reduce((sum, b) => sum + b.availableCopies, 0),
    [books, activeMood.categories]
  );

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <div className="space-y-8">
      {/* SECTION A: Campus Library Wings & Shelf Photography Gallery */}
      <section className="space-y-4" aria-labelledby="campus-wings-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-sky-300">
              <Compass className="w-3.5 h-3.5" />
              <span>Library Spaces · Live Shelf Counts</span>
            </p>
            <h2
              id="campus-wings-heading"
              className="font-display text-2xl sm:text-3xl font-semibold text-stone-900 dark:text-white mt-0.5 text-balance"
            >
              Explore our reading wings &amp; shelves
            </h2>
          </div>
          <p className="text-xs text-stone-600 dark:text-slate-300">
            Select any wing to filter matching volumes directly in the catalog below.
          </p>
        </div>

        {/* Balanced 2-Row Editorial Bento Gallery */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
          {LIBRARY_WINGS.map((wing, idx) => {
            const stats = wingStats[wing.id] || { titles: 0, available: 0, total: 0 };
            const isSelected = activeWingId === wing.id;
            const colSpan =
              idx === 0
                ? 'md:col-span-7 min-h-[290px] sm:min-h-[330px]'
                : idx === 1
                ? 'md:col-span-5 min-h-[290px] sm:min-h-[330px]'
                : 'md:col-span-6 min-h-[260px] sm:min-h-[290px]';

            return (
              <button
                key={wing.id}
                type="button"
                onClick={() => onSelectWing(wing)}
                className={`group relative ${colSpan} rounded-3xl overflow-hidden text-left cursor-pointer border transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  isSelected
                    ? 'border-indigo-500 dark:border-sky-400 ring-2 ring-indigo-500/35 dark:ring-sky-400/35 shadow-[0_18px_40px_-14px_rgba(37,99,235,0.45)]'
                    : 'border-white/80 dark:border-slate-700/60 shadow-[0_14px_34px_-16px_rgba(15,23,42,0.32)] hover:-translate-y-0.5 hover:shadow-[0_20px_42px_-16px_rgba(37,99,235,0.32)]'
                }`}
              >
                {/* Wing Photograph */}
                {!failedImages[wing.id] ? (
                  <img
                    src={wing.imageUrl}
                    alt={wing.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed(wing.id)}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-indigo-900 via-slate-800 to-teal-900 flex items-center justify-center">
                    <BookOpen className="w-12 h-12 text-white/40" />
                  </div>
                )}

                {/* Measured High-Contrast Scrim */}
                <div
                  className={`absolute inset-0 bg-gradient-to-t ${wing.accentGradient}`}
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent"
                  aria-hidden="true"
                />

                {/* Card Content */}
                <div className="relative h-full p-5 sm:p-6 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-medium text-white/90 drop-shadow-sm">
                      {wing.floor} · {wing.ambiance}
                    </p>
                    <span
                      className={`w-9 h-9 rounded-xl backdrop-blur-md flex items-center justify-center border transition-colors shrink-0 ${
                        isSelected
                          ? 'bg-sky-400 text-slate-950 border-white/70'
                          : 'bg-white/15 text-white border-white/30 group-hover:bg-white/28'
                      }`}
                      aria-hidden="true"
                    >
                      <ArrowDownRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
                    </span>
                  </div>

                  <div className="space-y-1.5 max-w-lg">
                    <h3 className="font-display text-xl sm:text-2xl font-semibold text-white leading-snug drop-shadow-sm">
                      {wing.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-white/85 leading-relaxed line-clamp-2">
                      {wing.subtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5 text-xs font-mono text-white/90">
                      <span>{stats.titles} titles</span>
                      <span aria-hidden="true" className="text-white/50">·</span>
                      <span className="text-emerald-300 font-semibold">
                        {stats.available} on shelf
                      </span>
                      <span aria-hidden="true" className="text-white/50">·</span>
                      <span className="inline-flex items-center gap-1 text-white/80 font-sans">
                        <Clock className="w-3 h-3" />
                        {wing.hours}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION B: Interactive Virtual Bookshelf Spotlight ("Pick by Study Mood") */}
      {books.length > 0 && (
        <section
          className="liquid-glass relative overflow-hidden rounded-3xl p-5 sm:p-7 space-y-6"
          aria-labelledby="study-mood-heading"
        >
          <div
            className="absolute -left-24 -bottom-24 w-80 h-80 rounded-full bg-gradient-to-tr from-amber-400/16 via-rose-400/10 to-indigo-400/15 blur-3xl pointer-events-none"
            aria-hidden="true"
          />

          {/* Header & Liquid Mood Switcher */}
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-indigo-700 dark:text-sky-300">
                Curated Reading Shelf · Interactive Pick
              </p>
              <h2
                id="study-mood-heading"
                className="font-display text-2xl font-semibold text-stone-900 dark:text-white mt-0.5"
              >
                Pick a shelf by study mood
              </h2>
            </div>

            <div className="liquid-track flex items-center gap-1 p-1 rounded-2xl overflow-x-auto max-w-full">
              {STUDY_MOODS.map((mood) => (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => setActiveMoodId(mood.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    activeMoodId === mood.id
                      ? 'liquid-option liquid-option-active'
                      : 'text-stone-700 dark:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {mood.label}
                </button>
              ))}
            </div>
          </div>

          {/* Split Atmosphere Photo + Tactile Virtual Bookshelf Ledge */}
          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Matching Wing Snapshot */}
            <div className="lg:col-span-4 relative rounded-2xl overflow-hidden min-h-[220px] border border-white/75 dark:border-slate-700/60 shadow-sm">
              {!failedImages[`mood-${moodWing.id}`] ? (
                <img
                  src={moodWing.imageUrl}
                  alt={moodWing.imageAlt}
                  referrerPolicy="no-referrer"
                  onError={() => markImageFailed(`mood-${moodWing.id}`)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-indigo-900" />
              )}
              <div
                className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/48 to-slate-950/15"
                aria-hidden="true"
              />
              <div className="relative h-full p-5 flex flex-col justify-end text-white space-y-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-200">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{moodWing.floor} · {moodWing.ambiance}</span>
                </p>
                <h3 className="font-display text-xl font-semibold leading-snug">
                  {activeMood.headline}
                </h3>
                <p className="text-xs text-white/85 leading-relaxed">
                  {activeMood.description}
                </p>
                <p className="font-mono text-xs text-emerald-300 font-semibold pt-1">
                  {moodAvailableTotal} copies ready to borrow
                </p>
              </div>
            </div>

            {/* Right: Tactile Glass-and-Oak Shelf Showcase */}
            <div className="lg:col-span-8 flex flex-col justify-end">
              {moodBooks.length === 0 ? (
                <div className="h-full min-h-[220px] rounded-2xl border border-dashed border-stone-300 dark:border-slate-700 flex items-center justify-center p-6 text-sm text-stone-600 dark:text-slate-300">
                  Books for this mood will appear once added to the catalog.
                </div>
              ) : (
                <div className="relative pt-3 pb-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-end px-2 sm:px-4">
                    {moodBooks.map((book) => {
                      const isAvail = book.availableCopies > 0;
                      return (
                        <div
                          key={book.id}
                          className="group flex flex-col items-center gap-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => onInspectBook(book)}
                            className="w-full max-w-[148px] aspect-[3/4] rounded-xl overflow-hidden border border-white/80 dark:border-slate-600/70 shadow-[0_14px_24px_-10px_rgba(15,23,42,0.42)] transition-transform duration-300 ease-out group-hover:-translate-y-2 cursor-pointer"
                            aria-label={`Inspect ${book.title}`}
                          >
                            <BookCoverVisual
                              title={book.title}
                              author={book.author}
                              category={book.category}
                              coverUrl={book.coverUrl}
                              coverTone={book.coverTone}
                              className="w-full h-full"
                            />
                          </button>

                          <div className="w-full max-w-[148px] flex items-center justify-between gap-1 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onInspectBook(book)}
                              className="font-medium text-stone-900 dark:text-stone-100 truncate hover:text-indigo-600 dark:hover:text-sky-300 cursor-pointer text-left"
                              title={book.title}
                            >
                              {book.title}
                            </button>
                            <span
                              className={`font-mono shrink-0 font-semibold ${
                                isAvail
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {book.availableCopies}/{book.totalCopies}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Sculpted Glass & Oak Shelf Ledge */}
                  <div
                    className="mt-2 h-3.5 w-full rounded-xl bg-gradient-to-b from-amber-200/90 via-amber-300/80 to-amber-500/75 dark:from-slate-600/85 dark:via-slate-700/80 dark:to-slate-900/90 border border-white/70 dark:border-slate-500/40 shadow-[0_10px_22px_-8px_rgba(120,53,15,0.35)] dark:shadow-[0_12px_26px_-8px_rgba(0,0,0,0.65)]"
                    aria-hidden="true"
                  />

                  {/* Quick Shelf Actions for Top Highlighted Pick */}
                  {moodBooks[0] && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-2">
                      <p className="text-xs text-stone-600 dark:text-slate-300 min-w-0 truncate">
                        Featured on shelf:{' '}
                        <strong className="text-stone-900 dark:text-white font-semibold">
                          {moodBooks[0].title}
                        </strong>{' '}
                        <span className="font-mono text-stone-500 dark:text-slate-400">
                          · {moodBooks[0].shelfLocation}
                        </span>
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onViewQr(moodBooks[0])}
                          className="liquid-option p-2 rounded-xl cursor-pointer"
                          title={`View QR code for ${moodBooks[0].title}`}
                          aria-label={`View QR code for ${moodBooks[0].title}`}
                        >
                          <QrCode className="w-3.5 h-3.5 text-indigo-700 dark:text-sky-300" />
                        </button>
                        <button
                          type="button"
                          disabled={moodBooks[0].availableCopies <= 0 || monthlyLimitReached}
                          onClick={() => onIssueBook(moodBooks[0])}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap ${
                            moodBooks[0].availableCopies <= 0 || monthlyLimitReached
                              ? 'bg-stone-200 dark:bg-slate-800 text-stone-500 cursor-not-allowed'
                              : 'liquid-cta cursor-pointer'
                          }`}
                        >
                          {moodBooks[0].availableCopies <= 0
                            ? 'Checked Out'
                            : monthlyLimitReached
                            ? 'Monthly Limit (10/10)'
                            : 'Issue Featured Book'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
