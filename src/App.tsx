import React, { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Database,
  LogIn,
  Moon,
  QrCode,
  Search,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AlertsPanel } from './components/AlertsPanel';
import { BookDetailModal } from './components/BookDetailModal';
import { BookQrModal } from './components/BookQrModal';
import { BorrowingCardView } from './components/BorrowingCardView';
import { CampusWingsShowcase } from './components/CampusWingsShowcase';
import { CardProfileModal } from './components/CardProfileModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BookCoverVisual, FolioLogo } from './components/FolioLogo';
import { IssueBookModal } from './components/IssueBookModal';
import { LibrarianDashboard } from './components/LibrarianDashboard';
import { ProfileHistoryModal } from './components/ProfileHistoryModal';
import { QrLabelSheetModal } from './components/QrLabelSheetModal';
import { ReturnConfirmModal } from './components/ReturnConfirmModal';
import { UpcomingBooksView } from './components/UpcomingBooksView';
import {
  auth,
  BOOTSTRAPPED_LIBRARIAN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { STARTER_BOOKS } from './data/starterCatalog';
import { LIBRARY_WINGS, type LibraryWing } from './data/libraryWings';
import {
  formatArrivalDate,
  getNextMonthInfo,
  UPCOMING_BOOKS,
  type UpcomingBook,
} from './data/upcomingCatalog';
import { markLoanFinePaid, seedStarterCatalog } from './lib/libraryService';
import { computeLoanState, countMonthlyIssues, formatCurrency } from './lib/libraryUtils';
import { findBookFromQrPayload } from './lib/qrUtils';
import {
  BOOK_CATEGORIES,
  DAILY_FINE_RATE,
  MONTHLY_ISSUE_LIMIT,
  type Book,
  type LibrarianRecord,
  type Loan,
  type ReminderAlert,
  type StudentCard,
} from './types/library';

type ActiveView = 'catalog' | 'upcoming' | 'card' | 'alerts' | 'librarian';

const HERO_IMAGE = '/src/assets/images/hero_library_reading_room_1797580534323.jpg';

function FolioLibraryApp() {
  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('folio-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('folio-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('folio-theme', 'light');
    }
  }, [darkMode]);

  // Auth & Role state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isLibrarianDoc, setIsLibrarianDoc] = useState(false);

  // Navigation & Filter state
  const [activeView, setActiveView] = useState<ActiveView>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedWingId, setSelectedWingId] = useState<string | null>(null);
  const [availableOnly, setAvailableOnly] = useState(false);
  const catalogSectionRef = React.useRef<HTMLElement | null>(null);

  // Real-time Firestore state
  const [books, setBooks] = useState<Book[]>([]);
  const [booksLoading, setBooksLoading] = useState(true);
  const [studentCard, setStudentCard] = useState<StudentCard | null>(null);
  const [userLoans, setUserLoans] = useState<Loan[]>([]);
  const [allLoans, setAllLoans] = useState<Loan[]>([]);
  const [reminders, setReminders] = useState<ReminderAlert[]>([]);
  const [librarians, setLibrarians] = useState<LibrarianRecord[]>([]);

  // Modal & Toast state
  const [detailBook, setDetailBook] = useState<Book | null>(null);
  const [qrBook, setQrBook] = useState<Book | null>(null);
  const [labelSheetOpen, setLabelSheetOpen] = useState(false);
  const [labelSheetIds, setLabelSheetIds] = useState<string[] | undefined>(undefined);
  const [scannerTargetBookId, setScannerTargetBookId] = useState<string | null>(null);
  const [qrParamHandled, setQrParamHandled] = useState(false);
  const [issueBook, setIssueBook] = useState<Book | null>(null);
  const [returnLoan, setReturnLoan] = useState<Loan | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [reservedUpcomingIds, setReservedUpcomingIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('folio-upcoming-alerts');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const nextMonthInfo = useMemo(() => getNextMonthInfo(), []);

  useEffect(() => {
    try {
      localStorage.setItem('folio-upcoming-alerts', JSON.stringify(reservedUpcomingIds));
    } catch {
      // Ignore storage failures
    }
  }, [reservedUpcomingIds]);

  const handleToggleUpcomingReserve = (book: UpcomingBook) => {
    setReservedUpcomingIds((prev) => {
      const exists = prev.includes(book.id);
      if (exists) {
        showToast(`Removed arrival alert for "${book.title}".`);
        return prev.filter((id) => id !== book.id);
      }
      showToast(
        `Arrival alert saved for "${book.title}" (arriving ${formatArrivalDate(book.expectedDay)}).`
      );
      return [...prev, book.id];
    });
  };

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  // 1. Auth readiness listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // 2. Real-time public catalog listener (no PII)
  useEffect(() => {
    const q = query(collection(db, 'books'), orderBy('title'), limit(100));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: Book[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Book, 'id'>),
        }));
        setBooks(list);
        setBooksLoading(false);
      },
      (error) => {
        setBooksLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'books');
      }
    );
    return unsub;
  }, []);

  // Open a book automatically if launched with a ?qr=<id> or ?book=<id> URL
  useEffect(() => {
    if (qrParamHandled || booksLoading || books.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const qrParam = params.get('qr') || params.get('book');
    if (!qrParam) {
      setQrParamHandled(true);
      return;
    }
    const found = findBookFromQrPayload(qrParam, books);
    setQrParamHandled(true);
    if (found) {
      setDetailBook(found);
      showToast(`Identified "${found.title}" from QR code.`);
    }
  }, [books, booksLoading, qrParamHandled]);

  // 3. Check librarian status document for signed-in user
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setIsLibrarianDoc(false);
      return;
    }
    const ref = doc(db, 'librarians', user.uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        setIsLibrarianDoc(snap.exists());
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `librarians/${user.uid}`);
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  const isLibrarian = Boolean(
    user?.emailVerified &&
      (user.email === BOOTSTRAPPED_LIBRARIAN_EMAIL || isLibrarianDoc)
  );

  // 4. Real-time Student Digital Card listener
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setStudentCard(null);
      return;
    }
    const ref = doc(db, 'studentCards', user.uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        setStudentCard(snap.exists() ? (snap.data() as StudentCard) : null);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studentCards/${user.uid}`);
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  // 5. Real-time Student Loans listener (scoped strictly to userId)
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setUserLoans([]);
      return;
    }
    const q = query(
      collection(db, 'loans'),
      where('userId', '==', user.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: Loan[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Loan, 'id'>),
        }));
        list.sort((a, b) => (b.issuedAt?.toMillis?.() || 0) - (a.issuedAt?.toMillis?.() || 0));
        setUserLoans(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'loans');
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  // 6. Real-time Student Reminders listener
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setReminders([]);
      return;
    }
    const q = query(
      collection(db, 'reminders'),
      where('userId', '==', user.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: ReminderAlert[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ReminderAlert, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setReminders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reminders');
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  // 7. Librarian-only all loans & staff listeners
  useEffect(() => {
    if (!authReady || !isLibrarian) {
      setAllLoans([]);
      setLibrarians([]);
      return;
    }
    const loansQ = query(collection(db, 'loans'), limit(150));
    const unsubLoans = onSnapshot(
      loansQ,
      (snapshot) => {
        const list: Loan[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Loan, 'id'>),
        }));
        list.sort((a, b) => (b.issuedAt?.toMillis?.() || 0) - (a.issuedAt?.toMillis?.() || 0));
        setAllLoans(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'loans');
      }
    );

    const staffQ = query(collection(db, 'librarians'), limit(50));
    const unsubStaff = onSnapshot(
      staffQ,
      (snapshot) => {
        setLibrarians(snapshot.docs.map((d) => d.data() as LibrarianRecord));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'librarians');
      }
    );

    return () => {
      unsubLoans();
      unsubStaff();
    };
  }, [authReady, isLibrarian]);

  async function handleSignIn() {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to Folio University Library.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    showToast('Signed out.');
  }

  async function handlePayFine(loanId: string) {
    await markLoanFinePaid(loanId);
    showToast('Late submission fine settled.');
  }

  const missingStarterCount = useMemo(
    () => STARTER_BOOKS.filter((s) => !books.some((b) => b.id === s.id)).length,
    [books]
  );

  async function handleSeedStarter() {
    setSeedingStarter(true);
    try {
      const added = await seedStarterCatalog(books.map((b) => b.id));
      showToast(
        added > 0
          ? `Added ${added} university volumes into the live catalog.`
          : 'All starter volumes are already in the catalog.'
      );
    } finally {
      setSeedingStarter(false);
    }
  }

  // Computed metrics & alerts
  const activeWing = useMemo(
    () => LIBRARY_WINGS.find((w) => w.id === selectedWingId) || null,
    [selectedWingId]
  );

  const handleSelectWing = (wing: LibraryWing) => {
    setSelectedCategory('All');
    setSelectedWingId((prev) => {
      const next = prev === wing.id ? null : wing.id;
      if (next) {
        showToast(`Showing shelves from ${wing.name}.`);
        setTimeout(() => {
          catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
      return next;
    });
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (activeWing && !activeWing.categories.includes(b.category)) return false;
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (availableOnly && b.availableCopies <= 0) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.shelfLocation.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [books, searchQuery, selectedCategory, activeWing, availableOnly]);

  const totalCatalogCopies = useMemo(
    () => books.reduce((sum, b) => sum + b.totalCopies, 0),
    [books]
  );
  const totalAvailableCopies = useMemo(
    () => books.reduce((sum, b) => sum + b.availableCopies, 0),
    [books]
  );

  const activeUserLoans = useMemo(
    () => userLoans.filter((l) => l.status === 'issued'),
    [userLoans]
  );

  const urgentLoans = useMemo(() => {
    return activeUserLoans
      .map((l) => ({ loan: l, state: computeLoanState(l) }))
      .filter((x) => x.state.isOverdue || x.state.isDueSoon);
  }, [activeUserLoans]);

  const unpaidFineTotal = useMemo(() => {
    return userLoans.reduce((sum, l) => {
      if (l.status === 'issued') return sum + computeLoanState(l).accruedFine;
      if (!l.finePaid) return sum + l.fineAmount;
      return sum;
    }, 0);
  }, [userLoans]);

  const unreadRemindersCount = useMemo(
    () => reminders.filter((r) => !r.read).length,
    [reminders]
  );

  const totalAlertCount = urgentLoans.length + unreadRemindersCount + (unpaidFineTotal > 0 ? 1 : 0);

  const monthlyIssuedCount = useMemo(
    () => countMonthlyIssues(userLoans, studentCard),
    [userLoans, studentCard]
  );
  const monthlyLimitReached = Boolean(user && monthlyIssuedCount >= MONTHLY_ISSUE_LIMIT);

  const profileInitials = useMemo(() => {
    const name = studentCard?.studentName || user?.displayName || '';
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('');
  }, [studentCard?.studentName, user?.displayName]);

  return (
    <div className="folio-ambient-bg min-h-screen flex flex-col text-stone-900 dark:text-stone-100 transition-colors duration-200">
      {/* Strict 3-Zone Single-Row Top Navigation Bar with Liquid Glass Theme */}
      <header className="sticky top-0 z-40 bg-white/70 dark:bg-[#0B1120]/70 backdrop-blur-xl border-b border-white/70 dark:border-slate-700/40 shadow-[0_6px_24px_-16px_rgba(30,41,59,0.25)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('catalog')}
            className="flex items-center gap-2.5 text-lg font-display font-semibold tracking-tight text-stone-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolioLogo className="w-7 h-7" />
            <span className="bg-gradient-to-r from-indigo-700 via-blue-600 to-teal-600 dark:from-indigo-300 dark:via-sky-300 dark:to-teal-300 bg-clip-text text-transparent">
              Folio
            </span>
          </button>

          {/* Zone 2: 5 Clean Single-Line Liquid Nav Options */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 p-1 rounded-2xl liquid-track text-xs font-semibold"
          >
            {(
              [
                { id: 'catalog', label: 'Catalog' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'card', label: 'Borrowing Card' },
                {
                  id: 'alerts',
                  label: totalAlertCount > 0 ? `Alerts (${totalAlertCount})` : 'Alerts',
                },
                { id: 'librarian', label: 'Librarian Desk' },
              ] as const
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveView(nav.id)}
                className={`px-3.5 py-1.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 ${
                  activeView === nav.id
                    ? 'liquid-option liquid-option-active'
                    : 'text-stone-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Theme Switch + Profile Icon / Sign In */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="liquid-option p-2 rounded-xl cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Open profile and issued books history"
                title="Profile & Issued History"
                className="liquid-option inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={studentCard?.studentName || user.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover ring-2 ring-indigo-500/40"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-600 to-sky-500 text-white text-[11px] font-semibold flex items-center justify-center">
                    {profileInitials || <UserIcon className="w-3.5 h-3.5" />}
                  </span>
                )}
                <span className="text-xs font-semibold text-stone-800 dark:text-stone-100">
                  Profile
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="liquid-cta inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Mobile Navigation Row with Liquid Options */}
        <div className="md:hidden border-t border-white/50 dark:border-slate-700/40 px-4 py-2 flex items-center gap-2 overflow-x-auto text-xs font-semibold">
          {(
            [
              { id: 'catalog', label: 'Catalog' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'card', label: 'Borrowing Card' },
              {
                id: 'alerts',
                label: totalAlertCount > 0 ? `Alerts (${totalAlertCount})` : 'Alerts',
              },
              { id: 'librarian', label: 'Librarian Desk' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveView(nav.id)}
              className={`liquid-option px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === nav.id ? 'liquid-option-active' : ''
              }`}
            >
              {nav.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Live Reminder Alert Banner */}
        {user && totalAlertCount > 0 && activeView !== 'alerts' && (
          <div className="animate-folio-in rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <p className="text-stone-900 dark:text-stone-100">
                <strong className="font-semibold">Library Reminder:</strong>{' '}
                {urgentLoans.some((x) => x.state.isOverdue)
                  ? `You have ${urgentLoans.filter((x) => x.state.isOverdue).length} overdue volume(s) incurring ${DAILY_FINE_RATE.toFixed(2)}/day late fines.`
                  : urgentLoans.length > 0
                  ? `${urgentLoans.length} borrowed volume(s) due within 48 hours.`
                  : `You have ${unreadRemindersCount} unread notice(s) from library staff.`}
                {unpaidFineTotal > 0 && ` Total pending fine: ${formatCurrency(unpaidFineTotal)}.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('alerts')}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-amber-700 dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-amber-800 dark:hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Review Alerts
            </button>
          </div>
        )}

        {/* VIEW 1: STUDENT CATALOG */}
        {activeView === 'catalog' && (
          <div className="space-y-8 animate-folio-in">
            {/* Colorful Liquid-Glass Editorial Split Hero */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 liquid-glass relative overflow-hidden rounded-3xl p-6 sm:p-9 flex flex-col justify-between gap-6">
                <div
                  className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-gradient-to-br from-indigo-500/20 via-sky-400/20 to-teal-300/15 blur-3xl pointer-events-none"
                  aria-hidden="true"
                />
                <div className="relative space-y-4">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-sky-300">
                    University Central Library · Live Shelf Sync
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-stone-900 dark:text-white leading-[1.15] text-balance max-w-2xl">
                    Find, issue, and return academic volumes{' '}
                    <span className="bg-gradient-to-r from-indigo-600 via-sky-600 to-teal-600 dark:from-indigo-300 dark:via-sky-300 dark:to-teal-300 bg-clip-text text-transparent">
                      in real time.
                    </span>
                  </h1>
                  <p className="text-base text-stone-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    Search live shelf counts across campus wings, borrow with your Digital Borrowing Card, and track return deadlines without desk queues.
                  </p>
                </div>

                <div className="relative space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-indigo-500 dark:text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by title, author, ISBN, or shelf..."
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-white/80 dark:bg-[#0D1117]/75 border border-white/80 dark:border-slate-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 backdrop-blur-md"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('card')}
                      className="liquid-cta px-5 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      My Borrowing Card
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 relative rounded-3xl overflow-hidden border border-white/75 dark:border-slate-700/60 shadow-[0_12px_32px_-14px_rgba(30,41,59,0.28)] bg-stone-100 dark:bg-slate-900 min-h-[240px]">
                {!heroImgFailed ? (
                  <>
                    <img
                      src={HERO_IMAGE}
                      alt="University library reading room with oak tables and arched windows"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-tr from-indigo-950/35 via-transparent to-sky-400/15 pointer-events-none"
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                    <BookOpen className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mb-3" />
                    <p className="font-display text-lg font-medium text-stone-900 dark:text-stone-100">
                      Central Reading Room
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Full-Width 4-Column Colorful Liquid-Glass Stats Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="liquid-glass rounded-2xl p-4 relative overflow-hidden">
                <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-indigo-500/15 blur-2xl pointer-events-none" aria-hidden="true" />
                <p className="relative text-xs font-medium text-stone-600 dark:text-slate-300">Catalog Titles</p>
                <p className="relative font-mono text-2xl font-semibold text-indigo-700 dark:text-indigo-300 mt-1">
                  {books.length}
                </p>
              </div>
              <div className="liquid-glass rounded-2xl p-4 relative overflow-hidden">
                <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-emerald-500/15 blur-2xl pointer-events-none" aria-hidden="true" />
                <p className="relative text-xs font-medium text-stone-600 dark:text-slate-300">Copies On Shelf</p>
                <p className="relative font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-300 mt-1">
                  {totalAvailableCopies} / {totalCatalogCopies}
                </p>
              </div>
              <div className="liquid-glass rounded-2xl p-4 relative overflow-hidden">
                <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-sky-500/15 blur-2xl pointer-events-none" aria-hidden="true" />
                <p className="relative text-xs font-medium text-stone-600 dark:text-slate-300">Your Active Loans</p>
                <p className="relative font-mono text-2xl font-semibold text-sky-700 dark:text-sky-300 mt-1">
                  {activeUserLoans.length}
                </p>
              </div>
              <div className="liquid-glass rounded-2xl p-4 relative overflow-hidden">
                <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-amber-500/15 blur-2xl pointer-events-none" aria-hidden="true" />
                <p className="relative text-xs font-medium text-stone-600 dark:text-slate-300">Monthly Issuing Limit</p>
                <p
                  className={`relative font-mono text-2xl font-semibold mt-1 ${
                    monthlyLimitReached
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {user ? `${monthlyIssuedCount} / ${MONTHLY_ISSUE_LIMIT}` : `Max ${MONTHLY_ISSUE_LIMIT} / mo`}
                </p>
              </div>
            </section>

            {/* Campus Reading Wings Shelf Gallery & Virtual Study Mood Shelf */}
            <CampusWingsShowcase
              books={books}
              activeWingId={selectedWingId}
              onSelectWing={handleSelectWing}
              onInspectBook={(book) => setDetailBook(book)}
              onViewQr={(book) => setQrBook(book)}
              onIssueBook={(book) => setIssueBook(book)}
              monthlyLimitReached={monthlyLimitReached}
            />

            {/* Colorful Next-Month Upcoming Books Preview Strip */}
            <section className="liquid-glass relative overflow-hidden rounded-3xl p-5 sm:p-6">
              <div
                className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 via-fuchsia-500/8 to-teal-500/10 pointer-events-none"
                aria-hidden="true"
              />
              <div className="relative flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-sky-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Coming Next Month · {nextMonthInfo.label}</span>
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-stone-900 dark:text-white mt-0.5">
                    Preview {UPCOMING_BOOKS.length} upcoming releases
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('upcoming')}
                  className="liquid-cta inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Explore Upcoming</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative grid grid-cols-1 md:grid-cols-3 gap-4">
                {UPCOMING_BOOKS.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView('upcoming')}
                    className="liquid-option text-left rounded-2xl p-3.5 flex items-center gap-3.5 cursor-pointer"
                  >
                    <div className="w-14 h-18 rounded-lg overflow-hidden shrink-0 border border-white/70 dark:border-slate-700/70">
                      <BookCoverVisual
                        title={item.title}
                        author={item.author}
                        category={item.category}
                        coverUrl={item.coverUrl}
                        coverTone={item.coverTone}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-indigo-700 dark:text-sky-300 truncate">
                        {item.category}
                      </p>
                      <p className="font-display text-sm font-semibold text-stone-900 dark:text-white line-clamp-2 leading-snug mt-0.5">
                        {item.title}
                      </p>
                      <p className="font-mono text-[11px] text-amber-700 dark:text-amber-300 mt-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{formatArrivalDate(item.expectedDay)}</span>
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Liquid Filter Toolbar */}
            <section
              ref={catalogSectionRef}
              className="scroll-mt-24 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {['All', ...BOOK_CATEGORIES].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedWingId(null);
                        setSelectedCategory(cat);
                      }}
                      className={`liquid-option px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                        !activeWing && selectedCategory === cat ? 'liquid-option-active' : ''
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setAvailableOnly((prev) => !prev)}
                  className={`liquid-option px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
                    availableOnly ? 'liquid-option-emerald' : ''
                  }`}
                >
                  {availableOnly ? 'Showing Available Only' : 'Available Only'}
                </button>
              </div>

              {activeWing && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl liquid-glass text-xs">
                  <p className="text-stone-700 dark:text-slate-200">
                    Filtered by wing:{' '}
                    <strong className="font-semibold text-indigo-700 dark:text-sky-300">
                      {activeWing.name}
                    </strong>{' '}
                    <span className="text-stone-500 dark:text-slate-400">
                      · {activeWing.categories.join(', ')} ({filteredBooks.length} matching)
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedWingId(null)}
                    className="liquid-option px-3 py-1 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Show All Wings
                  </button>
                </div>
              )}
            </section>

            {/* Librarian prompt to add newly available starter books */}
            {isLibrarian && books.length > 0 && missingStarterCount > 0 && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm text-stone-800 dark:text-stone-100">
                  <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>
                    <strong>{missingStarterCount} new curated books</strong> are ready to add to the live library catalog.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={seedingStarter}
                  onClick={handleSeedStarter}
                  className="px-4 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {seedingStarter ? 'Adding...' : `Add ${missingStarterCount} Books`}
                </button>
              </div>
            )}

            {/* Catalog Book Grid */}
            {booksLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-64 rounded-2xl bg-stone-200/60 dark:bg-slate-800/60 animate-pulse"
                  />
                ))}
              </div>
            ) : books.length === 0 ? (
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-xl mx-auto">
                <Database className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
                <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100 mb-2">
                  Library Catalog Is Ready
                </h2>
                <p className="text-sm text-stone-600 dark:text-slate-300 mb-6 leading-relaxed">
                  {isLibrarian
                    ? `Populate the catalog with ${STARTER_BOOKS.length} curated university volumes or add your own in the Librarian Desk.`
                    : 'Sign in with a librarian account to populate the initial university catalog.'}
                </p>
                {isLibrarian ? (
                  <button
                    type="button"
                    disabled={seedingStarter}
                    onClick={handleSeedStarter}
                    className="px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                  >
                    {seedingStarter ? 'Loading Catalog...' : `Load Catalog (${STARTER_BOOKS.length} Books)`}
                  </button>
                ) : !user ? (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                  >
                    Sign in to Initialize
                  </button>
                ) : null}
              </div>
            ) : filteredBooks.length === 0 ? (
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-10 text-center">
                <p className="text-sm text-stone-600 dark:text-slate-300 mb-4">
                  No books match your current search or category filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                    setSelectedWingId(null);
                    setAvailableOnly(false);
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-stone-100 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredBooks.map((book) => {
                  const isAvail = book.availableCopies > 0;
                  const pct =
                    book.totalCopies > 0
                      ? Math.round((book.availableCopies / book.totalCopies) * 100)
                      : 0;
                  return (
                    <article
                      key={book.id}
                      className="group liquid-glass rounded-2xl p-5 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1"
                    >
                      <div className="flex gap-4">
                        <button
                          type="button"
                          onClick={() => setDetailBook(book)}
                          className="w-24 h-32 rounded-xl overflow-hidden border border-white/70 dark:border-slate-700/70 shadow-sm shrink-0 text-left cursor-pointer"
                          aria-label={`View details for ${book.title}`}
                        >
                          <BookCoverVisual
                            title={book.title}
                            author={book.author}
                            category={book.category}
                            coverUrl={book.coverUrl}
                            coverTone={book.coverTone}
                            className="w-full h-full"
                          />
                        </button>

                        <div className="min-w-0 flex-1 flex flex-col justify-between">
                          <div>
                            <p className="text-xs font-medium text-indigo-700 dark:text-sky-300 truncate">
                              {book.category} · {book.publishedYear}
                            </p>
                            <button
                              type="button"
                              onClick={() => setDetailBook(book)}
                              className="text-left cursor-pointer"
                            >
                              <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mt-1 leading-snug line-clamp-2 group-hover:text-indigo-600 dark:group-hover:text-sky-300 transition-colors">
                                {book.title}
                              </h2>
                            </button>
                            <p className="text-sm text-stone-600 dark:text-slate-300 mt-1 truncate">
                              {book.author}
                            </p>
                          </div>

                          <p className="font-mono text-xs text-stone-500 dark:text-slate-400 truncate mt-2">
                            {book.shelfLocation}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3 pt-3 border-t border-stone-200/60 dark:border-slate-700/60">
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span
                              className={`font-semibold ${
                                !isAvail
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : book.availableCopies <= 1
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {!isAvail
                                ? 'Checked Out'
                                : book.availableCopies <= 1
                                ? 'Last Copy Left'
                                : 'Available Now'}
                            </span>
                            <span className="font-mono text-stone-600 dark:text-slate-300">
                              {book.availableCopies} of {book.totalCopies}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-slate-800/80 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                !isAvail
                                  ? 'bg-rose-500'
                                  : book.availableCopies <= 1
                                  ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                                  : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQrBook(book)}
                            aria-label={`View QR code for ${book.title}`}
                            title="View unique QR code"
                            className="liquid-option p-2 rounded-xl shrink-0 cursor-pointer"
                          >
                            <QrCode className="w-4 h-4 text-indigo-700 dark:text-sky-300" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailBook(book)}
                            className="liquid-option px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            disabled={!isAvail || monthlyLimitReached}
                            onClick={() => setIssueBook(book)}
                            className={`flex-1 px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap transition-all ${
                              !isAvail || monthlyLimitReached
                                ? 'bg-stone-200/80 dark:bg-slate-800/80 text-stone-500 dark:text-slate-500 cursor-not-allowed'
                                : 'liquid-cta cursor-pointer'
                            }`}
                          >
                            {!isAvail
                              ? 'Out of Stock'
                              : monthlyLimitReached
                              ? 'Monthly Limit (10/10)'
                              : 'Issue Book'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: UPCOMING NEXT MONTH BOOKS */}
        {activeView === 'upcoming' && (
          <UpcomingBooksView
            reservedIds={reservedUpcomingIds}
            onToggleReserve={handleToggleUpcomingReserve}
            onBrowseCatalog={() => setActiveView('catalog')}
          />
        )}

        {/* VIEW 3: DIGITAL BORROWING CARD & MY LOANS */}
        {activeView === 'card' && (
          <BorrowingCardView
            user={user}
            studentCard={studentCard}
            loans={userLoans}
            monthlyIssuedCount={monthlyIssuedCount}
            onSignIn={handleSignIn}
            onEditCard={() => setCardModalOpen(true)}
            onReturnLoan={(loan) => setReturnLoan(loan)}
            onPayFine={handlePayFine}
            onBrowseCatalog={() => setActiveView('catalog')}
          />
        )}

        {/* VIEW 3: REMINDER ALERTS */}
        {activeView === 'alerts' && (
          <AlertsPanel
            isSignedIn={Boolean(user)}
            loans={userLoans}
            reminders={reminders}
            onSignIn={handleSignIn}
            onReturnLoan={(loan) => setReturnLoan(loan)}
            onPayFine={handlePayFine}
          />
        )}

        {/* VIEW 4: LIBRARIAN DASHBOARD */}
        {activeView === 'librarian' && (
          <LibrarianDashboard
            user={user}
            isLibrarian={isLibrarian}
            books={books}
            allLoans={allLoans}
            librarians={librarians}
            scannerInitialBookId={scannerTargetBookId}
            onClearScannerInitialBook={() => setScannerTargetBookId(null)}
            onSignIn={handleSignIn}
            onReturnLoan={(loan) => setReturnLoan(loan)}
            onIssueBook={(book) => setIssueBook(book)}
            onOpenQrModal={(book) => setQrBook(book)}
            onOpenLabelSheet={(ids) => {
              setLabelSheetIds(ids);
              setLabelSheetOpen(true);
            }}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Quiet Liquid-Glass Footer */}
      <footer className="border-t border-white/60 dark:border-slate-700/40 bg-white/40 dark:bg-[#0B1120]/40 backdrop-blur-md py-6 mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-600 dark:text-slate-400">
          <p>Folio University Library · Automated Borrowing & Inventory Portal</p>
          <p>
            Monthly Limit: {MONTHLY_ISSUE_LIMIT} Books · Late Fine: ${DAILY_FINE_RATE.toFixed(2)}/day
          </p>
        </div>
      </footer>

      {/* Modals */}
      <BookDetailModal
        book={detailBook}
        monthlyLimitReached={monthlyLimitReached}
        onClose={() => setDetailBook(null)}
        onIssueClick={(book) => setIssueBook(book)}
        onViewQr={(book) => setQrBook(book)}
      />

      <BookQrModal
        book={qrBook}
        isLibrarian={isLibrarian}
        onClose={() => setQrBook(null)}
        onPrintLabel={(book) => {
          setLabelSheetIds([book.id]);
          setLabelSheetOpen(true);
        }}
        onOpenScannerForBook={(book) => {
          setScannerTargetBookId(book.id);
          setActiveView('librarian');
        }}
        onNotify={showToast}
      />

      <QrLabelSheetModal
        isOpen={labelSheetOpen}
        books={books}
        initialSelectedIds={labelSheetIds}
        onClose={() => setLabelSheetOpen(false)}
      />

      <IssueBookModal
        book={issueBook}
        user={user}
        studentCard={studentCard}
        monthlyIssuedCount={monthlyIssuedCount}
        onClose={() => setIssueBook(null)}
        onSignIn={handleSignIn}
        onIssuedSuccess={(_loanId, bookTitle) => {
          showToast(`Issued "${bookTitle}". Your Digital Borrowing Card and shelf counts are updated.`);
        }}
      />

      <ReturnConfirmModal
        loan={returnLoan}
        onClose={() => setReturnLoan(null)}
        onReturnedSuccess={(bookTitle, fineAmount) => {
          showToast(
            fineAmount > 0
              ? `Returned "${bookTitle}". Shelf availability updated and ${formatCurrency(fineAmount)} late fine recorded.`
              : `Returned "${bookTitle}" on time. Shelf availability updated automatically.`
          );
        }}
      />

      <CardProfileModal
        isOpen={cardModalOpen}
        user={user}
        existingCard={studentCard}
        onClose={() => setCardModalOpen(false)}
        onSaved={() => showToast('Digital Borrowing Card details saved.')}
      />

      <ProfileHistoryModal
        isOpen={profileOpen}
        user={user}
        studentCard={studentCard}
        loans={userLoans}
        books={books}
        onClose={() => setProfileOpen(false)}
        onEditCard={() => setCardModalOpen(true)}
        onReturnLoan={(loan) => setReturnLoan(loan)}
        onIssueBookAgain={(book) => setIssueBook(book)}
        onPayFine={handlePayFine}
        onSignOut={handleSignOut}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="animate-folio-in fixed bottom-5 right-5 z-50 max-w-sm bg-stone-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-sm font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FolioLibraryApp />
    </ErrorBoundary>
  );
}
