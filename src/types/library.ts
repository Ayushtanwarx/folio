import type { Timestamp } from 'firebase/firestore';

export const DAILY_FINE_RATE = 1.5; // $1.50 per overdue day
export const MONTHLY_ISSUE_LIMIT = 10; // Maximum 10 books issued per calendar month

export const BOOK_CATEGORIES = [
  'Computer Science',
  'Physics & Math',
  'Architecture',
  'Economics',
  'Literature',
  'Biology',
  'Engineering',
] as const;

export type BookCategory = (typeof BOOK_CATEGORIES)[number];

export const COVER_TONES = [
  'lapis',
  'forest',
  'ivory',
  'burgundy',
  'slate',
  'ochre',
] as const;

export type CoverTone = (typeof COVER_TONES)[number];

// Blueprint-synchronized validation boundaries & patterns
export const VALIDATION_RULES = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  isbnPattern: /^[A-Za-z0-9-]+$/,
  enrollmentPattern: /^[A-Za-z0-9\-/]+$/,
  mobilePattern: /^[0-9+\-\s()]+$/,
  cardNumberPattern: /^[A-Za-z0-9-]+$/,
  maxTitle: 160,
  maxAuthor: 120,
  maxIsbn: 32,
  maxShelf: 40,
  maxDescription: 600,
  maxStudentName: 100,
  maxEnrollment: 32,
  maxMobile: 20,
  maxDepartment: 80,
  maxReminderNote: 240,
  maxReminderMsg: 300,
} as const;

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: BookCategory;
  shelfLocation: string;
  publishedYear: number;
  totalCopies: number;
  availableCopies: number;
  description: string;
  coverUrl: string;
  coverTone: CoverTone;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentCard {
  userId: string;
  studentName: string;
  enrollmentNo: string;
  mobileNo: string;
  department: string;
  cardNumber: string;
  monthlyIssueMonth?: string;
  monthlyIssueCount?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LoanStatus = 'issued' | 'returned';

export interface Loan {
  id: string;
  userId: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  bookShelf: string;
  studentName: string;
  enrollmentNo: string;
  mobileNo: string;
  cardNumber: string;
  status: LoanStatus;
  issuedAt: Timestamp;
  dueAt: Timestamp;
  returnedAt?: Timestamp;
  fineAmount: number;
  finePaid: boolean;
  reminderSent: boolean;
  reminderNote: string;
  updatedAt?: Timestamp;
}

export type ReminderType = 'due_soon' | 'overdue' | 'librarian_notice';

export interface ReminderAlert {
  id: string;
  userId: string;
  loanId: string;
  bookTitle: string;
  studentName: string;
  type: ReminderType;
  message: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface LibrarianRecord {
  userId: string;
  email: string;
  name: string;
  addedAt?: Timestamp;
}
