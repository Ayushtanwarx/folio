import React from 'react';
import { CreditCard, RotateCcw, CheckCircle2, AlertTriangle, BookOpen } from 'lucide-react';
import type { User } from 'firebase/auth';
import { DigitalCard } from './DigitalCard';
import { computeLoanState, formatCurrency, formatShortDate, toMillis } from '../lib/libraryUtils';
import type { Loan, StudentCard } from '../types/library';

interface BorrowingCardViewProps {
  user: User | null;
  studentCard: StudentCard | null;
  loans: Loan[];
  monthlyIssuedCount: number;
  onSignIn: () => Promise<void>;
  onEditCard: () => void;
  onReturnLoan: (loan: Loan) => void;
  onPayFine: (loanId: string) => void;
  onBrowseCatalog: () => void;
}

export function BorrowingCardView({
  user,
  studentCard,
  loans,
  monthlyIssuedCount,
  onSignIn,
  onEditCard,
  onReturnLoan,
  onPayFine,
  onBrowseCatalog,
}: BorrowingCardViewProps) {
  if (!user) {
    return (
      <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-xl mx-auto">
        <CreditCard className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
        <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100 mb-2">
          Your Digital Borrowing Card
        </h2>
        <p className="text-sm text-stone-600 dark:text-slate-300 mb-6">
          Sign in with your university Google account to access your Digital Borrowing Card, active loans, return controls, and fine balance.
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

  const activeLoans = loans.filter((l) => l.status === 'issued');
  const returnedLoans = loans.filter((l) => l.status === 'returned');
  const overdueCount = activeLoans.filter((l) => computeLoanState(l).isOverdue).length;
  const totalUnpaidFine = loans.reduce((sum, l) => {
    if (l.status === 'issued') return sum + computeLoanState(l).accruedFine;
    if (!l.finePaid) return sum + l.fineAmount;
    return sum;
  }, 0);

  return (
    <div className="space-y-8 animate-folio-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
            Digital Borrowing Card & Loans
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-300 mt-1">
            Present your digital card at campus desks and return issued volumes in one click.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseCatalog}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="w-4 h-4" />
          Browse Catalog
        </button>
      </div>

      <DigitalCard
        card={studentCard}
        userEmail={user.email}
        activeLoanCount={activeLoans.length}
        monthlyIssuedCount={monthlyIssuedCount}
        overdueCount={overdueCount}
        totalUnpaidFine={totalUnpaidFine}
        onEditClick={onEditCard}
      />

      {/* Active Issued Books */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
          Currently Issued Books ({activeLoans.length})
        </h2>

        {activeLoans.length === 0 ? (
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-8 text-center">
            <p className="text-sm text-stone-600 dark:text-slate-300 mb-4">
              You have no books currently checked out.
            </p>
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-stone-100 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Find a Book to Issue
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeLoans.map((loan) => {
              const state = computeLoanState(loan);
              return (
                <div
                  key={loan.id}
                  className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <span className="text-stone-500 dark:text-slate-400">
                        {loan.bookShelf}
                      </span>
                      <span
                        className={`font-semibold ${
                          state.isOverdue
                            ? 'text-red-600 dark:text-red-400'
                            : state.isDueSoon
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {state.label}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                      {loan.bookTitle}
                    </h3>
                    <p className="text-sm text-stone-600 dark:text-slate-300">{loan.bookAuthor}</p>

                    <div className="mt-3 pt-3 border-t border-stone-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-stone-500 dark:text-slate-400">Issued: </span>
                        <span className="font-mono text-stone-800 dark:text-slate-200">
                          {formatShortDate(toMillis(loan.issuedAt))}
                        </span>
                      </div>
                      <div>
                        <span className="text-stone-500 dark:text-slate-400">Due: </span>
                        <span className="font-mono text-stone-800 dark:text-slate-200">
                          {formatShortDate(toMillis(loan.dueAt))}
                        </span>
                      </div>
                    </div>

                    {state.accruedFine > 0 && (
                      <div className="mt-3 flex items-center gap-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg px-3 py-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          Late fine accrued: {formatCurrency(state.accruedFine)} ($1.50/day)
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onReturnLoan(loan)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-stone-900 dark:bg-white text-white dark:text-slate-900 hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Return Book
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Returned History */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
          Borrowing History ({returnedLoans.length})
        </h2>

        {returnedLoans.length === 0 ? (
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-6 text-sm text-stone-600 dark:text-slate-300">
            Returned volumes will appear here once checked back in.
          </div>
        ) : (
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl divide-y divide-stone-200 dark:divide-slate-800">
            {returnedLoans.map((loan) => (
              <div
                key={loan.id}
                className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="font-medium text-stone-900 dark:text-stone-100">
                    {loan.bookTitle}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                    Issued {formatShortDate(toMillis(loan.issuedAt))} · Returned{' '}
                    {formatShortDate(toMillis(loan.returnedAt))}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {loan.fineAmount > 0 ? (
                    loan.finePaid ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        Fine Settled ({formatCurrency(loan.fineAmount)})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPayFine(loan.id)}
                        className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
                      >
                        Pay Late Fine ({formatCurrency(loan.fineAmount)})
                      </button>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-slate-400">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Returned on time
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
