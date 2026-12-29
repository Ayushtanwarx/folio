import React, { useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  BellRing,
  RotateCcw,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Database,
  QrCode,
  ScanLine,
  Printer,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { STARTER_BOOKS } from '../data/starterCatalog';
import {
  addLibrarianAccount,
  deleteBookFromInventory,
  markLoanFinePaid,
  removeLibrarianAccount,
  seedStarterCatalog,
  sendLibrarianReminder,
  simulateOverdueDays,
} from '../lib/libraryService';
import { computeLoanState, formatCurrency, formatShortDate, toMillis } from '../lib/libraryUtils';
import { getBookQrShortCode } from '../lib/qrUtils';
import type { Book, LibrarianRecord, Loan } from '../types/library';
import { BookFormModal } from './BookFormModal';
import { LibrarianQrScanner } from './LibrarianQrScanner';

interface LibrarianDashboardProps {
  user: User | null;
  isLibrarian: boolean;
  books: Book[];
  allLoans: Loan[];
  librarians: LibrarianRecord[];
  scannerInitialBookId?: string | null;
  onClearScannerInitialBook?: () => void;
  onSignIn: () => Promise<void>;
  onReturnLoan: (loan: Loan) => void;
  onIssueBook: (book: Book) => void;
  onOpenQrModal: (book: Book) => void;
  onOpenLabelSheet: (bookIds?: string[]) => void;
  onNotify: (msg: string) => void;
}

type DeskTab = 'inventory' | 'scanner' | 'circulation' | 'staff';

export function LibrarianDashboard({
  user,
  isLibrarian,
  books,
  allLoans,
  librarians,
  scannerInitialBookId,
  onClearScannerInitialBook,
  onSignIn,
  onReturnLoan,
  onIssueBook,
  onOpenQrModal,
  onOpenLabelSheet,
  onNotify,
}: LibrarianDashboardProps) {
  const [tab, setTab] = useState<DeskTab>('inventory');
  const [search, setSearch] = useState('');
  const [loanFilter, setLoanFilter] = useState<'all' | 'issued' | 'overdue' | 'fines'>('all');
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Staff addition state
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');

  React.useEffect(() => {
    if (scannerInitialBookId) {
      setTab('scanner');
    }
  }, [scannerInitialBookId]);

  if (!user) {
    return (
      <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-xl mx-auto">
        <ShieldCheck className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
        <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100 mb-2">
          Librarian Inventory & Circulation Desk
        </h2>
        <p className="text-sm text-stone-600 dark:text-slate-300 mb-6">
          Sign in with an authorized librarian account to manage books, monitor active loans, settle fines, and send reminder alerts.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  if (!isLibrarian) {
    return (
      <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-xl mx-auto">
        <ShieldCheck className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto mb-3" />
        <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100 mb-2">
          Librarian Authorization Required
        </h2>
        <p className="text-sm text-stone-600 dark:text-slate-300 mb-4 leading-relaxed">
          Your account ({user.email}) is currently registered with student borrowing privileges. Ask an existing librarian to add your User ID below to grant inventory access.
        </p>
        <div className="inline-block px-4 py-2 rounded-lg bg-stone-100 dark:bg-[#0D1117] border border-stone-200 dark:border-slate-800 font-mono text-xs text-stone-700 dark:text-slate-300">
          User ID: {user.uid}
        </div>
      </div>
    );
  }

  const totalCopies = books.reduce((sum, b) => sum + b.totalCopies, 0);
  const availableCopies = books.reduce((sum, b) => sum + b.availableCopies, 0);
  const issuedLoans = allLoans.filter((l) => l.status === 'issued');
  const overdueLoans = issuedLoans.filter((l) => computeLoanState(l).isOverdue);
  const unpaidFineTotal = allLoans.reduce((sum, l) => {
    if (l.status === 'issued') return sum + computeLoanState(l).accruedFine;
    if (!l.finePaid) return sum + l.fineAmount;
    return sum;
  }, 0);

  const filteredBooks = books.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.isbn.toLowerCase().includes(q) ||
      b.shelfLocation.toLowerCase().includes(q)
    );
  });

  const filteredLoans = allLoans.filter((l) => {
    const state = computeLoanState(l);
    if (loanFilter === 'issued' && l.status !== 'issued') return false;
    if (loanFilter === 'overdue' && !(l.status === 'issued' && state.isOverdue)) return false;
    if (
      loanFilter === 'fines' &&
      !((l.status === 'issued' && state.accruedFine > 0) || (l.fineAmount > 0 && !l.finePaid))
    ) {
      return false;
    }

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.bookTitle.toLowerCase().includes(q) ||
      l.studentName.toLowerCase().includes(q) ||
      l.enrollmentNo.toLowerCase().includes(q) ||
      l.mobileNo.toLowerCase().includes(q)
    );
  });

  const missingStarterCount = STARTER_BOOKS.filter(
    (s) => !books.some((b) => b.id === s.id)
  ).length;

  async function handleSeedCatalog() {
    setSeeding(true);
    try {
      const added = await seedStarterCatalog(books.map((b) => b.id));
      onNotify(
        added > 0
          ? `Added ${added} curated university volumes to the catalog.`
          : 'All starter catalog books are already loaded.'
      );
    } finally {
      setSeeding(false);
    }
  }

  async function handleDeleteBook(book: Book) {
    setBusyId(book.id);
    try {
      await deleteBookFromInventory(book.id);
      onNotify(`Removed "${book.title}" from catalog.`);
    } finally {
      setBusyId(null);
    }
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

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!staffUid.trim() || !staffEmail.trim() || !staffName.trim()) return;
    await addLibrarianAccount({
      userId: staffUid,
      email: staffEmail,
      name: staffName,
    });
    setStaffUid('');
    setStaffEmail('');
    setStaffName('');
    onNotify('Librarian access granted.');
  }

  return (
    <div className="space-y-8 animate-folio-in">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
            Librarian Desk
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-300 mt-1">
            Manage real-time book inventory, process returns, collect fines, and dispatch reminder alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {books.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setTab('scanner')}
                className="liquid-option inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ScanLine className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                <span>Scan QR</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLabelSheet()}
                className="liquid-option inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                <span>QR Labels</span>
              </button>
            </>
          )}
          {missingStarterCount > 0 && (
            <button
              type="button"
              onClick={handleSeedCatalog}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {seeding
                ? 'Adding Books...'
                : books.length === 0
                ? `Load Catalog (${missingStarterCount} Books)`
                : `Add ${missingStarterCount} More Books`}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingBook(null);
              setBookModalOpen(true);
            }}
            className="liquid-cta inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Book
          </button>
        </div>
      </div>

      {/* 5-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: 'Catalog Titles', value: books.length.toString(), tone: 'text-stone-900 dark:text-stone-100' },
          {
            label: 'Available / Total',
            value: `${availableCopies} / ${totalCopies}`,
            tone: 'text-stone-900 dark:text-stone-100',
          },
          { label: 'Currently Issued', value: issuedLoans.length.toString(), tone: 'text-indigo-600 dark:text-indigo-400' },
          {
            label: 'Overdue Volumes',
            value: overdueLoans.length.toString(),
            tone: overdueLoans.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400',
          },
          {
            label: 'Pending Fines',
            value: formatCurrency(unpaidFineTotal),
            tone: unpaidFineTotal > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-stone-900 dark:text-stone-100',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="liquid-glass rounded-2xl p-4"
          >
            <p className="text-xs text-stone-600 dark:text-slate-300">{stat.label}</p>
            <p className={`font-mono text-2xl font-semibold mt-1 ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Toolbar: Liquid Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="liquid-track flex items-center gap-1 p-1 rounded-2xl overflow-x-auto">
          {(
            [
              { id: 'inventory', label: `Inventory (${books.length})` },
              { id: 'scanner', label: 'QR Scanner' },
              { id: 'circulation', label: `Loans & Fines (${allLoans.length})` },
              { id: 'staff', label: 'Staff Access' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'liquid-option liquid-option-active'
                  : 'text-stone-700 dark:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'staff' && tab !== 'scanner' && (
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'inventory'
                  ? 'Filter title, author, ISBN, shelf...'
                  : 'Filter student, enrollment no., book...'
              }
              className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Tab 1: Inventory Table */}
      {tab === 'inventory' && (
        <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {filteredBooks.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-stone-600 dark:text-slate-300 mb-4">
                {books.length === 0
                  ? 'No volumes in the catalog yet. Add a volume or load the 8 starter university books.'
                  : 'No volumes match your search filter.'}
              </p>
              {books.length === 0 && (
                <button
                  type="button"
                  onClick={handleSeedCatalog}
                  disabled={seeding}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                >
                  {seeding ? 'Loading...' : `Load Catalog (${missingStarterCount} Books)`}
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-slate-800 text-xs text-stone-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-medium">Title & Author</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Shelf</th>
                    <th className="py-3 px-4 font-medium">QR Code / ISBN</th>
                    <th className="py-3 px-4 font-medium text-right">Available</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-slate-800 text-sm">
                  {filteredBooks.map((book) => (
                    <tr
                      key={book.id}
                      className="hover:bg-stone-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-stone-900 dark:text-stone-100">
                          {book.title}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-slate-400">{book.author}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-600 dark:text-slate-300 whitespace-nowrap">
                        {book.category}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-stone-600 dark:text-slate-300 whitespace-nowrap">
                        {book.shelfLocation}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-stone-600 dark:text-slate-300 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenQrModal(book)}
                          className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-sky-300 hover:underline cursor-pointer"
                          title="View & download book QR code"
                        >
                          <QrCode className="w-3.5 h-3.5 shrink-0" />
                          <span>{getBookQrShortCode(book)}</span>
                        </button>
                        <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
                          {book.isbn}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-right whitespace-nowrap">
                        <span
                          className={
                            book.availableCopies === 0
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : book.availableCopies <= 1
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          }
                        >
                          {book.availableCopies}
                        </span>
                        <span className="text-stone-400 dark:text-slate-500">
                          {' '}
                          / {book.totalCopies}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenQrModal(book)}
                            aria-label={`View QR code for ${book.title}`}
                            title="View QR Code"
                            className="p-2 rounded-lg text-stone-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-sky-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBook(book);
                              setBookModalOpen(true);
                            }}
                            aria-label={`Edit ${book.title}`}
                            className="p-2 rounded-lg text-stone-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === book.id}
                            onClick={() => handleDeleteBook(book)}
                            aria-label={`Delete ${book.title}`}
                            className="p-2 rounded-lg text-stone-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: QR Code Scanner & Status Manager */}
      {tab === 'scanner' && (
        <LibrarianQrScanner
          books={books}
          allLoans={allLoans}
          initialBookId={scannerInitialBookId}
          onClearInitialBook={onClearScannerInitialBook}
          onReturnLoan={onReturnLoan}
          onIssueBook={onIssueBook}
          onEditBook={(book) => {
            setEditingBook(book);
            setBookModalOpen(true);
          }}
          onOpenQrModal={onOpenQrModal}
          onPrintLabel={(book) => onOpenLabelSheet([book.id])}
          onNotify={onNotify}
        />
      )}

      {/* Tab 2: Circulation, Fines & Reminders */}
      {tab === 'circulation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All Records' },
                { id: 'issued', label: 'Active Loans' },
                { id: 'overdue', label: 'Overdue Only' },
                { id: 'fines', label: 'Unpaid Fines' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLoanFilter(f.id)}
                className={`liquid-option px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                  loanFilter === f.id ? 'liquid-option-active' : ''
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredLoans.length === 0 ? (
              <div className="p-10 text-center text-sm text-stone-600 dark:text-slate-300">
                No circulation records match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-slate-800 text-xs text-stone-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-medium">Student & Contact</th>
                      <th className="py-3 px-4 font-medium">Book Volume</th>
                      <th className="py-3 px-4 font-medium">Due / Returned</th>
                      <th className="py-3 px-4 font-medium">Status & Fine</th>
                      <th className="py-3 px-4 font-medium text-right">Librarian Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-slate-800 text-sm">
                    {filteredLoans.map((loan) => {
                      const state = computeLoanState(loan);
                      const fineValue =
                        loan.status === 'issued' ? state.accruedFine : loan.fineAmount;

                      return (
                        <tr
                          key={loan.id}
                          className="hover:bg-stone-50/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <p className="font-medium text-stone-900 dark:text-stone-100">
                              {loan.studentName}
                            </p>
                            <p className="font-mono text-xs text-stone-500 dark:text-slate-400">
                              {loan.enrollmentNo} · {loan.mobileNo}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-stone-900 dark:text-stone-100">
                              {loan.bookTitle}
                            </p>
                            <p className="text-xs text-stone-500 dark:text-slate-400">
                              {loan.bookShelf} · Card {loan.cardNumber}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-stone-600 dark:text-slate-300 whitespace-nowrap">
                            <div>Due: {formatShortDate(toMillis(loan.dueAt))}</div>
                            {loan.returnedAt && (
                              <div className="text-stone-400">
                                Ret: {formatShortDate(toMillis(loan.returnedAt))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <p
                              className={`text-xs font-semibold ${
                                state.tone === 'overdue'
                                  ? 'text-red-600 dark:text-red-400'
                                  : state.tone === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : state.tone === 'returned'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-indigo-600 dark:text-indigo-400'
                              }`}
                            >
                              {state.label}
                            </p>
                            <p className="font-mono text-xs text-stone-600 dark:text-slate-300 mt-0.5">
                              Fine: {formatCurrency(fineValue)}{' '}
                              {fineValue > 0 &&
                                (loan.finePaid ? '(Settled)' : '(Unpaid)')}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {loan.status === 'issued' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === loan.id}
                                    onClick={() => onReturnLoan(loan)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Return
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === loan.id}
                                    onClick={() => handleSendAlert(loan)}
                                    title="Send reminder alert to student"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  >
                                    <BellRing className="w-3.5 h-3.5" />
                                    Alert
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === loan.id}
                                    onClick={() => handleSimulateOverdue(loan)}
                                    title="Shift due date 3 days into the past to test overdue alert and late fine"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    +3d Overdue
                                  </button>
                                </>
                              )}
                              {loan.status === 'returned' &&
                                loan.fineAmount > 0 &&
                                !loan.finePaid && (
                                  <button
                                    type="button"
                                    disabled={busyId === loan.id}
                                    onClick={() => handleSettleFine(loan)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Mark Fine Paid
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Staff Access */}
      {tab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mb-1">
              Authorized Librarians
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400 mb-4">
              Your User ID: <span className="font-mono">{user.uid}</span>
            </p>
            {librarians.length === 0 ? (
              <p className="text-sm text-stone-600 dark:text-slate-300">
                Primary administrator ({user.email}) is active. Add additional librarian UIDs using the form.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-slate-800">
                {librarians.map((lib) => (
                  <div
                    key={lib.userId}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                        {lib.name}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-slate-400 font-mono">
                        {lib.email} · {lib.userId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLibrarianAccount(lib.userId)}
                      className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddStaff}
            className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Add Librarian Account
            </h2>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1">
                Librarian Firebase UID
              </label>
              <input
                type="text"
                required
                value={staffUid}
                onChange={(e) => setStaffUid(e.target.value)}
                placeholder="Firebase Auth UID"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1">
                Staff Name
              </label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="e.g. Dr. Kavita Rao"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1">
                Staff Email
              </label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="librarian@university.edu"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              Grant Librarian Access
            </button>
          </form>
        </div>
      )}

      <BookFormModal
        isOpen={bookModalOpen}
        editingBook={editingBook}
        onClose={() => setBookModalOpen(false)}
        onSaved={(bookTitle) => onNotify(`Saved "${bookTitle}" in catalog.`)}
      />
    </div>
  );
}
