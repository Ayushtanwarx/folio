import React from 'react';
import { FolioLogo } from './FolioLogo';
import { formatCurrency } from '../lib/libraryUtils';
import { MONTHLY_ISSUE_LIMIT, type StudentCard } from '../types/library';

interface DigitalCardProps {
  card: StudentCard | null;
  userEmail: string | null;
  activeLoanCount: number;
  monthlyIssuedCount: number;
  overdueCount: number;
  totalUnpaidFine: number;
  onEditClick?: () => void;
}

export function DigitalCard({
  card,
  userEmail,
  activeLoanCount,
  monthlyIssuedCount,
  overdueCount,
  totalUnpaidFine,
  onEditClick,
}: DigitalCardProps) {
  // Deterministic geometric barcode bars from card number
  const barcodeSeed = (card?.cardNumber || 'FOL-2026-UNIV').split('');

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#182238] via-[#1B2B4B] to-[#11192B] text-white border border-slate-700/60 p-6 sm:p-7">
      {/* Subtle architectural line pattern */}
      <svg
        className="absolute right-0 top-0 h-full w-64 opacity-[0.07] pointer-events-none"
        viewBox="0 0 200 200"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="160" cy="40" r="90" stroke="white" strokeWidth="1" />
        <circle cx="160" cy="40" r="60" stroke="white" strokeWidth="1" />
        <path d="M40 0v200M80 0v200M120 0v200M0 80h200M0 140h200" stroke="white" strokeWidth="0.75" />
      </svg>

      <div className="relative flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <FolioLogo className="w-9 h-9" />
          <div>
            <p className="font-display text-lg font-semibold tracking-tight text-white leading-none">
              Folio University Library
            </p>
            <p className="text-xs text-slate-300 mt-1">Digital Borrowing Card</p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wider text-slate-300">Card ID</p>
          <p className="font-mono text-sm font-medium text-white mt-0.5">
            {card?.cardNumber || 'Pending Registration'}
          </p>
        </div>
      </div>

      <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-5 py-4 border-y border-white/15">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-300">Student Name</p>
          <p className="text-base font-semibold text-white mt-1 truncate">
            {card?.studentName || 'Complete profile on issue'}
          </p>
          {userEmail && (
            <p className="text-xs text-slate-300 mt-0.5 truncate">{userEmail}</p>
          )}
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-300">Enrollment No.</p>
          <p className="font-mono text-sm font-medium text-white mt-1">
            {card?.enrollmentNo || '—'}
          </p>
          <p className="text-xs text-slate-300 mt-0.5 truncate">
            {card?.department || 'Department not set'}
          </p>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-300">Mobile No.</p>
          <p className="font-mono text-sm font-medium text-white mt-1">
            {card?.mobileNo || '—'}
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {overdueCount > 0 ? `${overdueCount} overdue notice` : 'Borrowing standing: Active'}
          </p>
        </div>
      </div>

      <div className="relative mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300">Active Loans</p>
            <p className="font-mono text-lg font-semibold text-white mt-0.5">
              {activeLoanCount}
            </p>
          </div>
          <div className="h-8 w-px bg-white/15" aria-hidden="true" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300">Monthly Quota</p>
            <p
              className={`font-mono text-lg font-semibold mt-0.5 ${
                monthlyIssuedCount >= MONTHLY_ISSUE_LIMIT ? 'text-amber-300' : 'text-white'
              }`}
            >
              {monthlyIssuedCount} / {MONTHLY_ISSUE_LIMIT}
            </p>
          </div>
          <div className="h-8 w-px bg-white/15" aria-hidden="true" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300">Outstanding Fines</p>
            <p
              className={`font-mono text-lg font-semibold mt-0.5 ${
                totalUnpaidFine > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {formatCurrency(totalUnpaidFine)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Vector barcode visual */}
          <div
            className="hidden sm:flex items-end gap-[2px] h-8 px-2.5 py-1.5 rounded bg-white/95"
            aria-label="Digital library barcode"
          >
            {barcodeSeed.map((ch, idx) => {
              const code = ch.charCodeAt(0);
              const w = (code % 2) + 1;
              return (
                <span
                  key={`${ch}-${idx}`}
                  className="bg-slate-900 h-full block"
                  style={{ width: `${w}px` }}
                />
              );
            })}
            <span className="bg-slate-900 h-full w-[2px] block" />
            <span className="bg-slate-900 h-full w-[1px] block" />
          </div>

          {onEditClick && (
            <button
              type="button"
              onClick={onEditClick}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {card ? 'Edit Card Details' : 'Register Card'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
