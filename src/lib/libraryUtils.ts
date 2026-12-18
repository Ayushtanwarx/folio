import { DAILY_FINE_RATE, Loan, VALIDATION_RULES } from '../types/library';

export function toMillis(ts: { toMillis?: () => number } | Date | number | undefined): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return 0;
}

export function formatShortDate(ms: number): string {
  if (!ms) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ms));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);
}

export interface LoanComputedState {
  isOverdue: boolean;
  isDueSoon: boolean;
  overdueDays: number;
  daysUntilDue: number;
  accruedFine: number;
  label: string;
  tone: 'nominal' | 'warning' | 'overdue' | 'returned';
}

export function computeLoanState(loan: Loan, nowMs: number = Date.now()): LoanComputedState {
  if (loan.status === 'returned') {
    return {
      isOverdue: false,
      isDueSoon: false,
      overdueDays: 0,
      daysUntilDue: 0,
      accruedFine: loan.fineAmount,
      label: loan.fineAmount > 0 && !loan.finePaid ? 'Returned · Fine Due' : 'Returned',
      tone: 'returned',
    };
  }

  const dueMs = toMillis(loan.dueAt);
  const diffMs = dueMs - nowMs;
  const dayMs = 86_400_000;

  if (diffMs < 0) {
    const overdueDays = Math.max(1, Math.ceil(Math.abs(diffMs) / dayMs));
    const accruedFine = Number((overdueDays * DAILY_FINE_RATE).toFixed(2));
    return {
      isOverdue: true,
      isDueSoon: false,
      overdueDays,
      daysUntilDue: -overdueDays,
      accruedFine,
      label: `Overdue · ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'}`,
      tone: 'overdue',
    };
  }

  const daysUntilDue = Math.ceil(diffMs / dayMs);
  if (diffMs <= 2 * dayMs) {
    return {
      isOverdue: false,
      isDueSoon: true,
      overdueDays: 0,
      daysUntilDue,
      accruedFine: 0,
      label: daysUntilDue <= 1 ? 'Due within 24h' : `Due in ${daysUntilDue} days`,
      tone: 'warning',
    };
  }

  return {
    isOverdue: false,
    isDueSoon: false,
    overdueDays: 0,
    daysUntilDue,
    accruedFine: 0,
    label: `Due in ${daysUntilDue} days`,
    tone: 'nominal',
  };
}

export function generateCardNumber(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (clean.slice(0, 4) + clean.slice(-2)).padEnd(6, 'X');
  return `FOL-2026-${suffix}`;
}

export function getCurrentMonthKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 7);
}

export function getCurrentMonthLabel(nowMs: number = Date.now()): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(nowMs));
}

export function countMonthlyIssues(
  loans: Loan[],
  card: { monthlyIssueMonth?: string; monthlyIssueCount?: number } | null,
  nowMs: number = Date.now()
): number {
  const monthKey = getCurrentMonthKey(nowMs);
  const loansInMonth = loans.filter((l) => {
    const ms = toMillis(l.issuedAt);
    if (!ms) return false;
    return new Date(ms).toISOString().slice(0, 7) === monthKey;
  }).length;
  const cardCount = card?.monthlyIssueMonth === monthKey ? Number(card.monthlyIssueCount || 0) : 0;
  return Math.max(loansInMonth, cardCount);
}

export function validateStudentDetails(input: {
  studentName: string;
  enrollmentNo: string;
  mobileNo: string;
  department: string;
}): string | null {
  const name = input.studentName.trim();
  const enroll = input.enrollmentNo.trim();
  const mobile = input.mobileNo.trim();
  const dept = input.department.trim();

  if (name.length < 2 || name.length > VALIDATION_RULES.maxStudentName) {
    return 'Full name must be between 2 and 100 characters.';
  }
  if (
    enroll.length < 3 ||
    enroll.length > VALIDATION_RULES.maxEnrollment ||
    !VALIDATION_RULES.enrollmentPattern.test(enroll)
  ) {
    return 'Enrollment number must be 3–32 characters (letters, numbers, hyphens, or slashes).';
  }
  if (
    mobile.length < 7 ||
    mobile.length > VALIDATION_RULES.maxMobile ||
    !VALIDATION_RULES.mobilePattern.test(mobile)
  ) {
    return 'Enter a valid mobile number (7–20 digits/characters).';
  }
  if (dept.length < 1 || dept.length > VALIDATION_RULES.maxDepartment) {
    return 'Department is required (max 80 characters).';
  }
  return null;
}
