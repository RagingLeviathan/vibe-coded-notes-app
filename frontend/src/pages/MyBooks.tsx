import React, { useState } from 'react';
import BookCard, { BookDetails } from '../components/BookCard';
import { addBookToMyBooks, safeCoverUrl, searchBooks } from '../services/hardcover';

interface HardcoverBook {
  id?: number | null;
  slug?: string | null;
  title?: string | null;
  subtitle?: string | null;
  pages?: number | null;
  release_date?: string | null;
  release_year?: number | null;
  rating?: number | null;
  ratings_count?: number | null;
  image?: { url?: string | null } | null;
  cached_image?: { url?: string | null } | null;
  contributions?: Array<{ contribution?: string | null; author?: { name?: string | null } | null }>;
  book_series?: Array<{ series?: { name?: string | null } | null }>;
  cached_tags?: { Genre?: Array<{ tag?: string | null }> } | null;
}

const present = (value: string | null | undefined): value is string => typeof value === 'string' && value.length > 0;

const toBookDetails = (book: HardcoverBook): BookDetails => ({
  id: book.id ?? undefined,
  slug: book.slug ?? undefined,
  title: book.title ?? undefined,
  subtitle: book.subtitle ?? undefined,
  pages: book.pages ?? undefined,
  releaseYear: book.release_year ?? undefined,
  releaseDate: book.release_date ?? undefined,
  coverUrl: safeCoverUrl(book.image?.url) || safeCoverUrl(book.cached_image?.url),
  rating: typeof book.rating === 'number' && Number.isFinite(book.rating) && book.rating > 0 ? book.rating : undefined,
  ratingsCount: typeof book.ratings_count === 'number' && Number.isFinite(book.ratings_count) && book.ratings_count >= 0 ? book.ratings_count : undefined,
  authors: (book.contributions || []).filter(c => !c.contribution || c.contribution.toLowerCase() === 'author').map(c => c.author?.name).filter(present),
  series: (book.book_series || []).map(s => s.series?.name).filter(present),
  genres: (book.cached_tags?.Genre || []).map(g => g.tag).filter(present),
});

const payload = {
  query: `query MyQuery {
    user_books(where: { user_id: { _eq: 55380 } }, distinct_on: book_id, limit: 5, offset: 0) {
      book {
        id slug title subtitle pages release_date release_year rating ratings_count cached_tags cached_image
        image { url }
        contributions { contribution author { name } }
        book_series { series { name } }
      }
    }
  }`,
  operationName: 'MyQuery',
};

const MyBooks: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [books, setBooks] = useState<BookDetails[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<BookDetails[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [addingBookId, setAddingBookId] = useState<string | null>(null);
  const [addedBookIds, setAddedBookIds] = useState<string[]>([]);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  const fetchMyBooks = async () => {
    setLoading(true);
    setError(null);
    setBooks([]);
    try {
      const res = await fetch('/api/hardcover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      const json = await res.json();
      if (json.errors) {
        throw new Error(JSON.stringify(json.errors));
      }
      if (!Array.isArray(json.data?.user_books)) throw new Error('Invalid response from Hardcover');
      setBooks(json.data.user_books.map((item: { book: HardcoverBook | null }) => toBookDetails(item.book || {})));
    } catch (err: any) {
      setError(err && err.message ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const searchForBooks = async (event: React.FormEvent) => {
    event.preventDefault();
    const query = searchTerm.trim();
    if (!query) return;

    setSearchLoading(true);
    setSearchError(null);
    setAddSuccess(null);
    setSearchResults([]);
    setHasSearched(false);
    try {
      const { hits } = await searchBooks(query, 1, 25);
      setSearchResults(hits);
      setHasSearched(true);
    } catch (err: any) {
      setSearchError(err && err.message ? err.message : String(err));
    } finally {
      setSearchLoading(false);
    }
  };

  const addToMyBooks = async (book: BookDetails) => {
    if (book.id == null) return;
    const bookId = String(book.id);
    setAddingBookId(bookId);
    setSearchError(null);
    setAddSuccess(null);
    try {
      await addBookToMyBooks(Number(book.id));
      setAddedBookIds((current) => current.includes(bookId) ? current : [...current, bookId]);
      setAddSuccess(`${book.title || 'Book'} added to your Hardcover library.`);
    } catch (err: any) {
      setSearchError(err && err.message ? err.message : String(err));
    } finally {
      setAddingBookId(null);
    }
  };

  return (
    <div className="mx-auto p-4 max-w-4xl">
      <h1 className="text-3xl font-bold mb-4 text-blue-700 dark:text-blue-300">My Books</h1>

      <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">Search Hardcover's catalog and add a book to your library, or fetch your existing books.</p>

      <form onSubmit={searchForBooks} className="mb-4 flex space-x-2">
        <input
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Search Hardcover by title, author or series"
          className="flex-1 p-2 rounded border dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100"
        />
        <button type="submit" disabled={searchLoading || searchTerm.trim() === ''} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-60">
          {searchLoading ? 'Searching…' : 'Search'}
        </button>
      </form>

      {searchError && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-700 text-sm text-red-800 dark:text-red-200 rounded" role="alert">
          <strong>Error:</strong> {searchError}
        </div>
      )}
      {addSuccess && <p className="mb-4 text-sm text-green-700 dark:text-green-300" role="status">{addSuccess}</p>}

      {hasSearched && searchResults.length === 0 && !searchError && (
        <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">No books found for that search.</p>
      )}

      {searchResults.length > 0 && (
        <div className="mb-6">
          <h2 className="text-lg font-semibold mb-2">Search results</h2>
          <ul className="space-y-3">
            {searchResults.map((book) => {
              const bookId = book.id == null ? '' : String(book.id);
              const inMyBooks = books.some((libraryBook) => String(libraryBook.id) === bookId) || addedBookIds.includes(bookId);
              return (
                <BookCard
                  key={bookId}
                  book={book}
                  onAddToMyBooks={addToMyBooks}
                  addingToMyBooks={addingBookId === bookId}
                  inMyBooks={inMyBooks}
                />
              );
            })}
          </ul>
        </div>
      )}

      <div className="mb-4">
        <button onClick={fetchMyBooks} disabled={loading} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-60">{loading ? 'Loading…' : 'Fetch my books'}</button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900 border border-red-200 dark:border-red-700 text-sm text-red-800 dark:text-red-200 rounded">
          <strong>Error:</strong> {error}
        </div>
      )}

      {books.length > 0 ? (
        <div>
          <h2 className="text-lg font-semibold mb-2">Results</h2>
          <ul className="space-y-3">
            {books.map((b, i) => (
              <BookCard key={b.id ?? i} book={b} />
            ))}
          </ul>
        </div>
      ) : (
        <div className="text-sm text-gray-500">No books loaded. Click "Fetch my books" to run the query.</div>
      )}
    </div>
  );
};

export default MyBooks;
