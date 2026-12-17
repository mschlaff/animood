// Genres you can filter by or hide. Names match what both data sources return (MAL and AniList spell a few differently).
export const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi', 'Slice of Life', 'Mystery', 'Supernatural', 'Sports', 'Music', 'Psychological', 'Mecha', 'Horror', 'Thriller', 'Gore', 'Ecchi'];
const SAME = { suspense: 'thriller', 'sci fi': 'sci-fi', scifi: 'sci-fi' };
const norm = (g) => {
  const k = String(g).toLowerCase().trim();
  return SAME[k] ?? k;
};

export const hasGenre = (anime, genre) => (anime.genres ?? []).some((g) => norm(g) === norm(genre));

/** Keep shows that have the wanted genre (if any is chosen) and none of the avoided ones. */
export function applyGenres(items, want, avoid = []) {
  return items.filter((a) => (!want || hasGenre(a, want)) && !avoid.some((g) => hasGenre(a, g)));
}
