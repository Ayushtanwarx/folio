import React, { useEffect, useState } from 'react';
import { X, AlertCircle, CreditCard } from 'lucide-react';
import type { User } from 'firebase/auth';
import { upsertStudentCard } from '../lib/libraryService';
import { validateStudentDetails } from '../lib/libraryUtils';
import type { StudentCard } from '../types/library';

interface CardProfileModalProps {
  isOpen: boolean;
  user: User | null;
  existingCard: StudentCard | null;
  onClose: () => void;
  onSaved: () => void;
}

export function CardProfileModal({
  isOpen,
  user,
  existingCard,
  onClose,
  onSaved,
}: CardProfileModalProps) {
  const [studentName, setStudentName] = useState('');
  const [enrollmentNo, setEnrollmentNo] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStudentName(existingCard?.studentName || user?.displayName || '');
      setEnrollmentNo(existingCard?.enrollmentNo || '');
      setMobileNo(existingCard?.mobileNo || '');
      setDepartment(existingCard?.department || 'Computer Science');
      setErrorMsg(null);
    }
  }, [isOpen, existingCard, user]);

  if (!isOpen || !user) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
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

    setSaving(true);
    setErrorMsg(null);
    try {
      await upsertStudentCard(
        user.uid,
        { studentName, enrollmentNo, mobileNo, department },
        existingCard
      );
      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save card profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-modal-title"
    >
      <div className="animate-folio-modal w-full max-w-md bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2
              id="card-modal-title"
              className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100"
            >
              {existingCard ? 'Update Borrowing Card' : 'Register Borrowing Card'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card dialog"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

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
              placeholder="e.g. Maya Patel"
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
              Academic Department
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Electrical Engineering"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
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
              disabled={saving}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Borrowing Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
