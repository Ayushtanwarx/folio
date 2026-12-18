import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  RotateCcw,
  BookOpen,
  CreditCard,
  LogOut,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  computeLoanState,
  countMonthlyIssues,
  formatCurrency,
  formatShortDate,
  getCurrentMonthLabel,
  toMillis,
} from '../lib/libraryUtils';
import { MONTHLY_ISSUE_LIMIT, type Book, type Loan, type StudentCard } from '../types/library';

interface ProfileHistoryModalProps {
  isOpen: boolean;
  user: User | null;
  studentCard: StudentCard | null;
  loans: Loan[];
  books: Book[];
  onClose: () => void;
  onEditCard: () => void;
  onReturnLoan: (loan: Loan) => void;
  onIssueBookAgain: (book: Book) => void;
  onPayFine: (loanId: string) => void;
  onSignOut: () => Promise<void>;
}

export function ProfileHistoryModal({
  isOpen,
  user,
  studentCard,
  loans,
  books,
  onClose,
  onEditCard,
  onReturnLoan,
  onIssueBookAgain,
  onPayFine,
  onSignOut,
}: ProfileHistoryModalProps) {
  const [filter, setFilter] = useState<'all' | 'issued' | 'returned'>('all');
  const [search, setSearch] = useState('');

  const monthlyCount = useMemo(
    () => countMonthlyIssues(loans, studentCard),
    [loans, studentCard]
  );
  const remainingQuota = Math.max(0, MONTHLY_ISSUE_LIMIT - monthlyCount);
  const quotaPct = Math.min(100, Math.round((monthlyCount / MONTHLY_ISSUE_LIMIT) * 100));

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((loan) => {
      if (filter === 'issued' && loan.status !== 'issued') return false;
      if (filter === 'returned' && loan.status !== 'returned') return false;
      if (!q) return true;
      return (
        loan.bookTitle.toLowerCase().includes(q) ||
        loan.bookAuthor.toLowerCase().includes(q) ||
        loan.bookShelf.toLowerCase().includes(q)
      );
    });
  }, [loans, filter, search]);

  if (!isOpen || !user) return null;

  const displayName = studentCard?.studentName || user.displayName || 'University Student';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-drawer-title"
      onClick={onClose}
    >
      <div
        className="animate-folio-in w-full max-w-lg h-full bg-white dark:bg-[#161B22] border-l border-stone-200 dark:border-slate-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Profile Header */}
        <div className="px-6 py-5 border-b border-stone-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-stone-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-indigo-600 text-white font-semibold text-base flex items-center justify-center shrink-0">
                {initials || 'U'}
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="profile-drawer-title"
                className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100 truncate"
              >
                {displayName}
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
              {studentCard && (
                <p className="font-mono text-xs text-stone-600 dark:text-slate-300 mt-0.5 truncate">
                  {studentCard.enrollmentNo} · {studentCard.mobileNo}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile panel"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Monthly 10-Book Issuing Limit Card */}
          <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0D1117] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-stone-500 dark:text-slate-400">
                  Monthly Issuing Limit · {getCurrentMonthLabel()}
                </p>
                <p className="font-mono text-lg font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                  {monthlyCount} / {MONTHLY_ISSUE_LIMIT} books issued
                </p>
              </div>
              <span
                className={`text-xs font-semibold ${
                  remainingQuota === 0
                    ? 'text-red-600 dark:text-red-400'
                    : remainingQuota <= 2
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {remainingQuota === 0 ? 'Limit Reached' : `${remainingQuota} left`}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-stone-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  remainingQuota === 0
                    ? 'bg-red-500'
                    : remainingQuota <= 2
                    ? 'bg-amber-500'
                    : 'bg-indigo-600'
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>

            <p className="text-xs text-stone-500 dark:text-slate-400">
              Students may issue up to {MONTHLY_ISSUE_LIMIT} books per calendar month. Returning a book restores shelf availability immediately.
            </p>
          </section>

          {/* Quick Card Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditCard();
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-800 dark:text-stone-100 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              {studentCard ? 'Update Card Details' : 'Register Borrowing Card'}
            </button>

            <button
              type="button"
              onClick={async () => {
                onClose();
                await onSignOut();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          {/* Previously Issued Books History */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                Issued Book History ({loans.length})
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search issued history..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#0D1117] rounded-lg">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'issued', label: 'Active' },
                    { id: 'returned', label: 'Returned' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      filter === item.id
                        ? 'bg-white dark:bg-[#161B22] text-stone-900 dark:text-white shadow-sm'
                        : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLoans.length === 0 ? (
              <div className="rounded-xl border border-stone-200 dark:border-slate-800 p-6 text-center text-xs text-stone-500 dark:text-slate-400">
                {loans.length === 0
                  ? 'You have not issued any books yet. Pick a book from the catalog to start borrowing.'
                  : 'No issued books match your search.'}
              </div>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-slate-800 border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {filteredLoans.map((loan) => {
                  const state = computeLoanState(loan);
                  const catalogBook = books.find((b) => b.id === loan.bookId);
                  const canReissue =
                    loan.status === 'returned' &&
                    catalogBook &&
                    catalogBook.availableCopies > 0 &&
                    remainingQuota > 0;

                  return (
                    <div key={loan.id} className="p-4 space-y-2.5 bg-white dark:bg-[#161B22]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-stone-900 dark:text-stone-100 leading-snug">
                            {loan.bookTitle}
                          </p>
                          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                            {loan.bookAuthor} · {loan.bookShelf}
                          </p>
                        </div>

                        <span
                          className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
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
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-slate-400 font-mono">
                        <span>Issued: {formatShortDate(toMillis(loan.issuedAt))}</span>
                        {loan.status === 'returned' && loan.returnedAt ? (
                          <span>Returned: {formatShortDate(toMillis(loan.returnedAt))}</span>
                        ) : (
                          <span>Due: {formatShortDate(toMillis(loan.dueAt))}</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {loan.status === 'issued' ? (
                          <>
                            <span className="text-xs text-stone-600 dark:text-slate-300">
                              {state.accruedFine > 0 ? (
                                <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Fine: {formatCurrency(state.accruedFine)}
                                </span>
                              ) : (
                                'No fine accrued'
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onReturnLoan(loan);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-900 dark:bg-white text-white dark:text-slate-900 hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Return Book
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-xs text-stone-500 dark:text-slate-400 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              {loan.fineAmount > 0
                                ? loan.finePaid
                                  ? `Fine paid (${formatCurrency(loan.fineAmount)})`
                                  : `Fine unpaid (${formatCurrency(loan.fineAmount)})`
                                : 'Returned on time'}
                            </span>

                            <div className="flex items-center gap-2">
                              {loan.fineAmount > 0 && !loan.finePaid && (
                                <button
                                  type="button"
                                  onClick={() => onPayFine(loan.id)}
                                  className="px-3 py-1 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
                                >
                                  Pay Fine
                                </button>
                              )}
                              {canReissue && catalogBook && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onIssueBookAgain(catalogBook);
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <BookOpen className="w-3 h-3" />
                                  Issue Again
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
