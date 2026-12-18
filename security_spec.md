# Security Specification — Folio University Library

## 1. Data Invariants
1. **Catalog Integrity (`/books/{bookId}`)**: `availableCopies` must always satisfy `0 <= availableCopies <= totalCopies` and `totalCopies >= 1`. Only verified librarians may create, edit metadata, or delete books. Signed-in students may only increment or decrement `availableCopies` by `1` during an atomic issue/return transaction.
2. **PII Isolation (`/studentCards/{userId}`)**: Student cards contain PII (`studentName`, `enrollmentNo`, `mobileNo`). Reads and writes are restricted strictly to `request.auth.uid == userId` or verified librarians.
3. **Loan Ownership & State Machine (`/loans/{loanId}`)**:
   - Loans can only be created for `request.auth.uid` with `status == 'issued'`, `fineAmount == 0`, `finePaid == false`, `issuedAt == request.time`, and an existing `bookId`.
   - Students can only read/list their own loans (`resource.data.userId == request.auth.uid`).
   - Students can only transition their own loan from `'issued'` to `'returned'` and cannot alter borrower identity, book ID, or `issuedAt`.
   - Once a loan is `'returned'` with `finePaid == true` (or `fineAmount == 0`), non-librarians cannot modify it.
4. **Reminder Alerts (`/reminders/{reminderId}`)**: Students can only read/list their own reminders and mark `read: true`. Only librarians may create reminders for arbitrary students, while students may only create system reminders for their own valid loans.
5. **Privilege Escalation Prevention (`/librarians/{userId}`)**: Users cannot self-promote into `/librarians`. Only verified librarians (including bootstrapped admin `ayushtanwar2608@gmail.com` with `email_verified == true`) may manage librarian records.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Book**: `{ title: "Algo", ..., isFeaturedHack: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Unverified Admin Email Spoof**: Token with `email: "ayushtanwar2608@gmail.com"`, `email_verified: false` -> Rejected by `email_verified == true`.
3. **PII Scraping on Student Cards**: Student A calls `get(/studentCards/studentB)` or `list(/studentCards)` -> Rejected by `isOwner(userId) || isLibrarian()`.
4. **Client Query Bypass on Loans**: Student A runs `list(/loans)` without `where('userId', '==', uidA)` -> Rejected by `allow list: if isLibrarian() || (isSignedIn() && resource.data.userId == request.auth.uid)`.
5. **Loan Identity Spoofing**: Student A creates loan with `userId: "studentB"` -> Rejected by `incoming().userId == request.auth.uid`.
6. **Negative or Overflow Copy Count**: Student updates book `availableCopies: -1` or `availableCopies: 999` -> Rejected by `0 <= availableCopies <= existing().totalCopies` and step `+/- 1`.
7. **Inventory Hijack by Student**: Student updates `book.title` or `book.totalCopies` during borrow -> Rejected by `affectedKeys().hasOnly(['availableCopies', 'updatedAt'])`.
8. **Orphaned Loan Creation**: Student creates loan referencing nonexistent `bookId: "fake_book_999"` -> Rejected by `exists(/databases/$(database)/documents/books/$(incoming().bookId))`.
9. **Timestamp Forgery**: Student creates loan with backdated `issuedAt` -> Rejected by `incoming().issuedAt == request.time`.
10. **Fine Erasure Attack**: Student returns overdue book and sets `fineAmount: 0, finePaid: true` on an already returned loan, or modifies `finePaid` after return -> Rejected by terminal state lock.
11. **1MB ID Poisoning**: Creating `/loans/<2000-char-id>` -> Rejected by `isValidId(loanId)` (`size() <= 128` and regex).
12. **Self-Promotion to Librarian**: Student creates `/librarians/<ownUid>` -> Rejected by `allow create: if isLibrarian()`.
