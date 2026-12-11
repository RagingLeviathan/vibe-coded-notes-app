// Hardcover catalog search through the backend proxy (/api/hardcover).
// Hardcover rejects `_ilike`, so this uses their Typesense-backed `search` query.

const SEARCH_QUERY = `
  query SearchBooks($q: String!, $page: Int!, $perPage: Int!) {
    search(query: $q, query_type: "Book", per_page: $perPage, page: $page) {
      results
    }
  }
`;

const ADD_TO_MY_BOOKS_MUTATION = `
  mutation AddBookToLibrary($object: UserBookCreateInput!) {
    insert_user_book(object: $object) {
      id
      error
      user_book { id }
    }
  }
`;

export interface BookHit {
    id: string;
    title?: string;
    subtitle?: string;
    authors: string[];
    pages?: number;
    releaseYear?: number;
    releaseDate?: string;
    slug?: string;
    coverUrl?: string;
    rating?: number;
    ratingsCount?: number;
    genres: string[];
    series: string[];
}

export const safeCoverUrl = (url: unknown): string | undefined =>
    typeof url === 'string' && url.startsWith('https://') ? url : undefined;

export const searchBooks = async (q: string, page = 1, perPage = 25): Promise<{ hits: BookHit[]; total: number }> => {
    const res = await fetch('/api/hardcover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: SEARCH_QUERY, variables: { q, page, perPage }, operationName: 'SearchBooks' }),
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));

    const typesense = json.data && json.data.search && json.data.search.results;
    const rawHits: any[] = (typesense && typesense.hits) || [];
    return {
        hits: rawHits.map((h: any) => {
            const d = h.document || {};
            return {
                id: String(d.id),
                title: d.title,
                subtitle: d.subtitle,
                authors: d.author_names || [],
                pages: d.pages,
                releaseYear: d.release_year,
                slug: d.slug,
                coverUrl: safeCoverUrl(d.image?.url),
                rating: typeof d.rating === 'number' && Number.isFinite(d.rating) && d.rating > 0 ? d.rating : undefined,
                ratingsCount: typeof d.ratings_count === 'number' && Number.isFinite(d.ratings_count) && d.ratings_count >= 0 ? d.ratings_count : undefined,
                genres: Array.isArray(d.genres) ? d.genres.filter((genre: unknown): genre is string => typeof genre === 'string' && genre.length > 0) : [],
                series: Array.isArray(d.series_names) ? d.series_names.filter((name: unknown): name is string => typeof name === 'string' && name.length > 0) : [],
            };
        }),
        total: (typesense && typesense.found) || 0,
    };
};

export const addBookToMyBooks = async (bookId: number): Promise<void> => {
    if (!Number.isInteger(bookId) || bookId < 1) {
        throw new Error('Invalid Hardcover book ID');
    }

    const res = await fetch('/api/hardcover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            query: ADD_TO_MY_BOOKS_MUTATION,
            variables: { object: { book_id: bookId, status_id: 1 } },
            operationName: 'AddBookToLibrary',
        }),
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));
    const result = json.data?.insert_user_book;
    if (result?.error) throw new Error(`Hardcover: ${typeof result.error === 'string' ? result.error : JSON.stringify(result.error)}`);
    if (!result?.user_book?.id) throw new Error('Hardcover did not add the book to your library');
};

export const bookUrl = (slug?: string | null) => (slug ? `https://hardcover.app/books/${encodeURIComponent(slug)}` : null);

// Query string used to open the note editor pre-linked to a book
export const addNoteLink = (book: { id: string | number; title?: string; slug?: string }) => {
    const params = new URLSearchParams({ bookId: String(book.id), bookTitle: book.title || 'Untitled' });
    if (book.slug) params.set('bookSlug', book.slug);
    return `/?${params.toString()}`;
};
