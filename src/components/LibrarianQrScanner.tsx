import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  BellRing,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Keyboard,
  Pencil,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Upload,
} from 'lucide-react';
import {
  markLoanFinePaid,
  sendLibrarianReminder,
  simulateOverdueDays,
} from '../lib/libraryService';
import { computeLoanState, formatCurrency, formatShortDate, toMillis } from '../lib/libraryUtils';
import {
  findBookFromQrPayload,
  getBookQrPayload,
  getBookQrShortCode,
} from '../lib/qrUtils';
import type { Book, Loan } from '../types/library';
import { BookQrCodeGraphic } from './BookQrModal';
import { BookCoverVisual } from './FolioLogo';

interface LibrarianQrScannerProps {
  books: Book[];
  allLoans: Loan[];
  initialBookId?: string | null;
  onClearInitialBook?: () => void;
  onReturnLoan: (loan: Loan) => void;
  onIssueBook: (book: Book) => void;
  onEditBook: (book: Book) => void;
  onOpenQrModal: (book: Book) => void;
  onPrintLabel: (book: Book) => void;
  onNotify: (msg: string) => void;
}

type ScanMode = 'camera' | 'upload' | 'manual';

interface ScanHistoryEntry {
  bookId: string;
  scannedAt: number;
  source: ScanMode | 'quick';
}

export function LibrarianQrScanner({
  books,
  allLoans,
  initialBookId,
  onClearInitialBook,
  onReturnLoan,
  onIssueBook,
  onEditBook,
  onOpenQrModal,
  onPrintLabel,
  onNotify,
}: LibrarianQrScannerProps) {
  const [scanMode, setScanMode] = useState<ScanMode>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [manualInput, setManualInput] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastRawCode, setLastRawCode] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(initialBookId || null);
  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [decodingImage, setDecodingImage] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastDecodedRef = useRef<{ value: string; time: number }>({ value: '', time: 0 });
  const booksRef = useRef<Book[]>(books);

  useEffect(() => {
    booksRef.current = books;
  }, [books]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const recordBookSelection = useCallback(
    (book: Book, source: ScanMode | 'quick', raw?: string) => {
      setSelectedBookId(book.id);
      setScanError(null);
      if (raw) setLastRawCode(raw);
      setScanHistory((prev) => [
        { bookId: book.id, scannedAt: Date.now(), source },
        ...prev.filter((item) => item.bookId !== book.id),
      ].slice(0, 8));
    },
    []
  );

  // Sync if LibrarianDesk opened scanner targeting a specific book
  useEffect(() => {
    if (!initialBookId) return;
    const match = books.find((b) => b.id === initialBookId);
    if (match) {
      recordBookSelection(match, 'quick', getBookQrPayload(match));
      onClearInitialBook?.();
    }
  }, [initialBookId, books, recordBookSelection, onClearInitialBook]);

  const handleDecodedPayload = useCallback(
    (raw: string, source: ScanMode) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      const found = findBookFromQrPayload(trimmed, booksRef.current);
      setLastRawCode(trimmed);

      if (!found) {
        setScanError(`No library book matched code "${trimmed}". Check the label or try ISBN.`);
        return;
      }

      recordBookSelection(found, source, trimmed);
      onNotify(`QR identified: "${found.title}" (${found.availableCopies}/${found.totalCopies} on shelf).`);

      if (source === 'camera') {
        stopCamera();
      }
    },
    [recordBookSelection, onNotify, stopCamera]
  );

  const scanFrameLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;

    if (video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (decoded?.data) {
          const now = Date.now();
          const isDuplicate =
            decoded.data === lastDecodedRef.current.value &&
            now - lastDecodedRef.current.time < 2000;
          if (!isDuplicate) {
            lastDecodedRef.current = { value: decoded.data, time: now };
            handleDecodedPayload(decoded.data, 'camera');
            return;
          }
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrameLoop);
  }, [handleDecodedPayload]);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setCameraError(null);
      setScanError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera access is not available in this browser. Use Upload Image or Manual Scan.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: requestedFacing } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);
        rafRef.current = requestAnimationFrame(scanFrameLoop);
      } catch (err) {
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access or switch to Upload Image / Manual Scan.'
            : 'Could not start camera. Make sure no other app is using it, or upload a QR photo instead.';
        setCameraError(message);
        setCameraActive(false);
      }
    },
    [facingMode, scanFrameLoop, stopCamera]
  );

  // Stop camera cleanly when leaving camera mode or unmounting
  useEffect(() => {
    if (scanMode !== 'camera') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [scanMode, stopCamera]);

  async function handleImageFile(file: File | undefined) {
    if (!file) return;
    setDecodingImage(true);
    setScanError(null);
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not read the uploaded image.'));
        img.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      const canvas = document.createElement('canvas');
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas image decoder is unavailable.');

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });

      if (!code?.data) {
        setScanError('No QR code detected in that image. Try a clearer, well-lit image.');
        return;
      }

      handleDecodedPayload(code.data, 'upload');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to decode QR image.');
    } finally {
      setDecodingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedPayload(manualInput, 'manual');
    setManualInput('');
  }

  async function handleSendAlert(loan: Loan) {
    setBusyId(loan.id);
    try {
      await sendLibrarianReminder(loan);
      onNotify(`Reminder alert sent to ${loan.studentName}.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSimulateOverdue(loan: Loan) {
    setBusyId(loan.id);
    try {
      await simulateOverdueDays(loan.id, 3);
      onNotify(`Adjusted "${loan.bookTitle}" due date to 3 days overdue for testing.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSettleFine(loan: Loan) {
    setBusyId(loan.id);
    try {
      await markLoanFinePaid(loan.id);
      onNotify(`Marked ${formatCurrency(loan.fineAmount)} fine settled for ${loan.studentName}.`);
    } finally {
      setBusyId(null);
    }
  }

  const selectedBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) || null,
    [books, selectedBookId]
  );

  const bookLoans = useMemo(() => {
    if (!selectedBook) return [];
    return allLoans.filter((l) => l.bookId === selectedBook.id);
  }, [allLoans, selectedBook]);

  const activeBookLoans = useMemo(
    () => bookLoans.filter((l) => l.status === 'issued'),
    [bookLoans]
  );
  const returnedBookLoans = useMemo(
    () => bookLoans.filter((l) => l.status === 'returned').slice(0, 6),
    [bookLoans]
  );

  const availPct =
    selectedBook && selectedBook.totalCopies > 0
      ? Math.round((selectedBook.availableCopies / selectedBook.totalCopies) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: Multi-Mode QR Scanner Panel */}
      <div className="lg:col-span-5 liquid-glass rounded-2xl p-5 space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-stone-900 dark:text-white flex items-center gap-2">
            <ScanLine className="w-5 h-5 text-indigo-600 dark:text-sky-400" />
            <span>Scan Book QR Code</span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-slate-300 mt-1">
            Use a camera, upload a QR label photo, or enter a code with a USB scanner to look up any volume.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="liquid-track grid grid-cols-3 gap-1 p-1 rounded-xl">
          {(
            [
              { id: 'camera', label: 'Camera', icon: Camera },
              { id: 'upload', label: 'Upload', icon: Upload },
              { id: 'manual', label: 'Manual / USB', icon: Keyboard },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setScanMode(id);
                setScanError(null);
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-all ${
                scanMode === id
                  ? 'liquid-option liquid-option-active'
                  : 'text-stone-700 dark:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Camera Scanner Viewport */}
        {scanMode === 'camera' && (
          <div className="space-y-3">
            <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-700/70 flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {cameraActive ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative w-52 h-52 rounded-2xl border-2 border-sky-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] overflow-hidden">
                    <div className="animate-qr-beam absolute left-1 right-1 top-1 h-0.5 bg-gradient-to-r from-transparent via-sky-300 to-transparent shadow-[0_0_12px_rgba(56,189,248,0.9)]" />
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-300">
                  <Camera className="w-10 h-10 text-sky-400/80 mb-3" />
                  <p className="text-sm font-medium text-white">Camera ready for QR scanning</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    Start the camera and hold any Folio book QR label inside the frame.
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={() => startCamera(facingMode)}
                  className="liquid-cta flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Start Camera Scanner</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="liquid-option flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Stop Camera</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  if (cameraActive) {
                    startCamera(next);
                  }
                }}
                title="Switch front / rear camera"
                className="liquid-option inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
            </div>
          </div>
        )}

        {/* Upload QR Image Mode */}
        {scanMode === 'upload' && (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImageFile(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={decodingImage}
              className="w-full rounded-2xl border-2 border-dashed border-indigo-300 dark:border-sky-700/70 bg-white/55 dark:bg-slate-900/40 hover:bg-white/80 dark:hover:bg-slate-800/50 transition-colors p-8 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
            >
              <Upload className="w-8 h-8 text-indigo-600 dark:text-sky-400" />
              <span className="text-sm font-semibold text-stone-900 dark:text-white">
                {decodingImage ? 'Decoding QR code…' : 'Choose QR label image'}
              </span>
              <span className="text-xs text-stone-600 dark:text-slate-300 max-w-xs">
                Supports PNG or JPG screenshots and photos of any Folio book QR code.
              </span>
            </button>
          </div>
        )}

        {/* Manual / USB Scanner Mode */}
        {scanMode === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="manual-qr-input"
                className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5"
              >
                Scan with handheld USB scanner or paste code
              </label>
              <input
                id="manual-qr-input"
                type="text"
                autoFocus
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="FOLIO-BOOK:... , FL-XXXX-XXXX, or ISBN"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl bg-white/85 dark:bg-[#0D1117]/80 border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <button
              type="submit"
              className="liquid-cta w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              <span>Identify Book</span>
            </button>
          </form>
        )}

        {/* Scan Error Feedback */}
        {scanError && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/35 p-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{scanError}</span>
          </div>
        )}

        {/* Quick Select / Test Scan */}
        {books.length > 0 && (
          <div className="pt-3 border-t border-stone-200/70 dark:border-slate-700/60 space-y-2">
            <p className="text-xs font-medium text-stone-600 dark:text-slate-300">
              Quick lookup from catalog
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
              {books.slice(0, 8).map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => recordBookSelection(book, 'quick', getBookQrPayload(book))}
                  className={`liquid-option px-2.5 py-1 text-[11px] font-medium rounded-lg max-w-[180px] truncate cursor-pointer ${
                    selectedBookId === book.id ? 'liquid-option-active' : ''
                  }`}
                  title={book.title}
                >
                  {book.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent Scans */}
        {scanHistory.length > 0 && (
          <div className="pt-3 border-t border-stone-200/70 dark:border-slate-700/60 space-y-2">
            <p className="text-xs font-medium text-stone-600 dark:text-slate-300">
              Recent scans this session
            </p>
            <div className="space-y-1.5">
              {scanHistory.slice(0, 4).map((entry) => {
                const match = books.find((b) => b.id === entry.bookId);
                if (!match) return null;
                return (
                  <button
                    key={entry.bookId}
                    type="button"
                    onClick={() => setSelectedBookId(match.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      selectedBookId === match.id
                        ? 'bg-indigo-50 dark:bg-sky-950/50 border border-indigo-200 dark:border-sky-800/70'
                        : 'hover:bg-white/60 dark:hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <span className="truncate font-medium text-stone-900 dark:text-stone-100">
                      {match.title}
                    </span>
                    <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400 shrink-0">
                      {match.availableCopies}/{match.totalCopies}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: Identified Book & Issue Status Manager */}
      <div className="lg:col-span-7 space-y-5">
        {!selectedBook ? (
          <div className="liquid-glass rounded-2xl p-10 text-center flex flex-col items-center justify-center min-h-[380px]">
            <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 dark:bg-sky-400/10 border border-indigo-200/70 dark:border-sky-800/60 flex items-center justify-center mb-4">
              <QrCode className="w-8 h-8 text-indigo-600 dark:text-sky-400" />
            </div>
            <h3 className="font-display text-2xl font-semibold text-stone-900 dark:text-white">
              Ready to identify a book
            </h3>
            <p className="text-sm text-stone-600 dark:text-slate-300 mt-2 max-w-md leading-relaxed">
              Scan any volume’s unique QR code to view live shelf availability, see who currently holds a copy, send reminders, or process instant issues and returns.
            </p>
          </div>
        ) : (
          <div className="space-y-5 animate-folio-in">
            {/* Book Summary + Live QR Card */}
            <div className="liquid-glass rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row gap-5">
                <div className="w-24 h-32 rounded-xl overflow-hidden border border-white/75 dark:border-slate-700 shrink-0 shadow-sm">
                  <BookCoverVisual
                    title={selectedBook.title}
                    author={selectedBook.author}
                    category={selectedBook.category}
                    coverUrl={selectedBook.coverUrl}
                    coverTone={selectedBook.coverTone}
                    className="w-full h-full"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-sky-300">
                    {selectedBook.category} · {getBookQrShortCode(selectedBook)}
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-stone-900 dark:text-white leading-snug">
                    {selectedBook.title}
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-slate-300">
                    By {selectedBook.author}
                  </p>
                  <p className="font-mono text-xs text-stone-500 dark:text-slate-400">
                    Shelf {selectedBook.shelfLocation} · ISBN {selectedBook.isbn}
                  </p>
                  {lastRawCode && (
                    <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
                      Matched code: {lastRawCode}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenQrModal(selectedBook)}
                  title="Open full QR code to copy or download"
                  className="self-start shrink-0 cursor-pointer transition-transform hover:scale-105"
                >
                  <BookQrCodeGraphic book={selectedBook} size={110} className="w-24 h-24 p-1.5" />
                </button>
              </div>

              {/* Availability Status Bar */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span
                    className={`font-semibold ${
                      selectedBook.availableCopies === 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : selectedBook.availableCopies <= 1
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {selectedBook.availableCopies === 0
                      ? 'All Copies Checked Out'
                      : selectedBook.availableCopies <= 1
                      ? 'Low Shelf Stock'
                      : 'Available on Shelf'}
                  </span>
                  <span className="font-mono text-stone-700 dark:text-slate-300">
                    {selectedBook.availableCopies} available · {activeBookLoans.length} issued · {selectedBook.totalCopies} total
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-stone-200/80 dark:bg-slate-800/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      selectedBook.availableCopies === 0
                        ? 'bg-rose-500'
                        : selectedBook.availableCopies <= 1
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    }`}
                    style={{ width: `${availPct}%` }}
                  />
                </div>
              </div>

              {/* Primary Librarian Quick Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-stone-200/70 dark:border-slate-700/60">
                <button
                  type="button"
                  disabled={selectedBook.availableCopies <= 0}
                  onClick={() => onIssueBook(selectedBook)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap ${
                    selectedBook.availableCopies <= 0
                      ? 'bg-stone-200 dark:bg-slate-800 text-stone-500 cursor-not-allowed'
                      : 'liquid-cta cursor-pointer'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{selectedBook.availableCopies <= 0 ? 'No Copies Left' : 'Issue Copy'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEditBook(selectedBook)}
                  className="liquid-option inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Stock</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenQrModal(selectedBook)}
                  className="liquid-option inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Full QR</span>
                </button>

                <button
                  type="button"
                  onClick={() => onPrintLabel(selectedBook)}
                  className="liquid-option inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Label</span>
                </button>
              </div>
            </div>

            {/* Active Loans for Scanned Book */}
            <div className="liquid-glass rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3">
                <h4 className="font-display text-lg font-semibold text-stone-900 dark:text-white">
                  Active Issue Status ({activeBookLoans.length})
                </h4>
                <span className="font-mono text-xs text-stone-500 dark:text-slate-400">
                  Live circulation
                </span>
              </div>

              {activeBookLoans.length === 0 ? (
                <div className="p-6 text-center text-sm text-stone-600 dark:text-slate-300">
                  No copies of this book are currently checked out. All {selectedBook.availableCopies} copies are on shelf.
                </div>
              ) : (
                <div className="divide-y divide-stone-200/70 dark:divide-slate-700/60">
                  {activeBookLoans.map((loan) => {
                    const state = computeLoanState(loan);
                    return (
                      <div
                        key={loan.id}
                        className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-stone-900 dark:text-white">
                            {loan.studentName}
                          </p>
                          <p className="font-mono text-xs text-stone-500 dark:text-slate-400">
                            {loan.enrollmentNo} · {loan.mobileNo} · Card {loan.cardNumber}
                          </p>
                          <p className="text-xs flex flex-wrap items-center gap-2 pt-0.5">
                            <span className="font-mono text-stone-600 dark:text-slate-300">
                              Due {formatShortDate(toMillis(loan.dueAt))}
                            </span>
                            <span aria-hidden="true" className="text-stone-400">·</span>
                            <span
                              className={`font-semibold ${
                                state.tone === 'overdue'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : state.tone === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-indigo-600 dark:text-sky-300'
                              }`}
                            >
                              {state.label}
                            </span>
                            {state.accruedFine > 0 && (
                              <>
                                <span aria-hidden="true" className="text-stone-400">·</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold">
                                  Fine {formatCurrency(state.accruedFine)}
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === loan.id}
                            onClick={() => onReturnLoan(loan)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Return</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === loan.id}
                            onClick={() => handleSendAlert(loan)}
                            className="liquid-option inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            <span>Alert</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === loan.id}
                            onClick={() => handleSimulateOverdue(loan)}
                            title="Shift due date 3 days overdue to test fine calculation"
                            className="liquid-option inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>+3d</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Return History for Scanned Book */}
            {returnedBookLoans.length > 0 && (
              <div className="liquid-glass rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200/70 dark:border-slate-700/60">
                  <h4 className="font-display text-base font-semibold text-stone-900 dark:text-white">
                    Recent Returns ({returnedBookLoans.length})
                  </h4>
                </div>
                <div className="divide-y divide-stone-200/70 dark:divide-slate-700/60">
                  {returnedBookLoans.map((loan) => (
                    <div
                      key={loan.id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-stone-900 dark:text-stone-100">
                          {loan.studentName}{' '}
                          <span className="font-mono text-stone-500 dark:text-slate-400">
                            · {loan.enrollmentNo}
                          </span>
                        </p>
                        <p className="font-mono text-stone-500 dark:text-slate-400 mt-0.5">
                          Returned {loan.returnedAt ? formatShortDate(toMillis(loan.returnedAt)) : '—'} · Fine {formatCurrency(loan.fineAmount)}{' '}
                          {loan.fineAmount > 0 && (loan.finePaid ? '(Paid)' : '(Unpaid)')}
                        </p>
                      </div>
                      {loan.fineAmount > 0 && !loan.finePaid && (
                        <button
                          type="button"
                          disabled={busyId === loan.id}
                          onClick={() => handleSettleFine(loan)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark Fine Paid</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
