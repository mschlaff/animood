<img src="src/assets/mascot.webp" alt="animood mascot" align="right" width="170">

# animood

**Discover anime by how you feel, not just by genre.**

### [▶ Launch animood in your browser](https://mschlaff.github.io/animood/)

No install or account needed. It works on desktop and phone: open https://mschlaff.github.io/animood/ and tap a mood.

[![Deploy to GitHub Pages](https://github.com/mschlaff/animood/actions/workflows/deploy.yml/badge.svg)](https://github.com/mschlaff/animood/actions/workflows/deploy.yml)

Most anime sites organize around categories. People actually choose what to watch by mood: something slow on a tired Sunday, something that earns a cry after a hard week. animood puts that feeling first. Tell it how your heart is (tap a mood or describe it in your own words) and it recommends anime that fit, then lets you keep a watchlist, journal how each show made you feel, and look back on a mood timeline.

Anime data comes from [MyAnimeList](https://myanimelist.net) through [Tenrai](https://tenrai.org) (a Jikan v4-compatible API), with automatic fallback to [AniList](https://anilist.co). The original public Jikan API (api.jikan.moe) was discontinued on 1 October 2026.

## Features

- **Mood check-in**: the home screen is just one question, "How's your heart feeling today?". Answer it and the check-in floats up to make room for your picks, sorting and filters. Pick a mood chip or type something like "tired and a bit lonely" and animood reads the mood(s) out of it.
- **Mood-based recommendations**: each mood maps to MyAnimeList genres and themes (e.g. *Cozy* → Iyashikei / Slice of Life + Comedy) and returns highly rated matches. "Show different ones" pages through more results. If a strict genre combination comes back empty, the search loosens step by step (single genres, then without exclusions) and then tries the other data source, so a mood never comes up blank. Music videos are never recommended: anything labelled as a music video, or whose description mentions "music video", is filtered out.
- **Title search**: the magnifier in the top bar finds any show by its English or Japanese title, as you type. Every season, movie and special is listed. Searches live in the URL (`#/search?q=mushishi`), so they can be shared.
- **Discovery toggle**: *Popular* (crowd favorites, sorted by audience size), *Hidden gem* (well rated, roughly 6K–80K fans) and *Truly niche* (roughly 300–8K fans). AniList leads for gems and niche picks because it can filter by audience size on the server. Each card shows its fan count, and the choice is remembered in the browser.
- **Learns your taste**: every pick has *Fits me* and *Not for me* buttons (also on the details page). A "Not for me" hides the show right away, with an Undo, and also hides every other season, movie and special of the same series (matched by title, so "Gintama Season 4" removes all other Gintama entries). After two ratings animood re-ranks future picks by the genres you like, weighting ratings made in the same mood more heavily, and tags boosted picks with why ("Because you like Iyashikei"). A "Tuned to you" chip shows how many ratings it has and what you lean toward, and Reset taste clears it. Shows you've already marked "Fits me" drop below fresh picks. Ratings stay in your browser.
- **Anime details**: cover art, score, studio, synopsis, genres, and a "Feels like" row showing which moods the show suggests.
- **Watchlist / journal**: Watching, Completed and Plan to watch lists with episode progress, a "felt" mood, and a journal note per show.
- **Mood timeline**: a weekly strip plus a vertical timeline of check-ins and feelings logged against shows.
- **Genre filter and hidden genres**: filter the picks by a genre, or mark genres you never want to see (saved in your profile, with a reset there). Opening a show and coming back puts you on the same mood, page and list you left.
- **Themes**: Sora, Yoru, Mikan, Sakura, Midori, Ube and Cafe, chosen on your profile.
- **No account needed**: your watchlist and timeline are stored in your browser (`localStorage`).

- **Profile.** Tap your avatar in the top bar for a menu with Profile and Sign out. The Profile page lets you set a display name and avatar colour, change your password, connect MyAnimeList, sync, sign out and download your data. It works without an account too.
- **Smarter moods.** Each mood weighs themes, AniList tags, a few synopsis words and (for Nostalgic) a show's age, not just genres. Picks are re-ranked by how they *feel*, and cards say why ("Calm: Iyashikei").
- **Mood insights.** The Timeline summarises your week against last week, your streak, a 30-day mood mix, and which genres you like under each mood.
- **Mood quiz.** `#/quiz`: a floaty landing page, then a few pages of first seasons and first movies to tap. You get one of 56 blended "auras" (like Midnight Pond Spirit), a mood mix, a weather and a snack, show suggestions, and a story-sized card to save or share.
- **Where to watch.** The details page lists streaming links (from MyAnimeList or AniList). Availability depends on your country.
- **Connect MyAnimeList.** Browsers can't read a MyAnimeList profile directly, so you import your list export (MyAnimeList's Export My List, a `.xml` or `.xml.gz` file). It is read on your device and never uploaded. Shows you've already seen are hidden from picks (plan-to-watch stays), and your high and low scores teach the taste model. **Add my list to Watchlist** fills your watchlist from the list: completed and planned shows go on those shelves, watching and on-hold shows go under Watching, and dropped shows are left out. It never changes shows already in your watchlist. Your list is stored only in your browser and **Disconnect** removes it.

- **Accounts and cloud save (optional).** Sign up or log in to keep your watchlist, journal, ratings and MyAnimeList link across devices. Data already on a device is merged into the account at login, and changes save automatically. Without an account everything stays in the browser. See [Accounts setup](#accounts-setup).

## Tech stack

- [Vite](https://vite.dev) + [React](https://react.dev) with [React Router](https://reactrouter.com) (hash routing, so it works on any static host)
- Plain CSS (no UI framework), [lucide-react](https://lucide.dev) icons
- Fonts: Baloo 2 (headings) and Quicksand (body) from Google Fonts

## Getting started

```bash
npm install
npm run dev      # start the dev server
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

Requires Node 20.19+ (or 22.12+) and an internet connection (the app calls the public Jikan API directly from the browser; no API key is needed).

## How it works

```
src/
  lib/
    api.js       data layer: Tenrai (Jikan v4 schema) -> AniList fallback, rate-limited queue, retries, cache
    moods.js     the eight moods, their genre mappings, free-text matching
    taste.js     learns genre preferences from ratings and re-ranks picks
    storage.js   localStorage-backed watchlist, mood-log and rating hooks
  components/ui.jsx   cloud bubbles, chips, anime cards, skeletons
  pages/              Home, Details, Watchlist, Timeline
```

- **Mood → genres.** Each mood in `src/lib/moods.js` lists genre-name sets. Genre names are resolved to MyAnimeList ids at runtime from Jikan's `/genres/anime` endpoint, so the mapping survives id changes. Tweak the sets there to change what a mood recommends.
- **Rate limits.** Jikan allows roughly 3 requests per second and 60 per minute. All requests go through one queue with spacing, automatic retry on `429`/`5xx`, and a session cache. The first mood search of a visit makes a few extra requests to load the genre lists, so it can take a second or two.
- **Free text.** Typed descriptions are matched against about 1,000 words and phrases (roughly 130 per mood) in `src/lib/moodWords.js` (word forms like "exhausted" match "exhaust", and negations like "not happy" are handled). If nothing matches, animood says so and shows well-loved picks instead.

## Deploying

The live site at https://mschlaff.github.io/animood/ is deployed automatically: every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds the app and publishes it to GitHub Pages in under a minute. You can also re-run it by hand from the repo's **Actions** tab.

The build uses relative asset paths (`base: './'`) and hash routing, so the contents of `dist/` can be hosted on GitHub Pages, Netlify, Cloudflare Pages, or any static host without extra configuration.

## Tests

```bash
pip install playwright && playwright install chromium
npm test            # unit tests (node) + end-to-end tests (Playwright) against a build with a fake Supabase
npm test -- mal     # only tests whose file name contains "mal"
```

The anime APIs and Supabase are mocked, so the tests need no network or keys. GitHub Actions runs them before every deploy; a failing test stops the deploy.

## Accounts setup

Accounts use [Supabase](https://supabase.com) (free tier). The login button only appears once the site is built with a project configured.

1. Create a Supabase project. In **SQL editor**, run [`supabase/schema.sql`](supabase/schema.sql). It creates one table and row level security, so people can only read and write their own rows.
2. In **Authentication → URL configuration**, set the Site URL to `https://mschlaff.github.io/animood/`. Add the same URL under **Redirect URLs**; password reset and email confirmation links return there.
3. In your GitHub repo go to **Settings → Secrets and variables → Actions → Variables** and add `VITE_SUPABASE_URL` (Project URL) and `VITE_SUPABASE_ANON_KEY` (the `anon` public key). The anon key is designed to be public; never use the `service_role` key.
4. Re-run the **Deploy to GitHub Pages** workflow.

The SQL file also defines `delete_my_account()`, which powers **Delete account** on the Profile page. If you set the project up earlier, run `supabase/schema.sql` again (it is safe to re-run).

For local dev put the same two values in `.env.local`.

## Limitations

- Jikan is read-only, so animood does not sync with your MyAnimeList account; the watchlist is local to the browser you use.
- Jikan occasionally returns errors when MyAnimeList is slow or down; the app shows a friendly retry message.
- Recommendations come from genre/theme heuristics plus the simple taste model above (genre preferences, not a deep personalised model). Ratings live only in the browser you use.

## Roadmap

- Update Supabase to handle forgotten passwords.

## Credits

Anime metadata and images © MyAnimeList and their respective rights holders, served through the unofficial [Jikan API](https://jikan.moe). animood is not affiliated with MyAnimeList.
