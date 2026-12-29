import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Printer, QrCode, ScanLine, X } from 'lucide-react';
import {
  downloadBookQrLabelPng,
  generateQrDataUrl,
  getBookQrPayload,
  getBookQrShortCode,
} from '../lib/qrUtils';
import type { Book } from '../types/library';
import { BookCoverVisual } from './FolioLogo';

interface BookQrCodeGraphicProps {
  book: Pick<Book, 'id' | 'title'>;
  size?: number;
  className?: string;
}

/**
 * Reusable crisp scannable QR image with pure white quiet zone and fallback.
 */
export function BookQrCodeGraphic({ book, size = 240, className = '' }: BookQrCodeGraphicProps) {
  const payload = getBookQrPayload(book);
  const [src, setSrc] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    generateQrDataUrl(payload, Math.max(size * 2, 260))
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [payload, size]);

  return (
    <div
      className={`bg-white rounded-xl p-2 border border-stone-200 shadow-sm flex items-center justify-center ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={`QR code for ${book.title}`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain rounded-lg"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="w-full h-full aspect-square flex flex-col items-center justify-center text-stone-400 bg-stone-50 rounded-lg">
          <QrCode className="w-8 h-8 mb-1 opacity-60" />
          <span className="text-[10px] font-mono">{failed ? 'QR unavailable' : 'Generating…'}</span>
        </div>
      )}
    </div>
  );
}

interface BookQrModalProps {
  book: Book | null;
  isLibrarian?: boolean;
  onClose: () => void;
  onPrintLabel?: (book: Book) => void;
  onOpenScannerForBook?: (book: Book) => void;
  onNotify?: (msg: string) => void;
}

export function BookQrModal({
  book,
  isLibrarian = false,
  onClose,
  onPrintLabel,
  onOpenScannerForBook,
  onNotify,
}: BookQrModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [book?.id]);

  if (!book) return null;

  const payload = getBookQrPayload(book);
  const shortCode = getBookQrShortCode(book);
  const isAvail = book.availableCopies > 0;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      onNotify?.(`Copied QR ID: ${payload}`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Copy not supported in this browser.');
    }
  }

  async function handleDownload() {
    if (!book) return;
    setDownloading(true);
    try {
      await downloadBookQrLabelPng(book);
      onNotify?.(`Downloaded QR label for "${book.title}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not download QR label.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-qr-modal-title"
    >
      <div className="animate-folio-modal w-full max-w-lg liquid-glass rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200/70 dark:border-slate-700/60">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-sky-300">
            <QrCode className="w-4 h-4" />
            <span>Unique Book QR Code · {shortCode}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR code modal"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[84vh] overflow-y-auto">
          {/* Book Header Summary */}
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-16 rounded-lg overflow-hidden border border-white/70 dark:border-slate-700 shrink-0">
              <BookCoverVisual
                title={book.title}
                author={book.author}
                category={book.category}
                coverUrl={book.coverUrl}
                coverTone={book.coverTone}
                className="w-full h-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id="book-qr-modal-title"
                className="font-display text-lg font-semibold text-stone-900 dark:text-white leading-snug truncate"
              >
                {book.title}
              </h2>
              <p className="text-xs text-stone-600 dark:text-slate-300 truncate">{book.author}</p>
              <p className="font-mono text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                Shelf {book.shelfLocation} ·{' '}
                <span
                  className={
                    isAvail
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-rose-600 dark:text-rose-400 font-semibold'
                  }
                >
                  {book.availableCopies}/{book.totalCopies} available
                </span>
              </p>
            </div>
          </div>

          {/* Pure White High-Contrast QR Frame */}
          <div className="flex flex-col items-center gap-3 py-2">
            <BookQrCodeGraphic book={book} size={220} className="w-56 h-56 p-3" />

            <div className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white/75 dark:bg-[#0D1117]/75 border border-stone-200/80 dark:border-slate-700/70">
              <div className="min-w-0">
                <p className="text-[11px] text-stone-500 dark:text-slate-400">QR Code Identifier</p>
                <p className="font-mono text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                  {payload}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="liquid-option inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <p className="text-xs text-stone-600 dark:text-slate-300 text-center max-w-sm leading-relaxed">
              Librarians can scan this unique QR code in the Librarian Desk to identify this book and update its issue or return status.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-stone-200/70 dark:border-slate-700/60">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="liquid-option inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloading ? 'Preparing…' : 'Download PNG'}</span>
              </button>
              {onPrintLabel && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPrintLabel(book);
                  }}
                  className="liquid-option inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Label</span>
                </button>
              )}
            </div>

            {isLibrarian && onOpenScannerForBook ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenScannerForBook(book);
                }}
                className="liquid-cta inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>Manage Status</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="liquid-option px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
