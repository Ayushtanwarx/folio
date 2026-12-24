import React, { useMemo, useState } from 'react';
import { Bell, BellRing, Calendar, Check, MapPin, Search, Sparkles } from 'lucide-react';
import { BookCoverVisual } from './FolioLogo';
import {
  formatArrivalDate,
  getNextMonthInfo,
  UPCOMING_BOOKS,
  type UpcomingBook,
} from '../data/upcomingCatalog';
import { BOOK_CATEGORIES } from '../types/library';

interface UpcomingBooksViewProps {
  reservedIds: string[];
  onToggleReserve: (book: UpcomingBook) => void;
  onBrowseCatalog: () => void;
}

export function UpcomingBooksView({
  reservedIds,
  onToggleReserve,
  onBrowseCatalog,
}: UpcomingBooksViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [savedOnly, setSavedOnly] = useState(false);

  const nextMonth = useMemo(() => getNextMonthInfo(), []);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return UPCOMING_BOOKS.filter((b) => {
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (savedOnly && !reservedIds.includes(b.id)) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.shelfDestination.toLowerCase().includes(q)
      );
    });
  }, [search, selectedCategory, savedOnly, reservedIds]);

  const totalIncomingCopies = UPCOMING_BOOKS.reduce((sum, b) => sum + b.expectedCopies, 0);

  return (
    <div className="space-y-8 animate-folio-in">
      {/* Vibrant Liquid-Glass Banner for Next Month Arrivals */}
      <section className="liquid-glass relative overflow-hidden rounded-3xl p-6 sm:p-9">
        <div
          className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-gradient-to-br from-indigo-500/25 via-sky-400/20 to-teal-300/20 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -left-16 -bottom-16 w-64 h-64 rounded-full bg-gradient-to-tr from-fuchsia-500/20 via-rose-400/15 to-amber-300/20 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-sky-300">
              <Sparkles className="w-4 h-4" />
              <span>Arriving Next Month · {nextMonth.label}</span>
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-stone-900 dark:text-white leading-tight text-balance">
              Upcoming releases arriving on campus shelves in {nextMonth.label}.
            </h1>
            <p className="text-sm sm:text-base text-stone-600 dark:text-slate-300 leading-relaxed">
              Preview next month&apos;s new academic editions and tap <strong>Notify Me</strong> to bookmark titles so you can issue them the moment they are shelved.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="liquid-option px-4 py-2.5 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
            >
              Back to Live Catalog
            </button>
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="relative grid grid-cols-2 sm:grid-cols-3 gap-4 mt-7 pt-6 border-t border-stone-200/70 dark:border-slate-700/60">
          <div>
            <p className="text-xs text-stone-500 dark:text-slate-400">Scheduled Titles</p>
            <p className="font-mono text-2xl font-semibold text-indigo-700 dark:text-sky-300 mt-0.5">
              {UPCOMING_BOOKS.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-stone-500 dark:text-slate-400">Incoming Copies</p>
            <p className="font-mono text-2xl font-semibold text-teal-700 dark:text-emerald-300 mt-0.5">
              {totalIncomingCopies}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-stone-500 dark:text-slate-400">Saved Arrival Alerts</p>
            <p className="font-mono text-2xl font-semibold text-fuchsia-700 dark:text-fuchsia-300 mt-0.5">
              {reservedIds.length}
            </p>
          </div>
        </div>
      </section>

      {/* Liquid Glass Search & Category Options */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-indigo-500 dark:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search upcoming titles, authors, or wings..."
              className="liquid-glass w-full pl-10 pr-4 py-2.5 text-sm rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setSavedOnly((prev) => !prev)}
            className={`liquid-option px-4 py-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              savedOnly ? 'liquid-option-emerald' : ''
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>{savedOnly ? `Showing Saved (${reservedIds.length})` : `My Arrival Alerts (${reservedIds.length})`}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {['All', ...BOOK_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`liquid-option px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat ? 'liquid-option-active' : ''
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {/* Upcoming Books Grid */}
      {filteredBooks.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center space-y-4">
          <p className="text-sm text-stone-600 dark:text-slate-300">
            {savedOnly
              ? 'You have not saved any arrival alerts yet. Tap "Notify Me" on any upcoming release.'
              : 'No upcoming books match your current filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('All');
              setSavedOnly(false);
            }}
            className="liquid-option px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredBooks.map((book) => {
            const isReserved = reservedIds.includes(book.id);
            const arrivalDate = formatArrivalDate(book.expectedDay);

            return (
              <article
                key={book.id}
                className="group liquid-glass relative overflow-hidden rounded-2xl p-5 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1"
              >
                {/* Soft color gradient wash per book */}
                <div
                  className={`absolute inset-x-0 top-0 h-28 bg-gradient-to-b ${book.accentGradient} pointer-events-none`}
                  aria-hidden="true"
                />

                <div className="relative flex gap-4">
                  <div className="w-24 h-32 rounded-xl overflow-hidden border border-white/60 dark:border-slate-700/70 shadow-sm shrink-0">
                    <BookCoverVisual
                      title={book.title}
                      author={book.author}
                      category={book.category}
                      coverUrl={book.coverUrl}
                      coverTone={book.coverTone}
                      className="w-full h-full"
                    />
                  </div>

                  <div className="min-w-0 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-indigo-700 dark:text-sky-300 truncate">
                        {book.category} · {book.editionNote}
                      </p>
                      <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-white mt-1 leading-snug line-clamp-2">
                        {book.title}
                      </h2>
                      <p className="text-sm text-stone-600 dark:text-slate-300 mt-1 truncate">
                        {book.author}
                      </p>
                    </div>

                    <div className="mt-2 space-y-1 text-xs text-stone-600 dark:text-slate-300">
                      <p className="flex items-center gap-1.5 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>Arrives {arrivalDate}</span>
                      </p>
                      <p className="flex items-center gap-1.5 font-mono truncate">
                        <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="truncate">{book.shelfDestination}</span>
                      </p>
                    </div>
                  </div>
                </div>

                <p className="relative text-xs text-stone-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {book.description}
                </p>

                <div className="relative pt-3 border-t border-stone-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3">
                  <span className="font-mono text-xs text-stone-600 dark:text-slate-300">
                    {book.expectedCopies} incoming copies
                  </span>

                  <button
                    type="button"
                    onClick={() => onToggleReserve(book)}
                    className={`liquid-option px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      isReserved ? 'liquid-option-emerald' : 'liquid-option-active'
                    }`}
                  >
                    {isReserved ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Alert Saved</span>
                      </>
                    ) : (
                      <>
                        <Bell className="w-3.5 h-3.5" />
                        <span>Notify Me</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
