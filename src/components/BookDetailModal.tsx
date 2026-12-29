import React from 'react';
import { X, BookOpen, MapPin, Hash, Calendar, QrCode } from 'lucide-react';
import { getBookQrShortCode } from '../lib/qrUtils';
import { BookCoverVisual } from './FolioLogo';
import type { Book } from '../types/library';

interface BookDetailModalProps {
  book: Book | null;
  monthlyLimitReached?: boolean;
  onClose: () => void;
  onIssueClick: (book: Book) => void;
  onViewQr?: (book: Book) => void;
}

export function BookDetailModal({
  book,
  monthlyLimitReached = false,
  onClose,
  onIssueClick,
  onViewQr,
}: BookDetailModalProps) {
  if (!book) return null;

  const isAvailable = book.availableCopies > 0;
  const ratio = book.totalCopies > 0 ? Math.round((book.availableCopies / book.totalCopies) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-detail-title"
    >
      <div className="animate-folio-modal w-full max-w-2xl bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
            {book.category} · Accession Details
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close book details"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-6 max-h-[82vh] overflow-y-auto">
          <BookCoverVisual
            title={book.title}
            author={book.author}
            category={book.category}
            coverUrl={book.coverUrl}
            coverTone={book.coverTone}
            className="w-full aspect-[3/4] rounded-xl border border-stone-200 dark:border-slate-700"
          />

          <div className="flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div>
                <h2
                  id="book-detail-title"
                  className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100 leading-snug"
                >
                  {book.title}
                </h2>
                <p className="text-sm text-stone-600 dark:text-slate-300 mt-1">
                  By {book.author}
                </p>
              </div>

              <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                {book.description || 'Academic library volume available for campus borrowing.'}
              </p>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-stone-200 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 text-stone-600 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span>Shelf: <strong className="font-mono text-stone-900 dark:text-stone-100">{book.shelfLocation}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-stone-600 dark:text-slate-300">
                  <Hash className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span>ISBN: <strong className="font-mono text-stone-900 dark:text-stone-100">{book.isbn}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-stone-600 dark:text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span>Published: <strong className="font-mono text-stone-900 dark:text-stone-100">{book.publishedYear}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-stone-600 dark:text-slate-300">
                  <QrCode className="w-3.5 h-3.5 text-indigo-500 dark:text-sky-400 shrink-0" />
                  <span>QR Tag: <strong className="font-mono text-stone-900 dark:text-stone-100">{getBookQrShortCode(book)}</strong></span>
                </div>
              </dl>

              {/* Real-time Availability Bar */}
              <div className="pt-2">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span
                    className={`font-semibold ${
                      isAvailable
                        ? book.availableCopies <= 1
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {isAvailable
                      ? book.availableCopies <= 1
                        ? 'Low Shelf Stock'
                        : 'Available for Issue'
                      : 'All Copies Checked Out'}
                  </span>
                  <span className="font-mono text-stone-600 dark:text-slate-300">
                    {book.availableCopies} of {book.totalCopies} on shelf
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isAvailable
                        ? book.availableCopies <= 1
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                        : 'bg-red-500'
                    }`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
              {onViewQr ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewQr(book);
                  }}
                  className="liquid-option inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>View QR Code</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-lg text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={!isAvailable || monthlyLimitReached}
                  onClick={() => {
                    onClose();
                    onIssueClick(book);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  {!isAvailable
                    ? 'Currently Unavailable'
                    : monthlyLimitReached
                    ? 'Monthly Limit Reached (10/10)'
                    : 'Issue This Book'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
