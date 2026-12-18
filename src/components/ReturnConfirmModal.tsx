import React, { useState } from 'react';
import { X, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { returnBookTransaction } from '../lib/libraryService';
import { computeLoanState, formatCurrency, formatShortDate, toMillis } from '../lib/libraryUtils';
import { DAILY_FINE_RATE, type Loan } from '../types/library';

interface ReturnConfirmModalProps {
  loan: Loan | null;
  onClose: () => void;
  onReturnedSuccess: (bookTitle: string, fineAmount: number) => void;
}

export function ReturnConfirmModal({
  loan,
  onClose,
  onReturnedSuccess,
}: ReturnConfirmModalProps) {
  const [payFineNow, setPayFineNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!loan) return null;

  const state = computeLoanState(loan);

  async function handleConfirmReturn() {
    if (!loan) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const { fineAmount } = await returnBookTransaction(loan, {
        markFinePaidNow: state.accruedFine > 0 ? payFineNow : true,
      });
      onReturnedSuccess(loan.bookTitle, fineAmount);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to return book right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-modal-title"
    >
      <div className="animate-folio-modal w-full max-w-md bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <h2
            id="return-modal-title"
            className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100"
          >
            Confirm Book Return
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close return dialog"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Shelf: {loan.bookShelf} · Card {loan.cardNumber}
            </p>
            <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
              {loan.bookTitle}
            </h3>
            <p className="text-sm text-stone-600 dark:text-slate-300 mt-0.5">
              Borrower: {loan.studentName} ({loan.enrollmentNo})
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-[#0D1117] p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-stone-600 dark:text-slate-400">Due Date</span>
              <span className="font-mono text-stone-900 dark:text-stone-100">
                {formatShortDate(toMillis(loan.dueAt))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600 dark:text-slate-400">Return Standing</span>
              <span
                className={`font-medium ${
                  state.isOverdue
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {state.isOverdue
                  ? `${state.overdueDays} day(s) overdue`
                  : 'On time'}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-stone-200 dark:border-slate-800">
              <span className="font-medium text-stone-900 dark:text-stone-100">
                Late Submission Fine (${DAILY_FINE_RATE.toFixed(2)}/day)
              </span>
              <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                {formatCurrency(state.accruedFine)}
              </span>
            </div>
          </div>

          {state.accruedFine > 0 ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3.5">
              <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 mb-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This volume is past its due date. Returning it updates shelf availability immediately and records the late fine.
                </span>
              </div>
              <label className="flex items-center gap-2.5 text-sm font-medium text-stone-900 dark:text-stone-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payFineNow}
                  onChange={(e) => setPayFineNow(e.target.checked)}
                  className="w-4 h-4 rounded border-stone-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Settle {formatCurrency(state.accruedFine)} fine now on return</span>
              </label>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Returning on time automatically increments shelf availability with zero fine.</span>
            </div>
          )}

          {errorMsg && (
            <p className="text-sm text-red-600 dark:text-red-400">{errorMsg}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmReturn}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {submitting ? 'Updating System...' : 'Complete Return'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
