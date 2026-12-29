import React, { useEffect, useState } from 'react';
import { CheckSquare, Printer, QrCode, Square, X } from 'lucide-react';
import { getBookQrPayload, getBookQrShortCode } from '../lib/qrUtils';
import type { Book } from '../types/library';
import { BookQrCodeGraphic } from './BookQrModal';

interface QrLabelSheetModalProps {
  isOpen: boolean;
  books: Book[];
  initialSelectedIds?: string[];
  onClose: () => void;
}

export function QrLabelSheetModal({
  isOpen,
  books,
  initialSelectedIds,
  onClose,
}: QrLabelSheetModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [labelSize, setLabelSize] = useState<'compact' | 'standard'>('standard');

  useEffect(() => {
    if (!isOpen) return;
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      setSelectedIds(initialSelectedIds);
    } else {
      setSelectedIds(books.map((b) => b.id));
    }
  }, [isOpen, initialSelectedIds, books]);

  if (!isOpen) return null;

  const selectedBooks = books.filter((b) => selectedIds.includes(b.id));
  const allSelected = books.length > 0 && selectedIds.length === books.length;

  function toggleBook(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleSelectToggleAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(books.map((b) => b.id));
    }
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div
      className="qr-print-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[3px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-sheet-title"
    >
      <div className="qr-print-container animate-folio-modal w-full max-w-5xl max-h-[90vh] flex flex-col liquid-glass rounded-3xl overflow-hidden shadow-2xl">
        {/* Non-print toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-stone-200/70 dark:border-slate-700/60">
          <div>
            <h2
              id="qr-sheet-title"
              className="font-display text-xl font-semibold text-stone-900 dark:text-white flex items-center gap-2"
            >
              <QrCode className="w-5 h-5 text-indigo-600 dark:text-sky-400" />
              <span>Printable Book QR Labels</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-slate-300 mt-0.5">
              Select volumes below and print high-contrast sticker labels for shelf spines and inside covers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close printable labels modal"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Non-print controls */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-stone-200/60 dark:border-slate-700/50 bg-white/40 dark:bg-slate-900/30">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSelectToggleAll}
              className="liquid-option inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer"
            >
              {allSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-indigo-600 dark:text-sky-300" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>
                {allSelected ? 'Deselect All' : 'Select All'} ({selectedIds.length}/{books.length})
              </span>
            </button>

            <div className="liquid-track flex items-center gap-1 p-1 rounded-xl">
              {(['compact', 'standard'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setLabelSize(sz)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                    labelSize === sz
                      ? 'liquid-option liquid-option-active'
                      : 'text-stone-700 dark:text-slate-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={selectedBooks.length === 0}
            onClick={handlePrint}
            className="liquid-cta inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Printer className="w-4 h-4" />
            <span>Print {selectedBooks.length} Label{selectedBooks.length === 1 ? '' : 's'}</span>
          </button>
        </div>

        {/* Scrollable Sheet Preview */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Checkbox Picker (non-print) */}
          {books.length > 1 && (
            <div className="no-print flex flex-wrap gap-2">
              {books.map((book) => {
                const active = selectedIds.includes(book.id);
                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => toggleBook(book.id)}
                    className={`liquid-option px-3 py-1.5 text-xs font-medium rounded-lg max-w-[220px] truncate cursor-pointer ${
                      active ? 'liquid-option-active' : ''
                    }`}
                    title={book.title}
                  >
                    {book.title}
                  </button>
                );
              })}
            </div>
          )}

          {/* Printable Sticker Grid */}
          {selectedBooks.length === 0 ? (
            <div className="no-print py-16 text-center text-sm text-stone-600 dark:text-slate-300">
              Select at least one book above to generate printable QR labels.
            </div>
          ) : (
            <div
              className={`qr-print-grid grid gap-4 ${
                labelSize === 'compact'
                  ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {selectedBooks.map((book) => (
                <div
                  key={book.id}
                  className="qr-print-card bg-white text-slate-900 border border-slate-300 rounded-xl p-4 flex flex-col items-center text-center gap-2 break-inside-avoid"
                >
                  <p className="text-[10px] font-semibold tracking-wide text-indigo-700">
                    Folio University Library · {getBookQrShortCode(book)}
                  </p>
                  <BookQrCodeGraphic
                    book={book}
                    size={labelSize === 'compact' ? 120 : 156}
                    className={labelSize === 'compact' ? 'w-28 h-28 p-1.5' : 'w-36 h-36 p-2'}
                  />
                  <div className="w-full min-w-0 space-y-0.5">
                    <p className="font-display text-sm font-semibold text-slate-900 leading-tight line-clamp-2">
                      {book.title}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">{book.author}</p>
                    <p className="font-mono text-[10px] text-slate-700 pt-1">
                      Shelf {book.shelfLocation} · {book.isbn}
                    </p>
                    <p className="font-mono text-[9px] text-slate-500 truncate">
                      {getBookQrPayload(book)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
