import {
  collection,
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { STARTER_BOOKS } from '../data/starterCatalog';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeLoanState, generateCardNumber, getCurrentMonthKey } from './libraryUtils';
import {
  MONTHLY_ISSUE_LIMIT,
  type Book,
  type BookCategory,
  type CoverTone,
  type Loan,
  type StudentCard,
} from '../types/library';

export async function seedStarterCatalog(existingBookIds: string[] = []): Promise<number> {
  const existingSet = new Set(existingBookIds);
  const toInsert = STARTER_BOOKS.filter((item) => !existingSet.has(item.id));
  if (toInsert.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const item of toInsert) {
      const ref = doc(db, 'books', item.id);
      batch.set(ref, {
        title: item.title,
        author: item.author,
        isbn: item.isbn,
        category: item.category,
        shelfLocation: item.shelfLocation,
        publishedYear: item.publishedYear,
        totalCopies: item.totalCopies,
        availableCopies: item.availableCopies,
        description: item.description,
        coverUrl: item.coverUrl,
        coverTone: item.coverTone,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return toInsert.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'books');
  }
}

export async function upsertStudentCard(
  uid: string,
  details: {
    studentName: string;
    enrollmentNo: string;
    mobileNo: string;
    department: string;
  },
  existingCard: StudentCard | null
): Promise<string> {
  const path = `studentCards/${uid}`;
  const cardNumber = existingCard?.cardNumber || generateCardNumber(uid);
  const currentMonth = getCurrentMonthKey();
  try {
    if (existingCard) {
      await updateDoc(doc(db, 'studentCards', uid), {
        studentName: details.studentName.trim(),
        enrollmentNo: details.enrollmentNo.trim().toUpperCase(),
        mobileNo: details.mobileNo.trim(),
        department: details.department.trim(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'studentCards', uid), {
        userId: uid,
        studentName: details.studentName.trim(),
        enrollmentNo: details.enrollmentNo.trim().toUpperCase(),
        mobileNo: details.mobileNo.trim(),
        department: details.department.trim(),
        cardNumber,
        monthlyIssueMonth: currentMonth,
        monthlyIssueCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return cardNumber;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function issueBookTransaction(params: {
  uid: string;
  book: Book;
  studentName: string;
  enrollmentNo: string;
  mobileNo: string;
  department: string;
  loanDays: number;
  existingCard: StudentCard | null;
  knownMonthlyCount?: number;
}): Promise<string> {
  const {
    uid,
    book,
    studentName,
    enrollmentNo,
    mobileNo,
    department,
    loanDays,
    existingCard,
    knownMonthlyCount = 0,
  } = params;
  const cardNumber = existingCard?.cardNumber || generateCardNumber(uid);
  const loanRef = doc(collection(db, 'loans'));
  const bookRef = doc(db, 'books', book.id);
  const cardRef = doc(db, 'studentCards', uid);

  const currentMonth = getCurrentMonthKey();
  const dueDate = new Date(Date.now() + loanDays * 86_400_000);

  if (knownMonthlyCount >= MONTHLY_ISSUE_LIMIT) {
    throw new Error(
      `Monthly limit reached: you have issued ${MONTHLY_ISSUE_LIMIT} of ${MONTHLY_ISSUE_LIMIT} books allowed this month.`
    );
  }

  try {
    await runTransaction(db, async (transaction) => {
      const bookSnap = await transaction.get(bookRef);
      if (!bookSnap.exists()) {
        throw new Error('This book is no longer in the library catalog.');
      }
      const bookData = bookSnap.data();
      if (typeof bookData.availableCopies !== 'number' || bookData.availableCopies <= 0) {
        throw new Error('No copies are currently available for borrowing.');
      }

      const cardSnap = await transaction.get(cardRef);
      let nextMonthlyCount = 1;
      if (cardSnap.exists()) {
        const cardData = cardSnap.data();
        const hasMonthField = typeof cardData.monthlyIssueMonth === 'string';
        if (hasMonthField && cardData.monthlyIssueMonth === currentMonth) {
          const currentCount = Number(cardData.monthlyIssueCount || 0);
          if (currentCount >= MONTHLY_ISSUE_LIMIT) {
            throw new Error(
              `Monthly limit reached: you have already issued ${MONTHLY_ISSUE_LIMIT} books this month.`
            );
          }
          nextMonthlyCount = currentCount + 1;
        } else if (!hasMonthField) {
          const migratedCount = Math.max(0, knownMonthlyCount);
          if (migratedCount >= MONTHLY_ISSUE_LIMIT) {
            throw new Error(
              `Monthly limit reached: you have already issued ${MONTHLY_ISSUE_LIMIT} books this month.`
            );
          }
          nextMonthlyCount = migratedCount + 1;
        } else {
          nextMonthlyCount = 1;
        }
      }

      transaction.update(bookRef, {
        availableCopies: bookData.availableCopies - 1,
        updatedAt: serverTimestamp(),
      });

      if (cardSnap.exists()) {
        transaction.update(cardRef, {
          studentName: studentName.trim(),
          enrollmentNo: enrollmentNo.trim().toUpperCase(),
          mobileNo: mobileNo.trim(),
          department: department.trim(),
          monthlyIssueMonth: currentMonth,
          monthlyIssueCount: nextMonthlyCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(cardRef, {
          userId: uid,
          studentName: studentName.trim(),
          enrollmentNo: enrollmentNo.trim().toUpperCase(),
          mobileNo: mobileNo.trim(),
          department: department.trim(),
          cardNumber,
          monthlyIssueMonth: currentMonth,
          monthlyIssueCount: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      transaction.set(loanRef, {
        userId: uid,
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author,
        bookShelf: book.shelfLocation,
        studentName: studentName.trim(),
        enrollmentNo: enrollmentNo.trim().toUpperCase(),
        mobileNo: mobileNo.trim(),
        cardNumber,
        status: 'issued',
        issuedAt: serverTimestamp(),
        dueAt: Timestamp.fromDate(dueDate),
        fineAmount: 0,
        finePaid: false,
        reminderSent: false,
        reminderNote: '',
        updatedAt: serverTimestamp(),
      });
    });

    return loanRef.id;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('No copies') ||
        error.message.includes('no longer in the library') ||
        error.message.includes('Monthly limit reached'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `loans/${loanRef.id}`);
  }
}

export async function returnBookTransaction(
  loan: Loan,
  options?: { markFinePaidNow?: boolean }
): Promise<{ fineAmount: number }> {
  const loanRef = doc(db, 'loans', loan.id);
  const bookRef = doc(db, 'books', loan.bookId);
  const computed = computeLoanState(loan);
  const fineAmount = computed.accruedFine;
  const finePaid = fineAmount === 0 ? true : Boolean(options?.markFinePaidNow);

  try {
    await runTransaction(db, async (transaction) => {
      const loanSnap = await transaction.get(loanRef);
      if (!loanSnap.exists()) {
        throw new Error('Loan record not found.');
      }
      const currentLoan = loanSnap.data();
      if (currentLoan.status === 'returned') {
        throw new Error('This book has already been returned.');
      }

      const bookSnap = await transaction.get(bookRef);
      if (bookSnap.exists()) {
        const bookData = bookSnap.data();
        const nextCopies = Math.min(
          Number(bookData.totalCopies || 1),
          Number(bookData.availableCopies || 0) + 1
        );
        transaction.update(bookRef, {
          availableCopies: nextCopies,
          updatedAt: serverTimestamp(),
        });
      }

      transaction.update(loanRef, {
        status: 'returned',
        returnedAt: serverTimestamp(),
        fineAmount,
        finePaid,
        updatedAt: serverTimestamp(),
      });
    });

    return { fineAmount };
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been returned')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `loans/${loan.id}`);
  }
}

export async function markLoanFinePaid(loanId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'loans', loanId), {
      finePaid: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `loans/${loanId}`);
  }
}

export async function simulateOverdueDays(loanId: string, daysPastDue: number): Promise<void> {
  const pastDue = new Date(Date.now() - daysPastDue * 86_400_000);
  try {
    await updateDoc(doc(db, 'loans', loanId), {
      dueAt: Timestamp.fromDate(pastDue),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `loans/${loanId}`);
  }
}

export async function sendLibrarianReminder(loan: Loan, customMessage?: string): Promise<void> {
  const state = computeLoanState(loan);
  const defaultMsg = state.isOverdue
    ? `Overdue notice for "${loan.bookTitle}" (${state.overdueDays} day(s) late, accrued fine $${state.accruedFine.toFixed(2)}). Please return to ${loan.bookShelf} desk.`
    : `Reminder: "${loan.bookTitle}" is due soon. Please return or renew before the due date to avoid late fees.`;

  const message = (customMessage?.trim() || defaultMsg).slice(0, 300);
  const reminderRef = doc(collection(db, 'reminders'));
  const loanRef = doc(db, 'loans', loan.id);

  try {
    const batch = writeBatch(db);
    batch.set(reminderRef, {
      userId: loan.userId,
      loanId: loan.id,
      bookTitle: loan.bookTitle,
      studentName: loan.studentName,
      type: state.isOverdue ? 'overdue' : 'librarian_notice',
      message,
      read: false,
      createdAt: serverTimestamp(),
    });
    batch.update(loanRef, {
      reminderSent: true,
      reminderNote: message.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reminders/${reminderRef.id}`);
  }
}

export async function markReminderRead(reminderId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'reminders', reminderId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reminders/${reminderId}`);
  }
}

export async function saveBookInventory(
  input: {
    id?: string;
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
  }
): Promise<void> {
  const safeTotal = Math.max(1, Math.min(500, Math.round(input.totalCopies)));
  const safeAvail = Math.max(0, Math.min(safeTotal, Math.round(input.availableCopies)));

  try {
    if (input.id) {
      await updateDoc(doc(db, 'books', input.id), {
        title: input.title.trim(),
        author: input.author.trim(),
        isbn: input.isbn.trim(),
        category: input.category,
        shelfLocation: input.shelfLocation.trim(),
        publishedYear: Math.round(input.publishedYear),
        totalCopies: safeTotal,
        availableCopies: safeAvail,
        description: input.description.trim(),
        coverUrl: input.coverUrl.trim(),
        coverTone: input.coverTone,
        updatedAt: serverTimestamp(),
      });
    } else {
      const newRef = doc(collection(db, 'books'));
      await setDoc(newRef, {
        title: input.title.trim(),
        author: input.author.trim(),
        isbn: input.isbn.trim(),
        category: input.category,
        shelfLocation: input.shelfLocation.trim(),
        publishedYear: Math.round(input.publishedYear),
        totalCopies: safeTotal,
        availableCopies: safeAvail,
        description: input.description.trim(),
        coverUrl: input.coverUrl.trim(),
        coverTone: input.coverTone,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, input.id ? `books/${input.id}` : 'books');
  }
}

export async function deleteBookFromInventory(bookId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'books', bookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `books/${bookId}`);
  }
}

export async function addLibrarianAccount(params: {
  userId: string;
  email: string;
  name: string;
}): Promise<void> {
  const uid = params.userId.trim();
  try {
    await setDoc(doc(db, 'librarians', uid), {
      userId: uid,
      email: params.email.trim(),
      name: params.name.trim(),
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `librarians/${uid}`);
  }
}

export async function removeLibrarianAccount(userId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'librarians', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `librarians/${userId}`);
  }
}
