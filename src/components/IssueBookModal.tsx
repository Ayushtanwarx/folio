import React, { useEffect, useState } from 'react';
import { X, AlertCircle, BookOpen, Calendar, CheckCircle2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { BookCoverVisual } from './FolioLogo';
import { issueBookTransaction } from '../lib/libraryService';
import { formatShortDate, validateStudentDetails } from '../lib/libraryUtils';
import { MONTHLY_ISSUE_LIMIT, DAILY_FINE_RATE, type Book, type StudentCard } from '../types/library';

interface IssueBookModalProps {
  book: Book | null;
  user: User | null;
  studentCard: StudentCard | null;
  monthlyIssuedCount: number;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onIssuedSuccess: (loanId: string, bookTitle: string) => void;
}

export function IssueBookModal({
  book,
  user,
  studentCard,
  monthlyIssuedCount,
  onClose,
  onSignIn,
  onIssuedSuccess,
}: IssueBookModalProps) {
  const [studentName, setStudentName] = useState('');
  const [enrollmentNo, setEnrollmentNo] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [loanDays, setLoanDays] = useState<number>(14);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (book) {
      setStudentName(studentCard?.studentName || user?.displayName || '');
      setEnrollmentNo(studentCard?.enrollmentNo || '');
      setMobileNo(studentCard?.mobileNo || '');
      setDepartment(studentCard?.department || 'Computer Science');
      setLoanDays(14);
      setErrorMsg(null);
    }
  }, [book, studentCard, user]);

  if (!book) return null;

  const estimatedDueMs = Date.now() + loanDays * 86_400_000;
  const limitReached = monthlyIssuedCount >= MONTHLY_ISSUE_LIMIT;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!book || !user) return;

    if (limitReached) {
      setErrorMsg(
        `Monthly limit reached: you have already issued ${MONTHLY_ISSUE_LIMIT} books this month.`
      );
      return;
    }

    const validationError = validateStudentDetails({
      studentName,
      enrollmentNo,
      mobileNo,
      department,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const loanId = await issueBookTransaction({
        uid: user.uid,
        book,
        studentName,
        enrollmentNo,
        mobileNo,
        department,
        loanDays,
        existingCard: studentCard,
        knownMonthlyCount: monthlyIssuedCount,
      });
      onIssuedSuccess(loanId, book.title);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to issue this volume.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-modal-title"
    >
      <div className="animate-folio-modal w-full max-w-xl bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <h2
            id="issue-modal-title"
            className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100"
          >
            Issue Library Volume
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue dialog"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto">
          {/* Selected book summary */}
          <div className="flex gap-4 pb-5 mb-5 border-b border-stone-200 dark:border-slate-800">
            <BookCoverVisual
              title={book.title}
              author={book.author}
              category={book.category}
              coverUrl={book.coverUrl}
              coverTone={book.coverTone}
              className="w-20 h-28 rounded-lg shrink-0 border border-stone-200 dark:border-slate-700"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-stone-500 dark:text-slate-400">
                {book.category} · {book.shelfLocation}
              </p>
              <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mt-0.5 leading-snug">
                {book.title}
              </h3>
              <p className="text-sm text-stone-600 dark:text-slate-300 mt-0.5">{book.author}</p>
              <p className="text-xs font-mono text-stone-600 dark:text-slate-300 mt-2">
                {book.availableCopies} of {book.totalCopies} copies currently on shelf
              </p>
            </div>
          </div>

          {!user ? (
            <div className="py-4 text-center">
              <BookOpen className="w-9 h-9 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
              <p className="text-base font-medium text-stone-900 dark:text-stone-100 mb-1">
                Sign in to issue your volume
              </p>
              <p className="text-sm text-stone-600 dark:text-slate-300 mb-5 max-w-sm mx-auto">
                Your university account links issued books directly to your Digital Borrowing Card and due-date alerts.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Monthly limit status bar */}
              <div
                className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between text-xs ${
                  limitReached
                    ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                    : 'bg-stone-50 dark:bg-[#0D1117] border-stone-200 dark:border-slate-800 text-stone-600 dark:text-slate-300'
                }`}
              >
                <span>
                  {limitReached
                    ? `Monthly borrowing limit reached (${MONTHLY_ISSUE_LIMIT}/${MONTHLY_ISSUE_LIMIT})`
                    : 'Monthly borrowing allowance'}
                </span>
                <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                  {monthlyIssuedCount} / {MONTHLY_ISSUE_LIMIT} this month
                </span>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Student Full Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Enrollment No.
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={enrollmentNo}
                    onChange={(e) => setEnrollmentNo(e.target.value)}
                    placeholder="e.g. UNI2026-4092"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Mobile No.
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={mobileNo}
                    onChange={(e) => setMobileNo(e.target.value)}
                    placeholder="e.g. +1 555 234 5678"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                  Borrowing Duration
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[7, 14, 21].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setLoanDays(days)}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        loanDays === days
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-stone-50 dark:bg-[#0D1117] text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:border-stone-400 dark:hover:border-slate-500'
                      }`}
                    >
                      {days} Days
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-slate-300">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>
                    Due Date: <strong className="font-mono text-stone-900 dark:text-stone-100">{formatShortDate(estimatedDueMs)}</strong>
                  </span>
                </div>
                <span>Late fee: ${DAILY_FINE_RATE.toFixed(2)}/day after due date</span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-lg text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || book.availableCopies <= 0 || limitReached}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? 'Issuing...'
                    : limitReached
                    ? 'Monthly Limit Reached'
                    : 'Confirm & Issue Book'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
