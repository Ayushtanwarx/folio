import type { BookCategory, CoverTone } from '../types/library';

export interface UpcomingBook {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: BookCategory;
  expectedDay: number; // Day of next month (1..28)
  expectedCopies: number;
  shelfDestination: string;
  editionNote: string;
  description: string;
  coverUrl: string;
  coverTone: CoverTone;
  accentGradient: string;
}

export function getNextMonthInfo(baseDate: Date = new Date()): {
  label: string;
  shortLabel: string;
  year: number;
  monthIndex: number;
} {
  const next = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 1);
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  }).format(next);
  const shortLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric',
  }).format(next);
  return {
    label,
    shortLabel,
    year: next.getFullYear(),
    monthIndex: next.getMonth(),
  };
}

export function formatArrivalDate(expectedDay: number, baseDate: Date = new Date()): string {
  const { year, monthIndex } = getNextMonthInfo(baseDate);
  const arrival = new Date(year, monthIndex, expectedDay);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(arrival);
}

export const UPCOMING_BOOKS: UpcomingBook[] = [
  {
    id: 'upcoming_neural_frontier',
    title: 'The Neural Frontier: Trustworthy AI Systems',
    author: 'Dr. Kavita Sundaram',
    isbn: '978-0-262-05104-0',
    category: 'Computer Science',
    expectedDay: 4,
    expectedCopies: 8,
    shelfDestination: 'North Wing · CS-402',
    editionNote: '1st Hardcover Edition',
    description:
      'Explores mechanistic interpretability, formal safety verification, and governance architectures for deploying large-scale machine intelligence in public institutions.',
    coverUrl: '/src/assets/images/upcoming_cover_ai_ethics_1798139707394.jpg',
    coverTone: 'lapis',
    accentGradient: 'from-sky-500/20 via-indigo-500/10 to-transparent',
  },
  {
    id: 'upcoming_climate_engineering',
    title: 'Engineering & Climate Design: A Practical Guide',
    author: 'Sarah J. Morgan',
    isbn: '978-1-119-84219-7',
    category: 'Engineering',
    expectedDay: 9,
    expectedCopies: 6,
    shelfDestination: 'West Lab · EN-220',
    editionNote: '2027 Campus Edition',
    description:
      'Comprehensive guide to passive thermal grids, micro-solar architecture, low-carbon concrete mixes, and resilient urban water engineering.',
    coverUrl: '/src/assets/images/upcoming_cover_clean_energy_1798139707652.jpg',
    coverTone: 'forest',
    accentGradient: 'from-emerald-500/20 via-amber-500/10 to-transparent',
  },
  {
    id: 'upcoming_biotech_neuroscience',
    title: 'Biotechnology & Neuroscience Foundations',
    author: 'A. E. Chandler',
    isbn: '978-0-815-35190-5',
    category: 'Biology',
    expectedDay: 14,
    expectedCopies: 7,
    shelfDestination: 'Science Annex · BI-410',
    editionNote: 'Illustrated Lab Edition',
    description:
      'Bridges molecular gene editing with cortical circuit engineering, offering updated lab protocols for brain-computer interfaces and regenerative medicine.',
    coverUrl: '/src/assets/images/upcoming_cover_biotech_design_1798139708009.jpg',
    coverTone: 'burgundy',
    accentGradient: 'from-fuchsia-500/20 via-rose-500/10 to-transparent',
  },
  {
    id: 'upcoming_topological_physics',
    title: 'Topological Phases & Quantum Matter',
    author: 'Prof. Anders Bergstrom',
    isbn: '978-1-108-89104-2',
    category: 'Physics & Math',
    expectedDay: 18,
    expectedCopies: 4,
    shelfDestination: 'East Hall · PH-408',
    editionNote: 'Graduate Monograph',
    description:
      'Berry curvature, Chern insulators, Majorana fermions, and experimental pathways toward error-resilient topological quantum computing.',
    coverUrl: '',
    coverTone: 'lapis',
    accentGradient: 'from-indigo-500/20 via-cyan-500/10 to-transparent',
  },
  {
    id: 'upcoming_daylight_pavilion',
    title: 'Luminous Glass & Civic Pavilions',
    author: 'Helena Kowalski',
    isbn: '978-0-300-27108-9',
    category: 'Architecture',
    expectedDay: 22,
    expectedCopies: 5,
    shelfDestination: 'Atrium · AR-302',
    editionNote: 'Curated Monograph',
    description:
      'Case studies examining curved laminated glass, natural skylight calibration, and biophilic acoustics in modern university libraries and museums.',
    coverUrl: '',
    coverTone: 'ivory',
    accentGradient: 'from-amber-500/20 via-orange-500/10 to-transparent',
  },
  {
    id: 'upcoming_digital_trade',
    title: 'Algorithmic Markets & Global Trade',
    author: 'Dr. Tomás Herrera',
    isbn: '978-0-691-25204-9',
    category: 'Economics',
    expectedDay: 26,
    expectedCopies: 6,
    shelfDestination: 'South Stack · EC-501',
    editionNote: 'Revised Policy Edition',
    description:
      'Analyzes cross-border digital platforms, sovereign payment rails, automated pricing collusion, and equitable macroeconomic policy frameworks.',
    coverUrl: '',
    coverTone: 'ochre',
    accentGradient: 'from-amber-500/20 via-rose-500/10 to-transparent',
  },
  {
    id: 'upcoming_world_anthology',
    title: 'Voices of the Contemporary Archipelago',
    author: 'Edited by Mei-Hua Lin',
    isbn: '978-0-143-14021-4',
    category: 'Literature',
    expectedDay: 28,
    expectedCopies: 5,
    shelfDestination: 'Gallery Loft · LT-215',
    editionNote: 'Collector Anthology',
    description:
      'Bilingual essays, short fiction, and archival correspondence exploring migration, memory, and coastal ecology across contemporary world literature.',
    coverUrl: '',
    coverTone: 'slate',
    accentGradient: 'from-violet-500/20 via-sky-500/10 to-transparent',
  },
];
