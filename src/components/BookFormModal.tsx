import React, { useEffect, useState } from 'react';
import { X, AlertCircle, Save } from 'lucide-react';
import { saveBookInventory } from '../lib/libraryService';
import {
  BOOK_CATEGORIES,
  COVER_TONES,
  VALIDATION_RULES,
  type Book,
  type BookCategory,
  type CoverTone,
} from '../types/library';

interface BookFormModalProps {
  isOpen: boolean;
  editingBook: Book | null;
  onClose: () => void;
  onSaved: (title: string) => void;
}

export function BookFormModal({
  isOpen,
  editingBook,
  onClose,
  onSaved,
}: BookFormModalProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState<BookCategory>('Computer Science');
  const [shelfLocation, setShelfLocation] = useState('');
  const [publishedYear, setPublishedYear] = useState(2025);
  const [totalCopies, setTotalCopies] = useState(5);
  const [availableCopies, setAvailableCopies] = useState(5);
  const [coverTone, setCoverTone] = useState<CoverTone>('lapis');
  const [coverUrl, setCoverUrl] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (editingBook) {
        setTitle(editingBook.title);
        setAuthor(editingBook.author);
        setIsbn(editingBook.isbn);
        setCategory(editingBook.category);
        setShelfLocation(editingBook.shelfLocation);
        setPublishedYear(editingBook.publishedYear);
        setTotalCopies(editingBook.totalCopies);
        setAvailableCopies(editingBook.availableCopies);
        setCoverTone(editingBook.coverTone);
        setCoverUrl(editingBook.coverUrl || '');
        setDescription(editingBook.description || '');
      } else {
        setTitle('');
        setAuthor('');
        setIsbn('978-0-262-');
        setCategory('Computer Science');
        setShelfLocation('North Wing · A-10');
        setPublishedYear(2025);
        setTotalCopies(5);
        setAvailableCopies(5);
        setCoverTone('lapis');
        setCoverUrl('');
        setDescription('');
      }
      setErrorMsg(null);
    }
  }, [isOpen, editingBook]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanAuthor = author.trim();
    const cleanIsbn = isbn.trim();
    const cleanShelf = shelfLocation.trim();

    if (!cleanTitle || cleanTitle.length > VALIDATION_RULES.maxTitle) {
      setErrorMsg('Title is required (max 160 characters).');
      return;
    }
    if (!cleanAuthor || cleanAuthor.length > VALIDATION_RULES.maxAuthor) {
      setErrorMsg('Author is required (max 120 characters).');
      return;
    }
    if (
      cleanIsbn.length < 5 ||
      cleanIsbn.length > VALIDATION_RULES.maxIsbn ||
      !VALIDATION_RULES.isbnPattern.test(cleanIsbn)
    ) {
      setErrorMsg('ISBN must be 5–32 alphanumeric/hyphen characters.');
      return;
    }
    if (!cleanShelf || cleanShelf.length > VALIDATION_RULES.maxShelf) {
      setErrorMsg('Shelf location is required (max 40 characters).');
      return;
    }
    if (availableCopies > totalCopies || totalCopies < 1) {
      setErrorMsg('Available copies cannot exceed total copies (min 1 total).');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await saveBookInventory({
        id: editingBook?.id,
        title: cleanTitle,
        author: cleanAuthor,
        isbn: cleanIsbn,
        category,
        shelfLocation: cleanShelf,
        publishedYear: Number(publishedYear),
        totalCopies: Number(totalCopies),
        availableCopies: Number(availableCopies),
        description: description.trim().slice(0, VALIDATION_RULES.maxDescription),
        coverUrl: coverUrl.trim().slice(0, 300),
        coverTone,
      });
      onSaved(cleanTitle);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save book.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-form-title"
    >
      <div className="animate-folio-modal w-full max-w-2xl bg-white dark:bg-[#161B22] border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <h2
            id="book-form-title"
            className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100"
          >
            {editingBook ? 'Edit Catalog Volume' : 'Add New Volume to Inventory'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory dialog"
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 max-h-[82vh] overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Book Title
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Introduction to Distributed Systems"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Author(s)
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Dr. Elena Vance"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                ISBN
              </label>
              <input
                type="text"
                required
                maxLength={32}
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978-0-262-04681-4"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BookCategory)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {BOOK_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Shelf Location
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={shelfLocation}
                onChange={(e) => setShelfLocation(e.target.value)}
                placeholder="North Wing · CS-104"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Total Copies
              </label>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={totalCopies}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setTotalCopies(next);
                  if (!editingBook) {
                    setAvailableCopies(next);
                  }
                }}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Available Copies
              </label>
              <input
                type="number"
                min={0}
                max={totalCopies}
                required
                value={availableCopies}
                onChange={(e) => setAvailableCopies(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Published Year
              </label>
              <input
                type="number"
                min={1800}
                max={2100}
                required
                value={publishedYear}
                onChange={(e) => setPublishedYear(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Cloth Binding Tone
              </label>
              <select
                value={coverTone}
                onChange={(e) => setCoverTone(e.target.value as CoverTone)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 capitalize"
              >
                {COVER_TONES.map((t) => (
                  <option key={t} value={t} className="capitalize">
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Editorial Description
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of topics, edition notes, or course relevance..."
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-stone-50 dark:bg-[#0D1117] border border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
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
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : editingBook ? 'Save Changes' : 'Add to Catalog'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
