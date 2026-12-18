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
  BookOpen,
  CheckCircle2,
  Database,
  LogIn,
  Moon,
  Search,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AlertsPanel } from './components/AlertsPanel';
import { BookDetailModal } from './components/BookDetailModal';
import { BorrowingCardView } from './components/BorrowingCardView';
import { CardProfileModal } from './components/CardProfileModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BookCoverVisual, FolioLogo } from './components/FolioLogo';
import { IssueBookModal } from './components/IssueBookModal';
import { LibrarianDashboard } from './components/LibrarianDashboard';
import { ProfileHistoryModal } from './components/ProfileHistoryModal';
import { ReturnConfirmModal } from './components/ReturnConfirmModal';
import {
  auth,
  BOOTSTRAPPED_LIBRARIAN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { STARTER_BOOKS } from './data/starterCatalog';
import { markLoanFinePaid, seedStarterCatalog } from './lib/libraryService';
import { computeLoanState, countMonthlyIssues, formatCurrency } from './lib/libraryUtils';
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

type ActiveView = 'catalog' | 'card' | 'alerts' | 'librarian';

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
  const [availableOnly, setAvailableOnly] = useState(false);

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
  const [issueBook, setIssueBook] = useState<Book | null>(null);
  const [returnLoan, setReturnLoan] = useState<Loan | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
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
  }, [books, searchQuery, selectedCategory, availableOnly]);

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
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] dark:bg-[#0D1117] text-stone-900 dark:text-stone-100 transition-colors duration-200">
      {/* Strict 3-Zone Single-Row Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#F8F7F4]/95 dark:bg-[#0D1117]/95 backdrop-blur-md border-b border-stone-200 dark:border-slate-800">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('catalog')}
            className="flex items-center gap-2.5 text-lg font-display font-semibold tracking-tight text-stone-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolioLogo className="w-7 h-7" />
            <span>Folio</span>
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'catalog', label: 'Catalog' },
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
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === nav.id
                    ? 'border-indigo-600 dark:border-indigo-400 text-stone-900 dark:text-white'
                    : 'border-transparent text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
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
              className="p-2 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#161B22] text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Open profile and issued books history"
                title="Profile & Issued History"
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#161B22] hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={studentCard?.studentName || user.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white text-[11px] font-semibold flex items-center justify-center">
                    {profileInitials || <UserIcon className="w-3.5 h-3.5" />}
                  </span>
                )}
                <span className="text-xs font-medium text-stone-800 dark:text-stone-100">
                  Profile
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Mobile Navigation Row (only below md, well within 15% mobile height cap) */}
        <div className="md:hidden border-t border-stone-200 dark:border-slate-800 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
          {(
            [
              { id: 'catalog', label: 'Catalog' },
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
              className={`py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === nav.id
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : 'text-stone-600 dark:text-slate-300'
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
            {/* Editorial Split Hero */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-6 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    University Central Library · Live Shelf Sync
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold text-stone-900 dark:text-white leading-[1.15] text-balance max-w-2xl">
                    Find, issue, and return academic volumes in real time.
                  </h1>
                  <p className="text-base text-stone-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    Search live shelf counts across campus wings, borrow with your Digital Borrowing Card, and track return deadlines without desk queues.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by title, author, ISBN, or shelf..."
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('card')}
                      className="px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      My Borrowing Card
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-stone-100 dark:bg-slate-900 min-h-[240px]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="University library reading room with oak tables and arched windows"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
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

            {/* Full-Width 4-Column Live Library Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-xs text-stone-500 dark:text-slate-400">Catalog Titles</p>
                <p className="font-mono text-2xl font-semibold text-stone-900 dark:text-stone-100 mt-1">
                  {books.length}
                </p>
              </div>
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-xs text-stone-500 dark:text-slate-400">Copies On Shelf</p>
                <p className="font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                  {totalAvailableCopies} / {totalCatalogCopies}
                </p>
              </div>
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-xs text-stone-500 dark:text-slate-400">Your Active Loans</p>
                <p className="font-mono text-2xl font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                  {activeUserLoans.length}
                </p>
              </div>
              <div className="bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-xl p-4">
                <p className="text-xs text-stone-500 dark:text-slate-400">Monthly Issuing Limit</p>
                <p
                  className={`font-mono text-2xl font-semibold mt-1 ${
                    monthlyLimitReached
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-stone-900 dark:text-stone-100'
                  }`}
                >
                  {user ? `${monthlyIssuedCount} / ${MONTHLY_ISSUE_LIMIT}` : `Max ${MONTHLY_ISSUE_LIMIT} / mo`}
                </p>
              </div>
            </section>

            {/* Filter Toolbar */}
            <section className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 flex-wrap">
                {['All', ...BOOK_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-stone-900 dark:bg-white text-white dark:text-slate-900 border-stone-900 dark:border-white'
                        : 'bg-white dark:bg-[#161B22] text-stone-600 dark:text-slate-300 border-stone-200 dark:border-slate-800 hover:border-stone-400 dark:hover:border-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setAvailableOnly((prev) => !prev)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  availableOnly
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-[#161B22] text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-800 hover:border-stone-400'
                }`}
              >
                {availableOnly ? 'Showing Available Only' : 'Available Only'}
              </button>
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
                      className="group bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <div className="flex gap-4">
                        <button
                          type="button"
                          onClick={() => setDetailBook(book)}
                          className="w-24 h-32 rounded-lg overflow-hidden border border-stone-200 dark:border-slate-700 shrink-0 text-left cursor-pointer"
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
                            <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                              {book.category} · {book.publishedYear}
                            </p>
                            <button
                              type="button"
                              onClick={() => setDetailBook(book)}
                              className="text-left cursor-pointer"
                            >
                              <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100 mt-1 leading-snug line-clamp-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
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

                      <div className="space-y-3 pt-3 border-t border-stone-100 dark:border-slate-800">
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span
                              className={`font-semibold ${
                                !isAvail
                                  ? 'text-red-600 dark:text-red-400'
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
                          <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                !isAvail
                                  ? 'bg-red-500'
                                  : book.availableCopies <= 1
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailBook(book)}
                            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            disabled={!isAvail || monthlyLimitReached}
                            onClick={() => setIssueBook(book)}
                            className="flex-1 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-stone-200 dark:disabled:bg-slate-800 disabled:text-stone-500 dark:disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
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

        {/* VIEW 2: DIGITAL BORROWING CARD & MY LOANS */}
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
            onSignIn={handleSignIn}
            onReturnLoan={(loan) => setReturnLoan(loan)}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-stone-200 dark:border-slate-800 py-6 mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500 dark:text-slate-400">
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
