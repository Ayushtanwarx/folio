import type { BookCategory } from '../types/library';

export interface LibraryWing {
  id: string;
  name: string;
  subtitle: string;
  floor: string;
  hours: string;
  ambiance: string;
  imageUrl: string;
  imageAlt: string;
  categories: BookCategory[];
  accentGradient: string;
}

export const LIBRARY_WINGS: LibraryWing[] = [
  {
    id: 'humanities',
    name: 'Humanities & Literature Gallery',
    subtitle: 'Arched oak corridor with emerald reading lamps and long-form study tables',
    floor: 'Floor 2 · East Wing',
    hours: '7:30 AM – 11:00 PM',
    ambiance: 'Silent Reading',
    imageUrl: '/src/assets/images/shelf_wing_literature_1798826428732.jpg',
    imageAlt: 'Sunlit university library humanities corridor with tall oak shelves and green banker lamps',
    categories: ['Literature', 'Economics'],
    accentGradient: 'from-amber-700/85 via-stone-900/60 to-transparent',
  },
  {
    id: 'computing',
    name: 'Computing & Engineering Stacks',
    subtitle: 'Bright clerestory wing stocked with systems, AI, and engineering manuals',
    floor: 'Floor 3 · North Atrium',
    hours: '8:00 AM – 10:00 PM',
    ambiance: 'Collaborative Tables',
    imageUrl: '/src/assets/images/shelf_wing_cs_ai_1798826428342.jpg',
    imageAlt: 'Modern light ash wood bookshelves in the university computer science and engineering wing',
    categories: ['Computer Science', 'Engineering'],
    accentGradient: 'from-indigo-950/88 via-slate-900/55 to-transparent',
  },
  {
    id: 'science',
    name: 'Physics & Math Mezzanine',
    subtitle: 'Double-height walnut shelving with rolling brass ladder and warm sconces',
    floor: 'Floor 1 · West Vault',
    hours: '8:00 AM – 9:30 PM',
    ambiance: 'Focused Carrels',
    imageUrl: '/src/assets/images/shelf_wing_science_1798826428251.jpg',
    imageAlt: 'Double-height walnut university physics and mathematics library stack with rolling brass ladder',
    categories: ['Physics & Math'],
    accentGradient: 'from-stone-950/88 via-amber-950/50 to-transparent',
  },
  {
    id: 'skylight',
    name: 'Architecture & Life Sciences',
    subtitle: 'Skylit travertine reference gallery housing folios and botanical archives',
    floor: 'Floor 2 · South Pavilion',
    hours: '8:30 AM – 9:00 PM',
    ambiance: 'Daylight Studio',
    imageUrl: '/src/assets/images/shelf_wing_architecture_1798826428032.jpg',
    imageAlt: 'Minimalist pale oak architecture and biology reference room with skylight and travertine reading ledge',
    categories: ['Architecture', 'Biology'],
    accentGradient: 'from-teal-950/85 via-slate-900/50 to-transparent',
  },
];

export interface StudyMood {
  id: string;
  label: string;
  headline: string;
  description: string;
  wingId: string;
  categories: BookCategory[];
}

export const STUDY_MOODS: StudyMood[] = [
  {
    id: 'focus',
    label: 'Deep Focus',
    headline: 'Long-form reading for quiet afternoons',
    description: 'Pair timeless literary criticism with foundational physics and mathematical theory inside our quietest wings.',
    wingId: 'humanities',
    categories: ['Literature', 'Physics & Math'],
  },
  {
    id: 'build',
    label: 'Build & Code',
    headline: 'Systems, algorithms, and applied engineering',
    description: 'Jump straight into practical references stocked in the sunlit North Atrium with instant shelf checkouts.',
    wingId: 'computing',
    categories: ['Computer Science', 'Engineering'],
  },
  {
    id: 'design',
    label: 'Design & Nature',
    headline: 'Spatial monographs and living systems',
    description: 'Browse architectural studies and biology collections curated beside the South Pavilion skylight ledge.',
    wingId: 'skylight',
    categories: ['Architecture', 'Biology'],
  },
  {
    id: 'foundations',
    label: 'Core Foundations',
    headline: 'Essential theory and economics staples',
    description: 'High-availability course texts ready for immediate pickup and semester project preparation.',
    wingId: 'science',
    categories: ['Economics', 'Physics & Math', 'Computer Science'],
  },
];
