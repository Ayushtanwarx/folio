import React from 'react';
import { Bell, AlertTriangle, Clock, Check, RotateCcw } from 'lucide-react';
import { markReminderRead } from '../lib/libraryService';
import { computeLoanState, formatCurrency, formatShortDate, toMillis } from '../lib/libraryUtils';
import type { Loan, ReminderAlert } from '../types/library';

interface AlertsPanelProps {
  isSignedIn: boolean;
  loans: Loan[];
  reminders: ReminderAlert[];
  onSignIn: () => Promise<void>;
  onReturnLoan: (loan: Loan) => void;
  onPayFine: (loanId: string) => void;
}

export function AlertsPanel({
  isSignedIn,
  loans,
  reminders,
  onSignIn,
  onReturnLoan,
  onPayFine,
}: AlertsPanelProps) {
  if (!isSignedIn) {
    return (
      <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-xl mx-auto">
        <Bell className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
        <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100 mb-2">
          Due-Date & Fine Reminder Alerts
        </h2>
        <p className="text-sm text-stone-600 dark:text-slate-300 mb-6">
          Sign in to view automatic due-soon notifications, overdue fine alerts, and messages from library staff.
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

  const activeAlerts = loans
    .filter((l) => l.status === 'issued')
    .map((loan) => ({ loan, state: computeLoanState(loan) }))
    .filter((item) => item.state.isOverdue || item.state.isDueSoon);

  const unpaidReturnedFines = loans.filter(
    (l) => l.status === 'returned' && l.fineAmount > 0 && !l.finePaid
  );

  return (
    <div className="space-y-8 animate-folio-in">
      <div>
        <h1 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Reminder Alerts & Notices
        </h1>
        <p className="text-sm text-stone-600 dark:text-slate-300 mt-1">
          Live return deadlines, overdue fine warnings, and librarian reminders.
        </p>
      </div>

      {/* Automated Due & Overdue Alerts */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
          Active Deadline & Fine Alerts ({activeAlerts.length + unpaidReturnedFines.length})
        </h2>

        {activeAlerts.length === 0 && unpaidReturnedFines.length === 0 ? (
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-6 text-sm text-stone-600 dark:text-slate-300">
            All clear — you have no upcoming deadlines within 48 hours, overdue books, or unpaid fines.
          </div>
        ) : (
          <div className="space-y-3">
            {activeAlerts.map(({ loan, state }) => (
              <div
                key={loan.id}
                className={`rounded-xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
                  state.isOverdue
                    ? 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/60'
                    : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {state.isOverdue ? (
                    <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        state.isOverdue
                          ? 'text-red-700 dark:text-red-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {state.label} · Due {formatShortDate(toMillis(loan.dueAt))}
                    </p>
                    <p className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                      {loan.bookTitle}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-slate-300 mt-0.5">
                      {state.isOverdue
                        ? `Current accrued fine: ${formatCurrency(state.accruedFine)} ($1.50/day). Return promptly to stop additional charges.`
                        : `Return to ${loan.bookShelf} before ${formatShortDate(toMillis(loan.dueAt))} to avoid late fees.`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onReturnLoan(loan)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-stone-900 dark:bg-white text-white dark:text-slate-900 hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Return Book
                </button>
              </div>
            ))}

            {unpaidReturnedFines.map((loan) => (
              <div
                key={`fine-${loan.id}`}
                className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                      Unpaid Late Fine · {formatCurrency(loan.fineAmount)}
                    </p>
                    <p className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                      {loan.bookTitle}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-slate-300 mt-0.5">
                      Returned on {formatShortDate(toMillis(loan.returnedAt))}. Settle your balance to keep borrowing standing clear.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onPayFine(loan.id)}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pay {formatCurrency(loan.fineAmount)}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Librarian Notices */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
          Librarian Reminder Messages ({reminders.length})
        </h2>
        {reminders.length === 0 ? (
          <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-6 text-sm text-stone-600 dark:text-slate-300">
            No direct notices from librarians yet.
          </div>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-slate-800 bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className={`p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4 ${
                  rem.read ? 'opacity-75' : ''
                }`}
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
                    <span className="font-medium text-indigo-600 dark:text-indigo-400">
                      {rem.type === 'overdue'
                        ? 'Overdue Notice'
                        : rem.type === 'due_soon'
                        ? 'Due Soon'
                        : 'Librarian Notice'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(toMillis(rem.createdAt))}</span>
                    {!rem.read && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-stone-900 dark:text-stone-100">Unread</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {rem.bookTitle}
                  </p>
                  <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                    {rem.message}
                  </p>
                </div>

                {!rem.read && (
                  <button
                    type="button"
                    onClick={() => markReminderRead(rem.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
