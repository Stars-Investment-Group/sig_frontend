# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Vite dev server (client/ as root) — http://localhost:5173
npm run build      # Production bundle to dist/public
npm run preview    # Serve the built bundle
npx tsc --noEmit   # Typecheck (no script alias exists)
```

There is **no test runner and no linter** configured — don't claim tests pass; verify UI changes in the browser.

`npx tsc --noEmit` is **clean** since the dead-code removal of 2026-09-30. Keep it that way: any error it reports now is one you introduced.

## Architecture

**The app runs on static mock data by default, and reads the real backend when `VITE_USE_API=true`.** The React SPA is still the whole product — there is no server in this repo — but since 2026-10-15 a live NestJS API can supply the figures, with the mocks as the floor. See **The API layer** below. Without that flag no network call is made at all, so the static mode stays strictly offline.

- Vite `root` is `client/`, so `client/index.html` → `client/src/main.tsx` is the entry. Aliases: `@/` → `client/src/`, `@shared/` → `shared/`, `@assets/` → `attached_assets/`. Always import via aliases, never relative `../..` paths.
- `client/src/App.tsx` is the router (wouter `<Switch>`): every page is `lazy()`-loaded and wrapped in `AppLayout`. Adding a page means adding both the lazy import and the `<Route>`.
- **The country file is a tab container**, not a page: `/countries/:code/:tab` (three `<Route>`s, all rendering `CountriesPage`, which canonicalises the URL). The tab list lives in `client/src/components/country/tabs.ts` — that registry is the single source of truth for the tab bar, the routing and the default slug, so adding or renaming a tab is a one-line change. Each tab component is itself `lazy()`-loaded, so the six tabs are six separate chunks.
- `/themes` is the Themes Explorer (module 11, specified 2026-10-01). A theme is a **cross-cutting** grouping of indicators, countries and signals. The open theme lives in `?code=`, so the drill-down is shareable. Its data layer is `client/src/data/themes.ts`: country scope is a **predicate** over `STATIC_COUNTRIES`, not a frozen list, and signals are **computed** from real series and regimes — never write a signal by hand, it would show an alert nothing justifies. A theme's score comes from its own indicators and is `null` (shown as "Non noté") when none are in the catalogue yet; don't substitute the perimeter's average, which doesn't depend on the theme.
- `/compare` is the multi-country comparison (P3). Its selection lives in `?codes=CIV,SEN,USA`, so the URL *is* the saved comparison — don't move that into component state. It has **no sidebar entry on purpose**: `SIG Tracker Menu Bar.pdf` governs navigation and doesn't list one; the page is reached from the country file's *Comparer* button and from global search.
- `/rating`, `/qualitative`, `/quantitative` and `/trends` are **redirects** to the matching country tab. Their old page components (`pages/Rating.tsx`, `pages/QualitativeAnalysis.tsx`, `pages/QuantitativeAnalysis.tsx`, `pages/Trends.tsx`) are no longer rendered and are on the deletion list.
- `client/src/components/layout/AppLayout.tsx` owns the persistent sidebar + header and is the de-facto source of truth for which routes are *reachable by users*. `/quantitative`, `/qualitative`, `/rating` and `/trends` are registered but not linked — they are redirects. `/overview` was **deleted on 2026-10-09**: it was an unlinked, thinner duplicate of `/` whose numbers disagreed with it.
- Page components live in **two** places since the 2026-10-09 cleanup: the dashboard set in `client/src/components/dashboard/` (`IndicatorsPage`, `MarketsPage`, `PolicyTrackerPage`, `CalendarPage`, `AlertsPage`, `WatchlistPage`, `ReportsPage`, `ScreenerPage`, `SettingsPage`, `RegimesPage`, `ThemesPage`, `ComparePage`, plus `RegionsPage`/`CountriesPage`/`DataExplorerPage`) and the six country tabs in `client/src/components/country/`. `client/src/pages/` holds only `GlobalOverview` (planche P1) and `not-found`, and `client/src/auth/` holds `LoginPage` plus the access layer (see **Who can see what**). Dashboard pages use **named** exports, hence the `.then(m => ({default: m.X}))` in the lazy imports.

### Data layer

All displayed data comes from these modules. They remain the **fallback** for every wired page, and the only source when `VITE_USE_API` is unset.

- `client/src/data/mockData.ts` — `STATIC_COUNTRIES` (**24**, including the full 8-member UEMOA), `STATIC_INDICATORS` (**24**, each carrying `family`, `block`, `shortName` and a polarity), `STATIC_OBSERVATIONS` (vintaged), `STATIC_REGIMES` (one per country — no exceptions, see the lookup rule below), `STATIC_RATINGS`, plus the accessors `getStaticHistory`, `getVintages`, `getRating`, `getRegime`. Typed against `shared/schema.ts`. Series are generated per country **and** per indicator (`seriesShape`): a shape shared across countries made diffusion and trend matrices identical everywhere, which read as data but was an artefact — don't reintroduce a common curve.
- `client/src/data/comparison.ts` — normalisation for the compare page. Two scales live side by side on purpose: the **z-score** of the detail table is relative to the current selection (removing a country legitimately moves everyone else), while the **0-100 score** of the heatmap is normalised over the whole universe with 10% padding, so the grid does not force an exact 0 and an exact 100 into every column. Both are **orientation-adjusted** so a positive score always means "better" even for inflation or risk where low is good. If you change one, fix the caption that describes it — a figure and its legend cannot disagree.
- `client/src/data/countryProfile.ts` — `getCountryProfile(code)` assembles the consolidated per-country view (KPIs, regime lines, growth path, forecast table, peers, house view) from the typed sources. **Every country tab consumes this and nothing else**, so the country selector actually drives the whole page. It takes a second argument, `ProfileSources` (regime, rating, history), whose static implementation `STATIC_SOURCES` is the default — **this is the seam**, and `client/src/api/countrySources.ts` is the API-backed implementation. It is a parameter and not a module-level store on purpose: this function is called *inside loops* by the screener, the watchlist, Themes and Settings, and a store that only the country file filled would leave those pages reading something else than it. Keep derivations here rather than inside tab components. The function **throws** on an unknown code — it used to `?? STATIC_COUNTRIES[0]`, rendering the first country's figures under the requested country's flag.
- `client/src/data/mockDashboard.ts` — the remaining per-widget fixtures. **Shrinking by design**: anything expressible from `mockData` is derived there instead (`topMovers`, `regionBlocks`, `countryWatchRows` now are). Eleven dead fixtures and eight orphaned interfaces went on 2026-10-09; several carried country figures that contradicted the profiles. Before adding a fixture with a country number in it, check whether `getCountryProfile` already answers.
- `client/src/data/watchlist.ts` and `client/src/data/alerts.ts` — the two user-facing lists. Only **membership** is fixture; every displayed figure is read from the profile. `alerts.ts` also holds the shared read-state (`useAlerts`, `markAllAlertsRead`) because the header bell counts unread — it used to show a hard-coded `3` that never moved.
- `client/src/data/markets.ts`, `client/src/data/policy.ts`, `client/src/data/reports.ts` — the fixtures of Marchés, Tracker de Politique and Rapports, moved out of the page components on 2026-11-13 so the injector and the page read one source. See **Fixtures belong in `data/`** below.
- `client/src/data/calendar.ts` — the **one** event list. It carried a contradiction: twelve entries lived inside `CalendarPage` and six hand-written ones in `mockDashboard`, and the two overlapped without agreeing — the home card announced the FOMC on 28 July while the calendar put it on 2 September, both visible at once. `CALENDAR_EVENTS` is now the single source; the home card shows its first six rows. Both consumers go through `useCalendarEvents()` (`client/src/api/calendar.ts`), so they cannot diverge again, on the API or on the fallback. The date, time, title and importance are editorial; the **previous value is an observation**, resolved through `series` from `getStaticHistory`, so a figure on the calendar cannot disagree with the rest of the app.
- `shared/schema.ts` is the **type contract for the 10 backend modules** — plain TypeScript, no Drizzle: `Country`, `MacroIndicator`, `MacroObservation` (carries `vintageDate` / `releaseDate` / `isForecast`), `MacroRegime`, `CountryRating` with its 7 `PillarKey` pillars, `EconomicEvent`, `EconomicAlert`. No database is connected. Keep mock data conforming to these types so the eventual API swap is mechanical.
- `client/src/data/world-110m.json` — Natural Earth 110m TopoJSON, vendored from `world-atlas@2.0.2` (public domain) so the map needs no network. See **Maps** under Conventions.

- **Never `?? LIST[0]` on a lookup by key.** `getRating` fell back to `STATIC_REGIMES[0]` for a country with no regime, so eight newly added countries silently inherited the United States' rating and six of them scored an identical 67/100. Nothing appeared in the console and the typecheck was clean. `getRegime(code)` now throws. A blank page beats a borrowed figure.

### The API layer (added 2026-10-15)

`client/src/api/` is the HTTP client, written against the live NestJS backend and verified against a running server. Nothing here is speculative: every envelope and field name below was confirmed by calling the route.

```bash
npm run check:api        # probes 27 routes, reports shape mismatches and empty tables
CHECK_TIMEOUT_MS=120000 npm run check:api    # when the database is cold
npm run seed:neon        # injects the static dataset into the backend's database (modules 1-14)
```

- `client.ts` — `apiFetch`, the base URL from `VITE_API_URL` (default `http://localhost:3000`), the Bearer header, and the edge converters (`toNumber`, `toDate`, `toPeriod`, `toIsoDay`). It deliberately does **not** send `credentials: "include"`: the backend answers `Access-Control-Allow-Origin: *` together with `credentials: true`, a combination browsers reject. The abort timeout is 30 s (`VITE_API_TIMEOUT_MS`) — generous on purpose, because the fallback is already on screen, so a long timeout delays nothing and lets a sleeping database wake up. A suspended Neon endpoint takes ~28 s to answer.
- `types.ts` — the wire types mirroring `prisma/schema.prisma`. `WireDecimal = string`.
- `macro.ts` (modules 1–4), `analytics.ts` (modules 5–9) — the adapters. They also hold the derivations the database does not store: risk/inflation/growth *levels* from scores, and `previousValue` / `change` / `changeDirection` over a sorted series.
- `useApiData.ts` — **the contract for every wired page.** The fallback is the *floor*, not an alternative: during loading, on a network error, on a 404, or when `VITE_USE_API` is unset, the page shows its static data. A page therefore cannot empty itself because a route is slow. `sourceAttr(fromApi)` puts `data-source="api" | "mock"` on the container — invisible on screen, but a page that says nothing lets you believe it reads the API when it is serving its fallback. Assert on it rather than trusting a green render.
- `overview.ts` (P1 KPI strip, Top Movers), `regimes.ts` (module 4), `calendar.ts` (module 9), `countrySources.ts` (the country file), `universeSources.ts` (the four pages that iterate countries), `explorer.ts` (Data Explorer), `indicatorSeries.ts` (the indicator matrix and the compare page), `regions.ts` (module 8 **and** the `/regions` page), `markets.ts` / `policy.ts` / `reports.ts` (modules 12–14), `auth.ts` (the session) — the per-feature hooks.
- `explorer.ts` is the only consumer of the **vintage** dimension: `/macro-data/:c/:i` gives the series at its final vintage, `/macro-data/:c/:i/vintages` all the revisions. Both return the same 26 raw rows over 12 periods, so the second is read *without* `toObservations`' reduction — the stack of vintages is precisely what that page shows. Its "3M / 6M / 1Y ago" columns are not earlier periods, they are earlier **states of knowledge** of the same period.

**Division of labour.** The API owns the figures it stores; the fixture owns everything the schema has no column for. `global_kpis` has no sparkline, no icon, no subtitle; `/global-kpi/movers` has no regime momentum; `events` has no "previous value" and no zone label ("UEMOA", "Zone euro" are not country names). Merging keeps the mockup intact. Where a merge reformats a number, derive the precision from the fixture string — `toFixed(1)` on a rate displayed as `4.25` would silently change the layout.

**Traps confirmed against the server** — each of these produced a wrong screen with a clean typecheck:

- **No route deduplicates vintages.** `/macro-data/:country/:indicator` sorts by period then `vintageDate desc` but does not reduce; `/macro-data?country=` returns the table as is. July 2026 exists at vintages 2026-04, 2026-01 and 2025-07, so taking the last row of the sort returned the *oldest* estimate — the Ivorian file announced 6.2% growth where the current value is 5.6%. `toObservations` now reduces to the final vintage. Revision history needs all vintages and goes through `fetchVintages`, which returns raw rows.
- **Scores: the database stores on 100, the front contract reads on 10.** One scale per side, divided once in the adapter. Getting this wrong shows `650` on a `/100` gauge.
- **The envelope is not uniform.** Most routes return a bare array; `/macro-data/:country/:indicator` wraps its series in `{ countryCode, indicatorCode, series }`; `/country-screener` paginates under `{ data, pagination }`; `/global-kpi/movers` and `/heatmap` wrap under a named key. Unwrap per route, and never assume from a neighbour.
- `/country-rating/:country` exposes `pillars`, not `pillarScores` as the column is named. `/global-kpi/movers` names its fields `currentScore` and `previousScore`, not `overallScore`.
- `/global-kpi/movers` needs **two** rating reviews per country and silently skips a country with one. A country missing from the list is not a stable country — it is a country whose movement is unknown.
- `macro_regimes` has **no unique constraint**: two current regimes for one country are possible, which would show a country twice on the map and in the count. `useRegimes` keeps the first per country.
- `/calendar/events/upcoming` filters on today's date, so it is empty against the frozen mock calendar (events dated August–September 2026). Use `/calendar/events`.

**Fixed by the backend team, verified 2026-11-13** (both were blockers above; kept here because the fix is what to rely on):

- ~~**CORS.** `main.ts` now treats an unset value and `*` alike as "any origin".~~ **Reversed by `38514b3` on 2026-12-08, and the old advice is now actively harmful** (read from the committed source on 2026-12-11, not from a running server):
  - **`CORS_ORIGIN=*` now throws at startup** — `if (allowedOrigins.includes('*')) throw new Error('CORS_ORIGIN ne doit pas contenir *')`. The backend does not boot. Earlier notes told you to set it; do not.
  - **Unset outside production defaults to `http://localhost:3000` alone**, so a dev front on `:5173` is refused. `CORS_ORIGIN` must list `http://localhost:5173` explicitly. And the failure is silent in the worst way: the requests fail, `useApiData` falls back, and **all fourteen pages render full of fabricated figures while reporting `data-source="mock"`** — the exact trap the env-file section describes. After pulling this commit, check one `data-source` before believing a green render.
  - In production an unset `CORS_ORIGIN` throws, which is the right default.
  - **One constraint this lifts.** The origin list is now explicit, so `credentials: true` beside it is a combination browsers accept — unlike `*` with credentials. The `httpOnly` cookie for the refresh token, recorded below as impossible, **is now possible**. That is the one change here that improves the security story rather than tightening a screw.
- **The screener's N+1.** `country-screener` now does `Promise.all([macroData, ratings, regimes])` instead of ~145 sequential queries. `/country-screener` answers in seconds and no longer starves the pool. The front still goes through `getCountryProfile` — the page already computed its rows client-side, and re-pointing it is optional rather than urgent.

**Known backend blockers** (raised with that team, not fixable here):

- ~~**`GET /reports` answers 400 unconditionally.**~~ **Fixed in `38514b3`**: `create-report.dto.ts` now carries `@IsOptional() @IsString()` on `category`, `startDate` and `endDate`, so `forbidNonWhitelisted` no longer rejects a bare query. The DTO keeps its `Create` name. `useReports` calls the route already, so Rapports should light up by itself — **verify it on screen**, since this was read from the source and not from a running server. The original diagnosis, kept because it explains the shape of the bug: `findAll(@Query() filters: CreateReportDto)` binds the *creation* DTO to the query string, and that DTO declares `category`, `startDate`, `endDate` **with no `class-validator` decorator at all**. The global `ValidationPipe` runs `forbidNonWhitelisted`, and since the TS target materialises declared fields, it sees three non-whitelisted properties *even with an empty query string* — hence `["property category should not exist", …]` on a bare `/reports`. The fix is one line per field (`@IsOptional() @IsString()`), plus renaming the DTO, since a Create DTO is the wrong shape for query filters. `/reports/featured` and `/reports/categories` take no DTO and answer 200.
- ~~**The vintage migration is recorded but was never executed.**~~ **Executed on 2026-12-04** by the backend team, as `20261204171843_repair_economic_indicator_vintages` — the day after the punch list was published, and so far the only item of it that has moved. Verified against the live columns on 2026-12-07, not against `_prisma_migrations`, since the original fault was precisely a migration marked applied whose columns did not exist. `economic_indicators` now carries `vintage_date` (`DATE NOT NULL`, **no default**), `is_latest` (`BOOLEAN NOT NULL DEFAULT true`) and `last_seen_at`, and its unique key is now `(provider, dataset, series_code, period, vintage_date)` — so **a resync keeps the revision instead of overwriting the value**, which was the whole point. The back-fill is clean: 0 keys in more than one vintage, `is_latest` uniformly true, the dates tracking each load (2026-09-12 DBnomics, 2026-11-29 EDEN and the bulletins).

  Four consequences, and the first is destructive:

  - **Do not run `prisma migrate dev` in the local backend checkout.** The migration was applied to the shared database but **is not pushed to GitHub** (`origin/main` is still at `7ab355b`, 2026-12-01) and is absent from `prisma/migrations/`, and that checkout's `schema.prisma` declares none of the three fields on `EconomicIndicator`. Prisma would read that as drift and generate a migration **dropping the columns**, destroying the vintage dimension on a database another team shares. Wait for the push.
  - **The running backend does not expose the new fields.** Its generated client predates its own migration, so `/uemoa/indicators` returns `id, provider, dataset, seriesCode, seriesName, country, period, value, fetchedAt` and no `vintageDate` / `isLatest` — measured 2026-12-07. Reads are unaffected, since Prisma selects only the columns it knows, and the front needs no change yet. The day that client is regenerated, every hook over this table should filter on `isLatest`.
  - **Writes through that client now fail.** `createMany` omits `vintage_date`, which is `NOT NULL` with no default, so the insert is rejected outright — `Null constraint violation on the fields: (vintage_date)`. `injecte-eden.mjs` therefore writes in raw SQL and takes a `--millesime=`; see **The vintage is the source's state of knowledge** below.
  - **`macro_data` kept its vintage dimension throughout** and is untouched by this: the repair concerned `economic_indicators` only.
  - **The migration reached the repository in `38514b3`** (2026-12-08), together with the three fields on `EconomicIndicator` in `schema.prisma`. The destructive `migrate dev` risk above therefore ends **once the local checkout is on an updated `main`** — which it was not on 2026-12-11, being on `securite/profil-sans-role` with uncommitted files.
  - **`/uemoa/indicators` does not filter on `isLatest`, and this is the trap that will not show up for months.** Verified in the committed source on 2026-12-11: `findIndicators` builds its `where` from `country`, `dataset`, `provider` and `seriesCode` only, then orders by `seriesCode`, `period`, `vintageDate`. Today there is exactly one vintage per key, so nothing is wrong and nothing looks wrong. The first DBnomics resync that records a revision makes the route return **two rows for one period**, and the five measured cards would each pick one — silently, with no error and a clean typecheck. Either every hook over this table keeps a client-side reduction to the latest vintage (the shape `toObservations` already uses for `macro_data`), or the route filters by default. Nothing in `api/bceao.ts`, `api/taux.ts`, `api/prix.ts` or `api/finances.ts` reduces today, because it has never needed to.
- ~~**The rate limiter is set to 10 requests per minute per IP.**~~ **Fixed by the backend team on 2026-11-23** (commit `c3470dd`), and fixed the way it was asked: the global throttler went from `limit: 10` to **120/min**, was renamed `auth` → `default` (which is what makes the decorators below resolve), and `auth.controller.ts` gained per-route `@Throttle()` — **5/min** on `/auth/login` and `/auth/register`, **20/min** on `/auth/refresh`. Strict where brute force lives, generous on the read routes. At the measured page costs (home 5, country file 4, indicators 8, markets 3, calendar 1) that is roughly 24 page loads a minute, so it no longer bites during a normal browse. nginx's own `limit_req` zones sit far above it (`api_limit` 30 r/s, `auth_limit` 5 r/s) and are not the constraint.
  - **One thing the fix does not cover, and it only shows in production.** `@nestjs/throttler` keys on `req.ip`, and `deploy/nginx/conf.d/default.conf` proxies every request through nginx, forwarding the client address in `X-Forwarded-For` / `X-Real-IP`. Express only believes those headers when told to: `src/main.ts` never calls `app.set('trust proxy', …)`, so behind the OVH deployment `req.ip` is **nginx's address for everybody** and all users share a single 120/min bucket. Locally, where Node is reached directly, it cannot be reproduced. One line in `main.ts`. (nginx itself keys on `$binary_remote_addr`, so its zones are correctly per client.)
- ~~**`/regions/:code/heatmap` passes `code.toUpperCase()`**~~ — **fixed in `38514b3`**: the three occurrences now capitalise (`Africa`), with `UEMOA` kept uppercase, so the five regions should answer. `regions.ts` still derives its five pillar columns client-side and needs no change; re-pointing it is optional.
- ~~**`trust proxy` is never set.**~~ **Fixed in `38514b3`**: `main.ts` calls `app.getHttpAdapter().getInstance().set('trust proxy', 1)`. One hop, which is right for a single nginx, so the 120/min bucket is now per client rather than shared by everyone behind the proxy. This was the one blocker that could only ever have been seen in production.
- **`POST /macro-regime/calculate/:country` still carries neither `@Roles` nor `@Public`**, so any signed-in account can trigger a regime recomputation — and registration is open to anyone. The three `GET` routes of that controller are `@Public()`, which confirms what the access section says: the level-D lock is in the front and is not a security boundary.
- `/global-kpi/movers` truncates at ten (`movers.slice(0, 10)` in `global-kpi.service.ts:120`, hard-coded, no parameter), so there is still no way to read the rating of all 24 countries in one call.
- `/regions/:code/heatmap` passes `code.toUpperCase()` to the `where` (`regions.service.ts`, three occurrences) while the stored regions are capitalised — "Africa", "Europe". Only "UEMOA", already uppercase, matches, so the route 404s on **four regions out of five**. `/regions` lists five; this one serves one. `regions.ts` deliberately does not call it and derives the five pillar columns client-side instead.

**Fixed since, verified 2026-11-15:** the screener asked for `inflation_rate` where the catalogue has `cpi_inflation`, leaving the inflation column `null` for all 24 countries with no error. `country-screener.service.ts` now reads `cpi_inflation`.

**Redis is declared and unused.** `deploy/docker-compose.prod.yml` starts a
`redis:8-alpine` with its own volume, but nothing connects to it: on
`origin/main` at `38514b3`, `git grep -i redis` over `src/` returns **no line**,
and `package.json` carries no `redis`, `ioredis`, `cache-manager` or
`@nestjs/cache-manager` dependency. No `CacheModule`, no `cacheManager` in any
service. So response caching — the obvious answer to 0.5–0.8 s per round trip
from West Africa — is **backend work to build**, not a setting to switch on.
Saying "Redis is already in the stack" promises a lead time that does not
exist.

**The empty-array trap** — eight tables returned 0 rows on 2026-11-13 (`market_indices`, `sovereign_yields`, `market_conditions`, `market_hours`, `central_banks`, `policy_actions`, `global_policy_summary`, `reports`), and `npm run seed:neon` now fills them. The lesson outlives the fix: **`useApiData` does not protect against an empty array.** `[]` is `defined`, so it becomes the data with `fromApi: true` and the page renders blank. Every hook over a possibly-empty table must treat length 0 as an absence and return its fallback — `regions.ts`, `markets.ts`, `policy.ts` and `reports.ts` all do, and `markets.ts` does it **per block**, so one missing category does not empty the other two cards.
- `DATABASE_URL` needs `connect_timeout` raised (Prisma defaults to 5 s; opening a connection to Neon `us-east-2` from West Africa takes 8–28 s, and every route needing a new connection answers 400). The real question is the region: measured at 0.5–0.8 s per round trip, which is what makes the N+1 above fatal.
- There is **no bulk ratings route** — only `/country-rating/:country`. `rank`, `universe`, `changeSincePrior`, `outlook`, `watchStatus` and the pillar labels have no column and stay static.

**Three bulk shapes, chosen by what a page actually reads.** `/macro-data?country=X` gives one country's 624 observations (the country file); `/macro-data/latest` gives the last point of all 576 series (the four iterating pages); `/macro-data?indicator=X` gives one indicator across all 24 countries (the indicator matrix, the compare page's sparklines and normalised trends). The last one is what makes a 24-country matrix with real deltas and sparklines cost two to seven requests instead of twenty-four — `latest` alone would flatten every delta to zero and every sparkline to a point. `indicatorSeries.ts` fires those in batches of three: the backend's pool is narrow, and seven simultaneous calls starve it exactly as `/country-screener` does.

**Two kinds of sources.** `countrySources.ts` loads the full 624-observation history of **one** country for the country file; `universeSources.ts` loads only the last value of all 576 series (`/macro-data/latest`) plus the regimes, which is all the screener, the watchlist, Themes and Settings display — they iterate 24 countries and show no series. Two bulk requests instead of twenty-four.

The screener is wired through `getCountryProfile`, **not** through `/country-screener`: that route is unusable (see blockers), and the page already computed its rows client-side. The N+1 is bypassed rather than waited for.

**What is still static, and why.** Rapports serves its fixture because `GET /reports` is unconditionally 400 (see the blockers); the hook calls it anyway, so the page lights up by itself the day it is fixed. The Themes *list* makes no request — only a theme's detail view reads the API. One home-page block of six stays on its fixture. And the composite rating score on the four iterating pages. No route returns the rating for all 24 countries — `/country-rating/:country` serves one and `/global-kpi/movers` truncates at ten (`movers.slice(0, 10)`, hard-coded, no parameter). Calling it per country from the browser would reproduce the very N+1 we criticise, client-side, for one column. The figures agree today only because the database was seeded from the fixtures; the day real ratings are computed, that column will diverge. The ask is tiny: a `?limit=` on `/global-kpi/movers`, or a parameterless `GET /country-rating`.

Also still on fixtures, labelled as such on screen: the country file's Policy & Events timeline and Market Snapshot.

### Who can see what — the three access levels (2026-11-21)

`Acces_Pages_Tracker.pdf` assigns every page a level, and `client/src/auth/access.ts` is the **single source of truth** for it, the way `components/country/tabs.ts` is for the tabs. The router, the sidebar and the gates all read it; changing a page's level is a one-line change.

| Level | Rule | Pages |
|---|---|---|
| **A** public | everything, no account | Global Overview, Indicators, Markets, Calendar |
| **B** public + private detail | the page renders; its *detail* asks for an account | Régions, Countries, Themes, Policy Tracker |
| **C** account | nothing without an account; redirect to `/login?next=…` | Watchlist, Settings, `/compare`, Alerts (capped) |
| **D** account + subscription | the account is not enough; the page shows the Pro offer | Régimes, Reports, Data Explorer, Screener |

**Confirmed by the product owner on 2026-11-22**, so these are decisions now, not readings: the level-B rule is "everything visible is public, and any click into a detail requires an account"; and **clients create their own accounts** — public self-registration stays open, so level C separates *registered* from *anonymous*, not *client* from *public*. Anyone can cross it in ten seconds, and nothing behind it should be treated as confidential.

**Level D was added on 2026-11-23**, on the owner's three-part segmentation: public / account / account + subscription. Four pages moved up, and Alerts took a **cap instead of a gate** — three with an account, all of them with the offer (`quotaGratuit` in `access.ts`, applied *after* the filters so a filter cannot empty a capped list).

- **`/compare` stays C, and the word "privé" changed meaning between the two decisions.** On 2026-11-22 "privé" meant *needs an account* — there were only two levels. On 2026-11-23 the owner listed "les pages qui passent en privé" meaning *subscription*, prefaced by "tout reste le même", and `/compare` is not in that list. Both statements agree on C. It is still the only tool that sweeps 24 countries at once without being D, so if the intent was to sell it, that is one line in the table.
- **The backend can say who is a subscriber since 2026-12-01** — and it says so through a *table*, not a column. `subscriptions` (migration `20261201122355_add_user_subscriptions`) carries `plan` (`FREE | BASIC | PREMIUM | ENTERPRISE`), `status` (`PENDING | ACTIVE | EXPIRED | CANCELED`), a start and an end date, and a cascading FK to `User`. That shape is the right one and the reason matters: an abonnement has dates and a status that change, so **one account has several over its life**, and a `plan` column on `User` would have overwritten the history at every renewal. Verified against the live columns on 2026-12-03, not against `_prisma_migrations` — this repo has already met a migration marked applied whose columns did not exist.

  ```
  GET /subscriptions/me          -> { hasActiveSubscription, plan, status, subscription }
  GET /subscriptions/me/history  -> { total, subscriptions[] }
  ```

  Both need the Bearer token; `/subscriptions/me` **never 404s** — with no active subscription it answers `hasActiveSubscription: false` with `plan: "FREE"`, a status it synthesises that is *not* in the database enum. The front's type follows what the route returns, not what the column stores. The service already filters on `ACTIVE` **and** on the date window, so an expired subscription does not come back: the screen re-checks nothing, because the clock that counts is the server's and a misconfigured workstation must not open a page someone paid for.

- **`planOf()` is still the single point where D is decided, and the order of its two rules is load-bearing.** An active paid subscription wins. Otherwise `ADMIN` and `ANALYSTE` still pass — those roles describe the SIG team, no member of which has a row in `subscriptions`, so wiring only the first rule would have **closed** the D pages to the people building them. And `hasActiveSubscription` alone is not enough: a `FREE` row at status `ACTIVE` would set it to `true`, so the plan is checked too.

- **The subscription arrives on a second request, and that creates the same third state as the session.** Between the session opening and the subscription landing, `plan` defaults to "gratuit" — answering that to a subscriber would flash the sales screen on a page they paid for. `planConnu` separates "free" from "not yet known", and `useAccessFor` returns `pending` for level D until the offer is established; `Gate.tsx` already renders a skeleton for it. A **failed** request is not an absence: `planConnu` still becomes `true` with a null subscription, so the account sees the offer. Staying `pending` would show a skeleton forever without saying why, and giving the benefit of the doubt would open sold content on a dropped network.

- **There is no route to create a subscription** — the controller exposes the two reads and nothing else. Re-verified against `38514b3` on 2026-12-11: `subscriptions.controller.ts` has exactly `@Get('me')` and `@Get('me/history')`. (`createSubscription` in `alert-macro.controller.ts` is a different object — subscribing to *alerts*.) There is also **no password-reset route**: `auth.controller.ts` has five routes and `PATCH /users/me/password` demands the current password, so a forgotten password is recoverable only by writing to the database — done once on 2026-12-08 for a test account. Both gaps land on the same ask: an administration route, without which every sale and every forgotten password is a manual intervention in production. So a subscription can only come from the database today, which `scripts/abonne-test.mjs` does (dry run without `--ecrire`, and `--retire` undoes it). That script is a finding to pass on, not a solution: without an admin route, nobody can ever sell a subscription except with direct access to the production database. **Measured 2026-12-03: 2 accounts, both `USER`, zero subscriptions — so no account can open a D page yet.**
- **`accessOf()` now defaults to `D`, not `C`.** Since D exists the two possible oversights no longer cost the same: a page meant to be D that falls to C opens *paid* content to any free account, and registration takes ten seconds; a page meant to be C that falls to D is merely over-locked and someone says so the same day. The default must track the most restrictive level.
- **`locked` and `upgrade` are different answers, and keeping them apart is what prevents a loop.** A free account sent from `/screener` to `/login` arrives *already signed in*; the login screen forwards it to its `next`, i.e. `/screener`, which bounces it back. `useAccessFor(level)` returns `upgrade` for that case and the gate renders the offer **in place**, redirecting nothing. The order also matters: an anonymous visitor on a D page gets `locked`, never the offer — proposing a subscription to someone who has not registered hides the actual next step. Verified 2026-11-23 across all four states.
- `<main>` now also carries **`data-plan="gratuit" | "pro"`**, so a sweep can tell *why* a page opened. Without it a `granted` screen cannot be distinguished between "the account is subscribed" and "the page required nothing".

**Verified in the browser on 2026-11-23**, four session states, against a throwaway local auth stub rather than the shared Neon database — the real backend cannot mint a subscribed account, since `register()` forces `USER`:

| state | result |
|---|---|
| offline (production bundle) | 16/16 routes open, 0 network calls, no lock, no Pro badge — the published demo is unaffected |
| anonymous | the 6 C/D pages redirect to `/login?next=…`, and **never** show the offer |
| account, free | A/B/C open; Alerts shows exactly 3 rows + the offer footer; the 4 D pages show the offer and stay on their URL |
| account, subscribed | all 13 open, Alerts shows all 8, no badge anywhere |

- **`accessOf()` defaults to `C`.** A page added without being registered closes rather than opens, so the oversight is visible immediately instead of quietly publishing a screen that was meant to be reserved.
- **Why the gate is load-bearing, and not merely cosmetic.** Without it a private page opened with no token would *not* go blank: the protected routes answer 401, `useApiData` falls back, and the page renders **completely filled with fabricated figures**. The fallback — a virtue everywhere else — is the trap here. The gate is also *not* a security boundary: anything sensitive stays behind the backend's JWT guard. It protects the experience, not the data.
- **Where the B frontier runs is a per-page judgement**, so it lives in the page, not in the router: Régions locks the 24-country table and keeps the five regional blocks; Countries keeps *Summary* public and locks the five analysis tabs; Themes keeps the grid and locks a theme's detail; Policy Tracker keeps the banks and locks the decision log. These are readings of "fiche détaillée / données approfondies", not lines of the document.
- `<PagePrivee>` (level C) and `<DetailPrive>` (level B) are in `client/src/auth/Gate.tsx`. The reserved content is **not rendered at all** — not hidden by CSS — so it is not in the DOM. Both pose `data-access="granted" | "locked" | "pending"`, and `AppLayout`'s `<main>` carries `data-page-access` and `data-session`: the whole table above is assertable in one browser sweep, the way `data-source` makes the API/mock split assertable.
- **The third state is the one that gets forgotten.** While the session reopens, the answer is neither yes nor no. Returning "locked" would flash "demande un compte" at a signed-in user on every page load. `useAccessState()` returns `pending` for that, and the gates render a skeleton.
- **Offline mode is deliberately ungated.** With `VITE_USE_API` unset there is no backend, so no accounts can exist and nothing real is exposed — the static mode makes no request at all. `status` is then `"offline"`, every page opens, the header shows a "Démonstration" pill and `/login` says plainly that no account can be created. A login screen that cannot succeed is worse than none, and this is what keeps the published GitHub Pages demo usable.
- **The session.** `client/src/api/auth.ts` holds the five routes; `AuthContext` holds the state. The access token lives **in memory only** and expires in 1 h; the refresh token lives in `localStorage` and lasts 7 days. That is not the best place — an XSS would read it — and the right one is an `httpOnly` cookie, which this backend cannot set while it answers `Access-Control-Allow-Origin: *` with `credentials: true`. Raised with that team.
- **One renewal at a time, and a refusal is not a failure.** The backend *rotates* the refresh token and treats reuse as an attack (`SECURITY_TOKEN_REUSE_DETECTED` → 403), so two concurrent refreshes would log the user out; `renewal` keeps the single in-flight promise. And only **401/403** closes the session: a 429, a 5xx or a dropped network suspends it and retries with backoff, keeping the stored token. Measured on 2026-11-21 — eighteen navigations in a row trip the backend's rate limiter, and the session was dying from it.
- `apiFetch` retries **once** on a 401, after asking `AuthContext` to renew (`setReauthorizer`). Never a loop.

### The BCEAO series — the only measured data, and the page that showed them (2026-11-21)

`economic_indicators` holds **4 991 real observations** from the BCEAO via DBnomics. Everything else in the database carries `source = 'SIG-MOCK'` and was fabricated to connect the pages. Never merge the two without a label.

**The page that displayed them was removed on 2026-11-21**, on the instruction of `Acces_Pages_Tracker.pdf` ("BCEAO Data — page à supprimer"). `client/src/api/uemoa.ts` and `client/src/components/dashboard/UemoaPage.tsx` went with it, along with the sidebar entry — which was the one deliberate departure from the governed menu, so the menu and the code now agree again. **Both files are intact at commit `9bc4b79`** and can be restored as they were; the facts below are kept because they are what any future reuse has to deal with, and because the data itself is still in the database and still the only measured thing in it.

- **119 series**: `GET /uemoa/series` returns 119 rows, `GET /uemoa/indicators` the observations, both `@Public()`. 15 indicators × 9 perimeters (the 8 UEMOA members + the "Ensemble UMOA" aggregate): PIBN 3×9, IMECO 7×9, IHPC 9, TAUXINFL_A 9, TOFE 9, TC_A 2 — total 119.
- They live in `economic_indicators`, **not** `macro_data`, and four things make them incompatible with the `MacroObservation` contract. Pouring them into the existing KPIs would print 2024 CFA-franc billions under a label announcing a 2026 percentage.
  1. **The period is a bare year** — `"2024"`, not `"2024-07"`. The series are annual.
  2. **They stop at 2024.** The front shows points through 2026. DBnomics carries nothing more recent for the BCEAO; 2025–2026 has to come from the Bank's own portal — see **Completing the BCEAO series** below.
  3. **Country codes are alpha-2** (`CI`), the app is alpha-3 (`CIV`), and the UMOA aggregate has a **null** `country`.
  4. **The units are not the KPIs' units.** Most are *levels* in billions of CFA francs — Côte d'Ivoire's 2024 fiscal balance is `-2120.6`, not `-3.2`. Only inflation, the current account as a share of GDP and the exchange rates are ratios.
- The indicator identity is `seriesCode.slice(3)`: a BCEAO code is a three-letter country prefix plus a shared suffix, so `AAASR1015A0BP` and `KKKSR1015A0BP` are the same indicator for Côte d'Ivoire and Senegal.
- `GET /uemoa/indicators` with no filter returns all 4 991 rows — it is **not paginated**. Always filter. The UMOA aggregate cannot be targeted by `?country=` (the route filters on equality and the column is null).
- **There is no vintage dimension in this database**, despite the pipeline branch and its migration — see the blocker above.

#### Completing the BCEAO series beyond 2024 — EDEN, probed 2026-11-21

> **`docs/CORRESPONDANCE_BCEAO_EDEN.md` is the reference** for everything BCEAO and UMOA-Titres, measured 2026-11-22 against 2 496 EDEN variables. Read it before planning any work here. Three things it establishes that are easy to get wrong:
>
> - **The country prefix is a tripled letter, not an ISO code.** Côte d'Ivoire is `AAA`, Senegal `KKK` — the two cadrage PDFs say `CIV` and `SEN`, which do not exist. `ZZZ` is right by accident: it is `Z` tripled.
> - **A code serves exactly one frequency**, carried in its 7th character, and the variable number sometimes changes with it (`SF3100A0GP` annual → `SF3102M0GP` monthly). Match by label, never by arithmetic on the code.
> - **7 of our 15 series exist monthly, none quarterly.** The other eight are national accounts, TOFE, debt and balance of payments — annual by nature, whatever the source.
>
> The 199 codes cited by the two cadrage PDFs were all found in EDEN; two of their labels are wrong (`SF3201H0AP` is the repo rate, not the marginal lending rate; there is no euro/FCFA series, the peg is fixed). EDEN also carries **daily** BRVM and sovereign-yield series and **weekly** policy rates, which would replace fabricated blocks on Marchés and Policy Tracker.


DBnomics stops at 2024. The source for 2025–2026 is the Bank's own database, **EDEN** — `https://edenpub.bceao.int/`, free, no account, ~15 300 series. It is a PHP form application from around 2010, not an API, but it **is** scriptable, and the chain below was exercised end to end:

1. `GET /` once, **keeping the `PHPSESSID` cookie**. Without the session every endpoint answers an empty `<table></table>`, which reads exactly like "no data" — that one detail is what makes the thing look dead when it is not.
2. `POST secteursDAO.php` with `idSecteur=<code>` → the sub-sectors. The codes are **alphanumeric, not numeric**: `SR` real, `SF` monetary and financial, `FP` public finance, `SE` external, `SS` social. `idSecteur=SR` returns `SR1` Comptes nationaux, `SR2` Production, `SR3` Prix.
3. `POST variablesDAO.php` with `idSousSecteur=…&idLocalite=…&idFrequence=…` → the variable catalogue, as an HTML table of code + label. `SR3` at frequency `M` returns **98 monthly variables**, among them `SR3017M0BP` — "Indice des prix à la consommation".
4. `POST rapport.php` with `secteurs`, `sous_secteurs` and `listVarsMultiple` → the extraction itself (HTML, or the UI's Excel export).

#### EDEN was exported by hand on 2026-11-29 — and it does carry 2026

The question that stayed open for weeks is settled. **26 CSV exports**
(7.2 MB) sit in `SIG/Docs/EDEN`, downloaded manually because the portal
refuses automated clients, and `scripts/lire-eden.py` reads them.

- **The monthly series run to August–September 2026.** Prices, money,
  banking, production, capital markets, commodities. CPI (`SR3017M0BP`) is
  complete for all 8 UEMOA states *and* the union aggregate, 92 months from
  2019-01 to 2026-08.
- **The annual series stop at 2025**, and that is not a gap: 2026 annual
  figures do not exist anywhere yet.
- **All 22 codes of the cadrage were found** — the 15 grandeurs across their
  annual and monthly variants. `lire-eden.py` reports any that go missing.
- **5 159 observations** for those 15 series, against the 4 991 already in
  `economic_indicators` from DBnomics. Roughly double the measured data, and
  it reaches 2026 where DBnomics stopped at 2024.

Three things the format imposes, each verified across the 26 files:

- **A declared column is not a datum.** EDEN always emits columns up to the
  requested end year, empty ones included. This project nearly announced
  2026 coverage on that basis alone; the truth is the last **filled** cell.
- **The decimal separator is a comma and there is no thousands separator** —
  all 470 457 values share one shape. Nine cells of `SR2232M0AP` hold the
  word « recuperation » instead of a number; they are dropped *and counted*.
- **Two exports can carry the same series.** `IPC_CIV_mensuel` and
  `SR3_Prix_M` both hold the Ivorian CPI, giving 32 duplicate periods. Since
  `economic_indicators` has **no unique constraint**, injecting as-is would
  stack rows silently. The reader keeps one per (series, period) and reports
  any case where the two files *disagree* — there were none.

**Correction, 2026-11-29: only one EDEN export is empty**, the quarterly
capital-markets one. The claim that three were — daily, weekly and quarterly
— was wrong, and it hid real data for two weeks. `lire-eden.py` filters to
the 22 cadrage codes by default, so these files' content was discarded
rather than absent, and their size alone disproves the claim (1.1 MB for the
daily one). Measured:

- `EDEN_SF3_Marches_capitaux_H_2024-2026.csv` — **22 weekly series, 137
  weeks** (Hebd1-2024 → Hebd34-2026): the UMOA repo rate, the 1-day, 1-week,
  1-month and 3-month interbank rates, auction minimum/maximum/marginal and
  weighted-average rates, liquidity injections and refinancing outstandings.
  This is the Policy Tracker's real data, and that page currently derives its
  figures from the fixtures.
- `EDEN_SF3_Marches_capitaux_J_2024-2026.csv` — **20 daily series**, ~700 to
  1 016 points each, 2024-01 → 2026-10. Ten exchange rates (USD, GBP, JPY,
  CHF, CAD, SDR, naira, cedi, dalasi, Guinean franc) and seven **foreign
  policy rates**: BEAC repo and auction, ECB repo, marginal and deposit,
  Japan's discount rate, and the **US Fed Funds target**. `/markets` shows
  fabricated US, German, Japanese and Italian yields today; four of those
  central banks' actual rates are in this file.
- `EDEN_SF3_Marches_capitaux_T_2019-2026.csv` — genuinely empty, 0 series
  with any value. Empty at source.

Both are read since 2026-11-29 by `scripts/lire-taux-umoa.py` — see below.
Foreign direct investment (2021), external position (2022) and education
(2021) are stale at source.

#### Administered or market: the distinction that carries the display (2026-11-29)

`scripts/lire-taux-umoa.py` reads the two capital-markets exports, 16 series
and 8 345 observations, and `scripts/injecte-taux.mjs` writes them under
`provider = "BCEAO-EDEN"`, `dataset = "EDEN-TAUX"`. `client/src/api/taux.ts`
and `TauxUmoaCard` put them on the Policy Tracker — the **third measured
block** of the product, after the UMOA-Titres curve and the inflation card.

**A policy rate is decided, so its series is a staircase.** A market rate
moves continuously. The reader measures the share of periods where the value
changes and *asserts it against an expectation per series*, because confusing
the two is how a page ends up announcing "BCEAO policy rate: 3.808 %", which
no central bank ever publishes. Measured: administered series change 0–1 % of
the time, market series 32–100 %. The separation is unambiguous.

> **The trap, and it was walked into here first.** `SF3205H0AP`, "taux minimum
> de soumissions à l'adjudication", is **exactly 3.500** in week 1 of 2024 —
> the BCEAO's policy rate on that date. The coincidence is tempting and it is
> wrong: the series changes 44 times in 137 weeks and takes values like 3.808.
> It is the *observed* minimum of the banks' bids, which touches the floor
> when liquidity is ample and leaves it otherwise.

**Consequence to state rather than hide: the BCEAO's announced policy rate is
not in these files.** The exports carry the Union's money market, not the
Monetary Policy Committee's decision. The one decided rate they yield for the
Union is the corridor ceiling — `SF3207H0AP`, the maximum bid rate, which
*is* the marginal lending window since banks cannot bid above it: 5.50 % to
week 22 of 2025, then 5.25 %, then 5.00 % since week 11 of 2026. The card
labels that row "guichet de prêt marginal" and never "taux directeur".

The foreign rates **are** administered and checkable: their steps fall on the
real decision dates — the Fed on 2024-09-18 (−50 bp) and 2024-12-18, the ECB
on 2024-06-12 and 2024-09-18. Current levels: Fed 4.00 %, ECB deposit 2.50 %,
BoJ discount 1.25 %, BEAC auction 4.50 %.

- **Only the steps are injected for an administered rate**, and that is
  lossless, not sampling: a staircase is fully described by its steps, and
  each step's date *is* the decision date. The Fed has 1 016 daily values and
  seven levels; the other 1 009 rows repeat the previous one and cost storage,
  request weight and page latency from West Africa. 8 345 observations reduce
  to **1 152 rows**, 215 kB on the wire against 1.3 MB.
- **A separate `dataset` keeps the two cards independent.**
  `?provider=BCEAO-EDEN` alone already returns 5 159 rows / 825 kB for the
  inflation card, which needs none of this. The route filters `dataset` on
  strict equality, so one request serves one card.
- **Two period shapes in one dataset**: `2026-W34` weekly, `2026-09-16`
  daily. Unambiguous, and the frequency is the 7th character of the code
  suffix anyway. Mixing them inside one *series* would be the fault; inside
  one dataset it is not.
- **The accent is lost at export.** The labels hold U+FFFD where an accent
  belongs — the bytes are already damaged in the CSV and no encoding recovers
  them. The reader carries its own French labels and keeps the raw one only to
  check it is talking about the same series.

> **One figure worth not smoothing.** At week 34 of 2026 the Union's 1-month
> interbank rate is 5.40 % while the 1-day is 3.34 %, the 1-week 3.64 % and
> the 3-month 3.88 %. That tenor sits above the rest of the curve. It is what
> the source says, and on a thin market a single large trade sets a tenor.
> Anything reading this table must not clamp it.

Verified in the browser 2026-11-29: `api` against the stub, `mock` on the
offline production bundle with zero requests, the same figures either way.

**Injected and checked against the file, 2026-11-29.** 1 152 rows under
`dataset = "EDEN-TAUX"`, every value, label and country code identical to the
reader's output, none missing and none extra. That check is not redundant:
`createMany({ skipDuplicates: true })` ignores a row whose key already exists
**whatever its value**, so a matching count of 1 152 keys proves nothing about
what those rows hold. Undo is one statement:
`DELETE FROM economic_indicators WHERE dataset = 'EDEN-TAUX'`.

The table now holds **16 308 measured observations**: 4 991 DBnomics, 5 159
EDEN annual and monthly, 1 152 EDEN rates, 2 484 EDEN price sub-indices,
2 522 UMOA-Titres bulletins.

#### The labelled measured blocks — four in place, 2026-11-29

While the `macro_data` decision is open, measured data reaches the screen the
only way that breaks nothing: as **labelled blocks** beside the mockup ones,
each carrying `data-source` so its provenance is assertable, each with a
generated fallback as its floor.

| block | page | source | request |
|---|---|---|---|
| `CourbeTauxCard` | Marchés | UMOA-Titres curve, 408 readings | static fixture |
| `InflationUemoaCard` | Indicateurs | EDEN, 92 months × 9 entities | `?provider=BCEAO-EDEN` |
| `TauxUmoaCard` | Tracker de Politique | EDEN rates, 1 152 rows | `?dataset=EDEN-TAUX` |
| `FinancesUemoaCard` | Indicateurs | bulletins, 2014–2024 × 9 | `?provider=UMOA-TITRES&dataset=BULLETIN` |
| `PrixUemoaCard` | Indicateurs | EDEN sub-indices, 2 484 rows | `?dataset=EDEN-PRIX` |

Two rules this pattern follows, and they are why it is safe:

- **Each block asks for its own slice.** One `provider` or `dataset` filter per
  card, so the inflation card's 825 kB and the rates card's 215 kB never travel
  together, and a card added later costs only its own request.
- **The fallback is generated from the same file the injector used**, never
  transcribed. `eden-vers-fixture.py`, `taux-vers-fixture.py`,
  `finances-vers-fixture.py`. Copying measured figures by hand would make them
  mockup fixtures, wrong at the first typo.

**`FinancesUemoaCard` is the best-verified data in the repo** — three
independent checks, all passed (see the bulletins section). Two of its figures
will look wrong and are not: **Senegal at −13.7 % of GDP in 2024**, the deficit
after the concealed commitments were revealed, and Guinea-Bissau at −8.2 %. A
card that clamped those would erase the most notable thing in the series. The
3 % colour threshold is the UEMOA convergence pact's ceiling, not a design
choice.

**`?dataset=BULLETIN` is the separation, not an optimisation.** The bulletins
print 2025 and 2026 with an asterisk; those projections live under
`BULLETIN-PROJ` because the table has no `isForecast` column. Asking for the
measured dataset is what makes it impossible for a forecast to enter the
history, and the card's own header proves it: `Solde 2024`, never 2026.

**`PrixUemoaCard` was injected on 2026-12-07** — 2 484 rows under
`dataset = "EDEN-PRIX"`, 27 series (3 sub-indices x 9 entities), 2019-01 to
2026-08. Every row was re-read and compared against the file: **0
discrepancies, 0 missing, 0 extra.** That check is the one that matters, since
`ON CONFLICT DO NOTHING` skips a row whose key exists *whatever its value*, so
a matching count proves nothing about contents. Verified in the browser the
same day: the card reports `data-source="api"`, and all three cards of
`/indicators` — inflation, price decomposition, public finances — report `api`
with the figures this file already documented (Mali 3.3 % headline against
1.3 % core, Burkina 3.0/3.0, Guinea-Bissau -0.5/+0.7). The API and the fixture
agreeing to the character *is* the falsifiable test passing. Undo is one
statement: `DELETE FROM economic_indicators WHERE dataset = 'EDEN-PRIX'`.

Two things the injection ran into, both now handled by the script:

- **The JSON had to be regenerated from source**, the scratchpad copy having
  been cleared. `python -I scripts/lire-prix-uemoa.py <dossier EDEN> <out.json>`
  reproduced it exactly — 27 series, 2 484 observations. A measured figure is
  never transcribed; it is re-read from the file that holds it.
- **Prisma binds an integer-valued JS number as `int4` where the column is
  `float8`**, and Postgres rejects it: `incorrect binary data format in bind
  parameter 7`. A cast inside the query does **not** help — it only states the
  type Postgres already expected. The value goes in as a numeric literal after
  `Number.isFinite` has vetted it, so it can hold nothing but digits, a point,
  a sign and an exponent. The first run had already written one batch of 150
  rows before failing, which is what made the script's idempotency matter more
  than its first success.

**The vintage is the source's state of knowledge, not the load date.** These
sub-indices come from the same 26 EDEN exports of 2026-11-29 as the 5 159 rows
under `dataset = "EDEN"`, which carry that date, so they were injected with
`--millesime=2026-11-29`. Stamping them with the day they happened to be loaded
would announce fresher information than they contain, and separate them from
their siblings out of the same file. `--millesime=` defaults to today, which is
right for an export downloaded the same day and wrong for every older one.

**`injecte-eden.mjs` now takes `--dataset=`** rather than hard-coding `EDEN`.
Any EDEN set outside the cadrage has the same file shape; only its
compartment in the table differs, so a third near-identical injector was not
worth writing. The default stays `EDEN`, so earlier invocations are unchanged.

**The decomposition reads two datasets and duplicates neither.** The headline
rate stays in `EDEN`, read by `api/bceao.ts`; only core, food and energy go in
`EDEN-PRIX`. Writing the headline a second time would put two answers for one
series at one month into the table, and the screen would pick one at random —
the trap the DBnomics/EDEN cross-check exposed. React Query already holds the
headline request from the card above, so the gap column costs no round trip.
And the card's `data-source` is that of its **weakest link**: if either set
falls back, it reports `mock`. Claiming `api` because half the figures came
from the API would be worse than saying nothing.

> **The gap is the point of that card, not decoration.** Mali in August 2026
> reads 3.3 % headline against 1.3 % core — a food and energy shock, which
> resolves by itself. Burkina reads 3.0 % against 3.0 % — inflation that has
> settled in, which will not. The two call for opposite decisions, and the
> headline alone cannot tell them apart. Guinea-Bissau is the mirror case:
> −0.5 % headline with +0.7 % core, deflation driven entirely by food.

Verified in the browser 2026-11-29 for each block: `api` against the stub,
`mock` on the offline production bundle with zero requests, same figures.

#### What the measured sources could actually fill — 14 of 24, measured 2026-11-29

`scripts/couverture-uemoa.py` answers this by counting, not by estimating: for
each of the 24 catalogue indicators it resolves a declared mapping against the
real files and reports coverage, period range and the derivation needed. It
writes nothing.

| nature | n | indicators |
|---|---|---|
| **direct** — same quantity, same unit | 9 | `real_gdp_growth`, `cpi_inflation`, `core_inflation`, `food_prices`, `energy_prices`, `industrial_production`, `current_account`, `fiscal_balance`, `money_supply` |
| **derived** — a level, needs a calculation | 4 | `export_growth`, `public_debt`, `credit_growth`, `retail_sales` |
| **union-wide** | 1 | `policy_rate` — one rate for the eight states, which is correct: the Union has a single monetary policy |
| **labelled substitute** | 1 | `pmi_composite` → `SR3152M0BP` business-climate index |
| **absent** | 9 | `building_permits`, `unemployment_rate`, `employment_growth`, `capacity_utilisation`, `export_orders`, `fx_reserves`, `terms_of_trade`, `npl_ratio`, `consumer_confidence` |

**Half of what fills the gaps was outside the cadrage**, so no JSON held it and
`lire-eden.py` discarded it. Three of them were declared absent here before
the sector listings were actually read:

- `core_inflation` → `SR3145M0BP`, "Évolution annuelle de l'indice des prix
  hors produits frais et énergie". That *is* the definition of core inflation.
  8 entities, 92 months, 2019-01 → 2026-08.
- `energy_prices` → `SR3144M0BP`, `food_prices` → `SR3060M0BP`
  ("inflation en glissement annuel de la fonction alimentation"). Same shape.
- `retail_sales` → `SR2246M0AP`, BCEAO retail **turnover** index, 2023-01 →
  2026-08. Usable derived, with a caveat that must reach the label: turnover
  is not volume, so in an inflationary period its growth overstates the real
  thing.

**Two mappings refused on purpose**, because a plausible match is not a match:

- **`fx_reserves` is not "actifs extérieurs nets".** That is a stock in CFA
  francs; `fx_reserves` is measured in months of imports. Two quantities, two
  units — filling one with the other would print billions under a label
  reading months.
- **`SR3152M0BP` is not a PMI.** Different construction, different scale, not
  centred on 50. It is the same family — a sentiment index — so it is usable,
  but only if the label changes. Showing it as "PMI composite" would be false
  and nobody would notice.

> **Period headers in the raw exports are French abbreviations**, `JAN2019`,
> not ISO. Keeping them does not stop a count, but it sorts `AOU2019` before
> `JAN2019` — and the period range printed becomes an alphabetical order
> presented as a chronology. This script's first run did exactly that
> ("AUG2019 → SEP2025" for a series actually running 2019-01 → 2026-08).
> `periode_iso` normalises them.

**Three consequences before anyone acts on this**, and none of them is a
plumbing detail:

1. **The pages read `macro_data`; the measured data is in
   `economic_indicators`.** 16 308 real observations sit in a table only the
   five labelled blocks consume, while every page reads ~15 000 rows carrying
   `source = 'SIG-MOCK'`. That is the gap, and it is structural rather than a
   matter of coverage.
2. **Writing real values into `macro_data` breaks the falsifiable test this
   repo relies on.** The rule stated under *Backend integration* — "a wired
   block must show the same figures as the static one, to the character; if a
   number moves, the plumbing is wrong" — works precisely because the database
   was seeded from the fixtures. Putting measured figures in makes numbers move
   on purpose, and removes the only regression check the project has. A
   replacement check has to exist first.
3. **The regimes and the ratings were computed from the fabricated series.**
   `macro_regimes` and `country_ratings` are consistent with the SIG-MOCK
   observations. Swap the observations for 8 countries without recomputing
   them and a country's regime will read "expansion" above a growth figure of
   −2 %. The two have to move together, which makes this a product decision
   and not a data load.

The 31 quarterly UMOA-Titres bulletins (T1 2019 → T3 2026, no gap) are in
`SIG/Docs/Bulletins`, and `scripts/lire-bulletins.py` reads them with
PyMuPDF: **309 Eurobond quotations** (56 distinct ISIN, every one with a
yield to maturity) and **7 364 macro observations** over the 8 states plus
the union, 2014 → 2026-Q2.

**They settle the DBnomics/EDEN disagreement.** On the 2024 fiscal balance
the bulletins agree with EDEN to the decimal for all eight states — Benin
−392.4, Côte d'Ivoire −2 093.7, Senegal −2 668.9 — and differ from DBnomics
on each. Two independent sources against one: the EDEN revisions are the
right figures.

Four things the format imposes, each found by running it, not by reading:

- **Charts masquerade as tables.** A bar chart decomposes into 28 columns of
  `6,` and `5`. They are rejected on their *header*, not their shape.
- **Numbers are written differently from EDEN** — space for thousands, comma
  for decimals (`1 387,7`). A reader written for the CSVs would read 1.
- **A `2025*` column is a projection.** Stripping the asterisk before
  matching is what makes it parse at all: without that, the whole column was
  dropped silently. 1 086 projections are now kept and *flagged*, never
  mixed into the history.
- **The Eurobond rows are offset from their header.** The issuer falls in
  column 0 or 1 depending on the row, so the yield sits at index 9 where the
  header says 10 — reading by header index returned a yield on one row in
  five. The parser anchors on the ISIN, found by pattern, and then reads the
  cells by what they *are*: a currency is a word, an amount exceeds a
  million, a yield is a small decimal after them.

> **The table of contents lists all eight states**, and reading it as a
> section heading set the country to Benin from page 2 — so the *union's*
> summary page, three pages later, was filed under Benin. Eight bulletins out
> of 31 ended up with no `UMOA` rows at all and Benin carrying two values for
> every figure: 205 duplicate keys, no error. Country detection now skips the
> contents page and only looks at the top of a page. The reader asserts **9
> entities per bulletin and no duplicate key** on every run, because this is
> the kind of fault whose totals still look plausible.

**Injected on 2026-11-29** by `scripts/injecte-eurobonds.mjs`: the 22
Eurobonds of 2026-Q3 into `sovereign_yields` — 11 Ivorian, 6 Beninese, 5
Senegalese, each with a **quarterly** change in bps (the bulletins are
quarterly; treating that cadence as weekly would inflate every move
tenfold). Only `XS` ISINs go in: the bulletins also list domestic regional
paper under `CI0000…`, `TG0000…`, which is not Eurobond.

Only the **latest quarter** is injected. `/markets/yields` returns the table
unfiltered, so the 309 quotations over 14 quarters would render as a 309-row
list on a block designed for five. The history waits in the JSON.

The table has neither a unique key nor a `source` column, so the injector
makes itself idempotent by deleting **its own** rows first — recognised by
the `XS` ISIN written into `instrument_name` — and touches nothing else.

> **Senegal's eurobonds are in distress, and the figures are real.** The
> March-2028 note (`XS1790104530`) yields **62.5 %**, and a 62 % sovereign
> yield looks exactly like a parsing error. It is not: the series runs
> 10.1 → 21.1 → 33.9 → 76.1 → 62.5 % across six quarters, and the whole
> curve is internally coherent — Côte d'Ivoire and Benin sit at 5.4–8.1 %
> while Senegal rises from 13.9 % to 62.5 % as maturity shortens, the shape
> a distressed curve actually takes. Verified against the raw PDF cell
> before accepting it. Anything reading this table must not clamp or reject
> such values as outliers: they are the signal.

#### The curve is injected, and `take: 100` is now the constraint (2026-12-03)

`scripts/injecte-courbes.mjs` wrote the 122 points of the 2026-11-20 reading
into `sovereign_yields`, both rates per maturity: `yield_rate` is the smoothed
curve, `zero_coupon_rate` the zero-coupon rate as published. Keeping both is
the product owner's decision — UMOA-Titres shows them side by side and neither
follows from the other — and it is the whole reason the column was asked for.
**148 rows now, 122 with a zero-coupon rate, every value re-read and compared
against the file: 0 discrepancies.** Undo is one statement:
`DELETE FROM sovereign_yields WHERE instrument_name LIKE 'UMOA-Titres %'`.

- **Only the latest reading goes in.** The 402 readings since 2018-12-31 are
  about 49 000 points, and `/markets/yields` returns the table with no
  pagination. Same reasoning as the Eurobonds' latest quarter.
- **The `UMOA-Titres ` prefix is what makes the injector idempotent.** The
  table has neither a unique key nor a `source` column, so re-running means
  deleting its own rows first — and it now holds **three unrelated families**:
  4 fabricated world benchmarks, 22 measured Eurobonds (ISIN `XS…`), and the
  curve. The reader used to name its rows `Rendement 3 mois BEN`, which was
  dangerous: the fabricated rows are `Rendement 10Y Allemagne`, so a cleanup
  on `Rendement` would have swept them. The injector also counts the survivors
  and aborts if the figure does not match.

> **The injection broke the reference block, and the cause is worth knowing.**
> `getYields` is `take: 100`, hard-coded, ordered by `period desc`. The curve's
> points are both the most recent (2026-11-20 against the Eurobonds'
> 2026-09-30) and the most numerous, so they fill all hundred places by
> themselves: **the unfiltered route returns 100 curve rows and zero reference
> rows.** Measured, not predicted. The card did not go blank only because the
> hook treats "no reference row left" as an absence and falls back — which is
> what that contract is for.
>
> `fetchYields` now asks `?maturity=10Y`. That is the one filter of the two the
> route offers that separates the three families cleanly: references carry
> `10Y`, Eurobonds a year (`2041`), the curve a term (`3 mois`, `10 ans`). No
> collision is possible.

**`38514b3` added the `limit` this section asks for** (2026-12-08):
`markets.service.ts` is now `take: filters.limit ?? 100`, with the old
`//take: 100` left commented above it. So `CourbeTauxCard` can read the API
with `?limit=200` and get all 122 points. Two cautions before wiring it, both
read from the source: **there is no ceiling**, so a large `limit` returns the
whole table, and **no DTO in `src/markets/` declares `limit`**, so a
non-numeric value is not coerced and reaches Prisma as `take: NaN`. Send a
plain integer. The paragraph below is kept because it is why the parameter was
asked for, and because the card is **not** rewired yet.

**Consequence to state rather than hide: `CourbeTauxCard` still cannot read the
API.** Selecting the curve needs the *unfiltered* request, which truncates it
to 100 of 122 points — a curve silently missing tenors is worse than a
fixture. Eight `?countryCode=` requests would fit under the cap but cost eight
round trips at 0.5–0.8 s from West Africa. So the card keeps its generated
fallback, which holds exactly the same figures, until the route can return the
whole set. **The ask is small: a `limit` parameter on `/markets/yields`, or a
column saying which family a row belongs to.** While the limit is hard-coded,
it is the limit that decides what the screen sees, and nobody is told.

Two smaller findings from the same read:

- **`getYields` converts two of its three decimals.** It maps `yieldRate` and
  `changeBps` through `Number()` and leaves `zeroCouponRate` to Prisma, which
  serialises `Decimal` as a **string**. The front's `toNumber` handles it, but
  the route's payload is inconsistent with itself.
- **The fabricated `Eurobond Côte d'Ivoire 2032` at 6.30 % was removed from
  the fixture on 2026-12-03.** Deleting it from the database on 2026-11-29 was
  not enough: `data/markets.ts` still carried it, so it came back on screen
  whenever the route was slow, and `seed-neon.mjs` reads that fixture and
  reinjected it at every seed. The real `CIGV 4.8750 30-Jan-2032` yields
  5.84 %. The card's subtitle no longer promises an Ivorian spread it does not
  show; the eleven measured Ivorian Eurobonds are in the table and are waiting
  for a card of their own.

**`sovereign_yields` gained `zero_coupon_rate` on 2026-12-01** (`DECIMAL(10,4)`,
nullable), the column that was asked of the backend team. It reaches the front
already: `/markets/yields` does a `findMany` with no `select`, so the whole
record travels and `zeroCouponRate` is in the payload. But **0 of the 26 rows
carry a value**, so anything reading it gets `null` — the UMOA-Titres
zero-coupon curve (408 readings, 14 quarters, read by
`scripts/lire-courbes-taux.py`) still has to be injected into it. Until then
`CourbeTauxCard` on Marchés rightly stays on its static fixture.

`sovereign_yields` now holds **26 rows: 22 measured, 4 fabricated**. The
fabricated `CIV — Eurobond Côte d'Ivoire 2032` at 6.30 % was **deleted on
2026-11-29**, on explicit instruction: it sat beside the real
`CIGV 4.8750 30-Jan-2032` at 5.84 % and contradicted it. The row was matched
on its exact name, never on a `contains` that would have swept the eleven
genuine Ivorian lines with it, and the count was checked before and after.
`npm run seed:neon` puts it back, so this is not irreversible — but it would
reintroduce a figure the data now disproves.

The four survivors are the US, German, Japanese and Italian 10-year yields.
No source of ours covers them, they are labelled as mock on screen, and they
carry no ISIN — which is also how the injector tells them from its own rows.

**Injected on 2026-11-29** by `scripts/injecte-eden.mjs`: 5 159 rows under
`provider = "BCEAO-EDEN"`, `dataset = "EDEN"`, 551 per member state plus 751
for the union aggregate (which carries the exchange rates nobody else does).
Country codes are **alpha-2** and the aggregate's `country` is **null**, to
match the 4 991 DBnomics rows already there. Undoing it is one statement:
`DELETE FROM economic_indicators WHERE provider = 'BCEAO-EDEN'`.

> **The table now holds two answers for 714 (series, period) pairs, and 251
> of them disagree by more than 0.5 %.** Senegal's 2019 fiscal balance is
> −1 205.6 under DBnomics and −1 350.6 under EDEN; Benin's 2024 figure moves
> 18 %. These are **revisions**, not errors: EDEN is the Bank's own portal
> and DBnomics stopped republishing in 2024. The remaining 66 differences
> are rounding.
>
> **Decided on 2026-11-29: filter, do not delete.** The DBnomics rows stay
> as the record of what was published before the revisions, and nothing is
> destroyed in a database another team shares. The injector prints the
> comparison on every run, including dry runs, so the question cannot be
> forgotten quietly.

#### The table is read again since 2026-11-29 — and the choice is made at the request

`client/src/api/bceao.ts` reads these observations, and
`InflationUemoaCard` shows the year-on-year inflation of the eight states
plus the union on `/indicators`, above the mock blocks. It is the **second
measured block** of the product, after the UMOA-Titres curve on Marchés.

- **The provider precedence is applied server-side, not reduced client-side.**
  `/uemoa/indicators` accepts `provider`, so the hook asks for
  `?provider=BCEAO-EDEN` and the 4 991 superseded DBnomics rows never travel.
  No reducer was written: not needing the data is better than filtering it.
- **One request, 825 kB, deliberately.** The route filters on strict equality
  and the country lives in the *prefix* of `seriesCode`, so no query returns
  one indicator for the nine entities. Nine round trips at 0.5–0.8 s from
  West Africa lose to one that brings the whole EDEN set, which React Query
  then keeps. A `seriesCode` list filter backend-side would make this
  unnecessary; it is asked for.
- **The fallback is generated, not transcribed.** `scripts/eden-vers-fixture.py`
  writes `client/src/data/inflationUemoa.ts` (9 entities × 24 months, 3.1 kB)
  from the same `eden.json` the injector used. Copying measured figures by
  hand would make it a mockup fixture, wrong at the first typo.
- **Length 0 is an absence.** `useApiData` hands back `[]` with
  `fromApi: true`, which would empty the card in silence; the hook returns
  its fallback instead. Same for a payload where no `seriesCode` matches.

> **`SectionCard` was silently swallowing `data-source`.** Its props were an
> exhaustive list and it spread nothing onto its `<section>`, so
> `{...sourceAttr(fromApi)}` — valid TypeScript, since TS does not
> excess-check JSX spreads — vanished at render. A card reading the API and
> the same card on its fallback produced an **identical DOM**: exactly the
> failure `data-source` exists to make impossible, and it was invisible to
> the typecheck and to the eye. `SectionCard` now extends
> `Omit<HTMLAttributes<HTMLElement>, "title">` and forwards the rest.
> Verified in the browser 2026-11-29: `api` against the stub, `mock` on the
> offline production bundle with zero requests. Any new wrapper component
> between a hook and the DOM has to be checked for this.

#### The bulletins' macro observations — 2 522 injected, 2026-11-29

`scripts/injecte-bulletins.mjs` writes them under `provider = "UMOA-TITRES"`,
and `scripts/lire-bulletins.py` reads 7 979 observations from the 31 PDFs.
Three things had to be understood first, and two of them only surfaced by
running checks rather than by reading the data.

**7 979 rows are 2 522 facts.** Every quarterly bulletin reprints the whole
history, so the Union's 2018 expenditure appears in sixteen consecutive
bulletins. Only 2 522 `(country, indicator, frequency, period)` keys are
distinct; **878 are published more than once and 475 disagree between
bulletins** — those are revisions. Since the table's unique key is
`(provider, dataset, seriesCode, period)`, writing all of them as-is would be
silent collisions where the last writer wins, leaving whichever bulletin
happened to be read last. The injector reduces to the **most recent
bulletin**, the same shape as `toObservations` reducing vintages, and prints
the revision count on every run. The revision history stays in the JSON
until the vintage columns exist.

**`find_tables()` misses the tables with no ruling lines, silently** — 621
observations, a quarter of the conjunctural block, were simply never read and
nothing said so. `lire_conjoncture_par_position` recovers them by matching
each number to the nearest period label **by x-coordinate**, so it does not
depend on how the extractor splits cells. The index reader stays primary and
the positional one only fills its gaps, because reading whole cells is what
makes the index reader immune to the next trap:

> **A detached minus sign.** In the recent bulletins `-45,4` comes out of
> `get_text("words")` as two tokens, `-` then `45,4`. Dropping the orphan
> sign turns a 45 % collapse in industrial production into a 45 % surge.
> Ten values were affected, all in the T2 2025 bulletin. `recolle_signes`
> reattaches a sign that touches its number.

**The bulletins themselves carry wrong month labels**, and this one cost a
wrong conclusion before it was found:

- T4 2025, Benin: quarterly columns `2025-T2` / `2025-T3`, monthly columns
  **`Mars-25` / `Avr-25`** — the previous template's months, left
  un-updated. The same page says "Sources : BCEAO, janvier 2025".
- T1 2026, Cote d'Ivoire: **`dec.-25` then `janv.-25`**. December followed
  by January of the *same* year is impossible; the year was not incremented.

Because those values come from a *more recent* bulletin, the reduction let
them overwrite correct ones: Benin's March 2025 inflation went from 0.7
(right, and confirmed by EDEN) to 1.8. `corrige_mois` now requires a monthly
label to fall within the six months ending at the bulletin's own quarter,
repairs it with +1 year when that lands in the window, and **drops it
otherwise** — a label three quarters wrong cannot be guessed. Two repaired,
four dropped, no false positives.

> **The window is keyed on the bulletin's quarter, not on its own quarterly
> columns.** That was the first attempt and it was wrong: the Ivorian T4 2024
> page carries columns `2024T2` / `2024T4` — already a suspect heading — with
> perfectly legitimate `sept-24` / `oct-24` months that the floor so computed
> rejected. You do not validate one doubtful label with another.

**What the cross-check with EDEN establishes, and what it does not.** Two
quantities overlap, from genuinely independent sources — a BCEAO portal
against the debt agency's PDFs:

| block | check | result |
|---|---|---|
| annual (TOFE) | `recettes - depenses = solde` | **111 / 111** |
| annual | `solde / nominal GDP = solde % GDP` (GDP from EDEN) | **63 / 63** |
| annual | `solde` vs EDEN `FP1043A0AP` | 48 / 54, all 6 gaps in 2019-2020 |
| monthly | `inflation` vs EDEN `SR3072M0BP` | 409 identical, 89 rounding, 68 real |

Of the 68 real gaps, 44 are on pre-2025 periods — a **vintage effect**, since
the bulletins stopped reprinting those years while EDEN kept revising them.
Senegal's 2019 balance reads -537.2 as last published and -1 350.6 at EDEN,
a 2.5x restatement, and the bulletin figure is the correct record of *what
was published at the time*. The 24 remaining gaps are on recent periods and
concentrate on **Mali and Niger** — Mali's March 2025 inflation is 9.6 % in
the bulletin and 6.7 % at EDEN, and the raw PDF cell was checked: the reader
is right and the two BCEAO channels disagree. That is a question for the
Bank, not a bug, and the provider column is what keeps it answerable.

> **A false lead worth remembering.** The monthly block was first *refused*,
> on the conclusion that its period attribution was faulty — 22 values
> appeared to belong to another month. That test proved nothing: on rates
> given to one decimal in a narrow range, finding a value again three or
> twelve months away is ordinary coincidence, and across ten offsets tried it
> becomes likely. Re-reading the same tables by coordinates settled it —
> **1 889 agreements out of 1 889** wherever both methods see the same cell.
> Extending the coverage did not move the EDEN gap either (87.3 % -> 87.1 %),
> which is what showed it to be a source difference rather than a parse
> error.

**Projections go to their own dataset.** The table has no `isForecast`
column, so a bulletin's starred current-year figure would read as a measured
fact. 2 450 measured land under `dataset = "BULLETIN"` and 72 projections
under `"BULLETIN-PROJ"`. After reduction a key is one or the other, never
both — 245 projections were already superseded by a later bulletin's actual,
and the reduction handles that by itself.

**What the bulletins uniquely add**: `recettes_et_dons`, `depenses` and the
balance as a share of GDP exist in no other source in this database, and
`masse_monetaire` as a growth rate and `production_industrielle` exist
nowhere else at all. EDEN carries only the balance in FCFA and M2 in levels.
That brought the table to **12 672 measured observations** at the time: 4 991
DBnomics, 5 159 EDEN, 2 522 bulletins. (The running total is 16 308 — see
above; two sections saying "now" about different dates is how a count goes
stale.) Undo is one statement:
`DELETE FROM economic_indicators WHERE provider = 'UMOA-TITRES'`. Re-running
the injector is idempotent — verified, 461 skipped on a second pass.

Three consequences worth having in mind before anyone plans this work:

- **EDEN carries monthly and quarterly frequencies** (`J H M T S A`). The 119 series in the database are annual because *DBnomics* only republishes the annual ones — not because the BCEAO only produces those. Going to EDEN is therefore not merely "2025 and 2026": it can also turn an annual series into a monthly one, which is what the pages actually display.
- **The coding system is the same.** `SR3017M0BP` has the structure of the stored `AAASR1015A0BP`: a three-letter country prefix plus a shared suffix. The `seriesCode.slice(3)` identity rule holds across both sources, so EDEN series slot into the existing catalogue rather than beside it.
- **The portal serves nine unprocessed `<php echo …?>` tags** (a `<php` typo instead of `<?php`), one of them inside the sector `<select>`, so that dropdown arrives malformed in the HTML. Together with the silent-empty-without-a-session behaviour above, this is a plausible explanation for the access difficulties reported by the data team — worth checking before blaming a network or a browser.

### Fixtures belong in `data/`, not in the page (2026-11-13)

Marchés, Tracker de Politique and Rapports held their fixtures as **module-private consts inside the `.tsx`**, so `scripts/seed-neon.mjs` could not read them — and a page cannot be wired against a table seeded from something else. They now live in `client/src/data/markets.ts`, `policy.ts` and `reports.ts`, read by the page *and* by the injector. That is what makes the falsifiable test hold for these three pages too.

- `policy.ts` exports **functions**, not constants: `centralBanks(src)`, `recentActions(src)`, `globalPolicySummary(src)` take a `PolicySources` (history + regime) defaulting to the static one. `BANK_SEEDS` carries only what the database cannot say — the bank's name, its zone, the inflation target, the next meeting date. The policy rate, observed inflation, the six-month path and the stance are **read from the series**, which is why the page can no longer announce the BCEAO at 3.00 % while the catalogue gives 5.2 % for Côte d'Ivoire.
- `mockDashboard.ts` gained `buildRegionBlocks(regime)` and `buildCountryWatchRows(regime)` for the same reason — the `/regions` page had stayed static while the home page's regional blocks were wired, so two neighbouring screens read two sources. Both derive entirely from the regimes, so `/regions` adds **no request**: `/macro-regime` is already cached by the home map. `regionBlocks` / `countryWatchRows` remain as the static defaults.
- **Formatting round-trips must be character-exact.** The database stores `5482`, the mockup shows `5 482`. `commeLaFixture` reuses the thousands separator *as written in the fixture*: re-injecting a non-breaking space where the fixture has an ordinary one looks identical on screen and differs in the bytes, so a test comparing the two modes fails with nothing visible to explain it. `commeVariation` is separate because `commeLaFixture` only emits a `+` when the reference had one — right for a value, wrong for a change, where a rise whose fixture was a fall would render unsigned.
- `/policy/actions` names its bank `bankCode`, but that is the **bank's** code (`ECB`), not the country's (`EMU`). `BANK_CODE` in `data/policy.ts` is the single translation point, in both directions.

### Where the env file goes (fixed 2026-11-13)

Vite reads env files from `root`, which is `client/`. `vite.config.ts` now forces `envDir` onto the repo root so that `.env.example`'s own instruction is true. Before that, a file placed at the root was **never read**: `VITE_USE_API` stayed undefined and the app served its mocks with no signal whatsoever — all fourteen pages reported `data-source="mock"` with a populated `.env.local` sitting at the root. In pre-production that would have shipped a site on fabricated data, indistinguishable from a connected one.

Use `.env.development.local` for a local backend, **not** `.env.local`: Vite loads the latter in *every* mode, `build` included, so `http://localhost:3000` would be frozen into the production bundle. (`http://localhost:3000` does appear in the bundle regardless — it is the hardcoded default in `client.ts`; what matters is that `USE_API` compiles to `!1`.)

### Dead code was removed on 2026-09-30

There is **no dead code left** and the typecheck is clean. Removed in one pass: `server/` (the old Express API, never started by any script), `drizzle.config.ts`, `client/src/services/` (the whole `/api/*` HTTP layer), the nine unrendered API-backed components (`AIInsights`, `CountryNewsFeed`, `EconomicIntelligence`, `LiveNews`, `NewsFeed`, `MarketData`, `ForecastSummary`, `NavTabs`, `CountryCard`), `pages/DataExplorer.tsx`, the four pages superseded by the country tabs (`Rating`, `QualitativeAnalysis`, `QuantitativeAnalysis`, `Trends`), and three unreferenced utils — 30 files.

Consequences worth knowing:

- **The deleted `services/` layer was not resurrected.** A fresh client was written against `shared/schema.ts` in `client/src/api/` (see below); don't pull `services/` back from git history, it targeted a different contract.
- The `@tanstack/react-query` provider is now **in use**, but its default `queryFn` in `lib/queryClient.ts` is not: that leftover concatenates the query key into a URL and sends `credentials: "include"`, which this backend's CORS refuses. Every hook passes its own `queryFn` calling `apiFetch`. The default is dead weight — don't build on it.
- `README.md` and `replit.md` still describe the deleted Express architecture (port 5000, `/api/*`, in-memory storage). They are **stale** — prefer `docs/` and the code. They are worth rewriting.
- **Dependencies were purged on 2026-09-30**: 57 direct packages removed in three passes, taking `package.json` from 68 + 24 down to **21 + 14**. Gone: the whole backend stack (`express`, `passport`, `drizzle-*`, `@neondatabase/serverless`, session stores, their `@types`, `tsx`) and eleven frontend orphans nothing imported (`framer-motion`, `next-themes`, `react-icons`, `zod`, `@hookform/resolvers`, `nanoid`…). Each was verified at zero references before removal, and typecheck plus build were re-run after each group. The third pass removed the unreachable `ui/` components and the 28 packages only they imported, including `recharts` — the app charts with Chart.js, `ui/chart.tsx` was never rendered. `vite.config.ts` `manualChunks` had to drop two Radix entries that went with them. The package was also renamed from the Replit template's `rest-express` to `sig-frontend`. `replit.md` was deleted: it described the removed Express architecture and contradicted the README.

### Design reference and data contract (decided 2026-09-30)

`docs/AUDIT_MAQUETTES_ET_PLAN.md` is the working reference: full inventory of the 9 mockup pages, the gap against the current UI, and the phased plan. Read it before any UI work.

- **The authoritative mockups are the light-sidebar set** (`SIG_Global_Macro_Tracker_Full_Mockups.pdf`, outside the repo). The navy-sidebar PNGs in `mockups/` — which the current implementation follows — are **obsolete**. Expect a design-system migration; don't add UI matching the navy design.
- The 10-module backend spec (`SIG Tracker Module BackEnd.pdf`) is **validated by the backend team**. It supersedes the "no model for regimes/rating/screener" conclusion in `docs/AUDIT_BACKEND_INTEGRATION.md` — modules 4 (Macro Regimes), 5 (Country Ratings) and 6 (Country Screener) are planned.
- **Country codes are ISO 3166-1 alpha-3** (`CIV`, `SEN`, `GBR`). The migration is done; `"UK"` was never a valid code. `client/src/components/Flag.tsx` keeps alpha-2 keys internally with an alpha-3 alias table — add both when you add a country.
- Macro series must carry a **vintage dimension** (`period`, `vintageDate`, `releaseDate`, `isForecast`). Three mockup pages (Data Explorer, Trends & Signals, Forecasts & Scenarios) are impossible without it.
- Order of work: stabilize what exists first, then build the missing pages.

### Backend integration (connected 2026-10-15)

A **separate team** owns the backend in its own repo — `Stars-Investment-Group/backend_tracker` (NestJS 11 + Prisma 5.4 + PostgreSQL 17 + Redis, pnpm, public on GitHub). This repo is `Stars-Investment-Group/sig_frontend`. `docs/AUDIT_BACKEND_INTEGRATION.md` and `docs/REUNION_INTEGRATION_BACKEND.md` hold the integration plan and the open questions for that team.

- Base `http://localhost:3000`, **no global route prefix** (`/api` serves Swagger only). JWT Bearer on everything except `@Public()` routes: `/health`, `/uemoa/indicators`, `/uemoa/series`, `/auth/{register,login,refresh}`.
- **That "no model for regimes / rating / screener" conclusion is obsolete.** `MacroRegime`, `CountryRating`, `GlobalKpi`, `HouseView`, `RegionSnapshot`, `Event` and `DataRelease` all exist and are populated; `/country-screener` is implemented. What has no column is listed under **The API layer**.
- Those two branches landed: `/countries`, `/countries/regions`, `/countries/:code`, `/countries/:code/overview`, `/indicators`, `/indicators/categories`, `/indicators/:code` are live and public, and the vintage dimension is in `macro_data`. All 27 probed routes answer; `npm run check:api` is the current record of which.
- **Module 11 (`/themes`) wraps its payload in `{ success, data }`**, unlike modules 1-10. Two transport conventions in one API — unwrap accordingly, and raise it with the backend team.
- The API returns **raw Prisma records in camelCase** (`seriesCode`, `fetchedAt`) — the `snake_case` claim in `docs/AUDIT_BACKEND_INTEGRATION.md` §3.1/§4 is wrong, so no case-conversion layer is needed. `Decimal` fields still arrive as strings, and list endpoints are **unpaginated**.
- Guiding rule from the audit, now implemented by `useApiData`: real data becomes the primary source, mocks remain the fallback, **no visual regression**. The test is falsifiable because the database was seeded from the fixtures — a wired block must show the same figures as the static one, to the character. If a number moves, the plumbing is wrong, not the data.
- Most of the data in the database is **illustrative, not measured**: ~15 000 fabricated observations, every row carrying `source = 'SIG-MOCK'`, injected by `npm run seed:neon` so the pages could be connected before the real pipeline exists. Never present them as macroeconomic facts. Two `DELETE ... WHERE source = 'SIG-MOCK'` remove them. **The exception is `economic_indicators`** — the 4 991 BCEAO observations, which are real; see **The BCEAO series**. `market_hours` is a third case: public opening times, factual, and the table has no `source` column to mark them with.

## Conventions

- **Theming**: light/dark via CSS custom properties in `client/src/index.css` (`:root` and `.dark`), mapped into Tailwind in `tailwind.config.ts`. `hooks/useTheme.ts` toggles the `dark` class on `<html>` and persists to `localStorage["sig-theme"]`. Style with semantic tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-sidebar`) plus `dark:` variants where a raw palette color is unavoidable. `terminal-*` classes appear in older docs and do not exist — never reintroduce them.
- **Colour tokens are stored as bare HSL channels** (`--primary: 215 85% 32%`) and mapped as `hsl(var(--primary) / <alpha-value>)`. This is load-bearing, not cosmetic: it is what makes opacity modifiers work. Writing a full `hsl(...)` in the variable makes `bg-primary/70` compile to `hsl(hsl(215 85% 32%) / 0.7)`, which the browser discards **silently** — backgrounds vanish, `fill-*` falls back to black, and nothing appears in the console. The repo ran that way until 2026-09-30 and ~40 tinted backgrounds were invisible. Never put a complete `hsl()` back into a token, and if a tint looks missing, check the computed `background-color` before assuming the class is wrong.
- **UI kit**: shadcn/ui (new-york, neutral) under `client/src/components/ui/`. Treat these as generated; compose rather than edit. **Only the 11 files the app actually reaches are kept** — `badge`, `button`, `card`, `checkbox`, `popover`, `select`, `switch`, `table`, `toast`, `toaster`, `tooltip`. The other 36 were deleted on 2026-09-30 along with the 28 packages they alone imported. If you need another shadcn component, re-add it with the CLI rather than restoring it from git history, so its dependency comes back with it.
- **Maps**: `components/dashboard/RegimeMapCard.tsx` is the only map. It renders a real choropleth with `d3-geo` (Natural Earth projection) over `client/src/data/world-110m.json`, a TopoJSON vendored from `world-atlas@2.0.2` so nothing is fetched at runtime. Both the projection code and the topology load via `import()` so the home page paints without them; `vite.config.ts` isolates them in a `geo` chunk. The topology identifies countries by **ISO numeric**, the app by alpha-3 — `client/src/data/worldGeo.ts` is the single translation point, never match on country name. Aggregates (`isAggregate`, e.g. `EMU`) have no outline: they colour their member countries, and individually-tracked members keep their own colour.
- **Charts**: Chart.js via `react-chartjs-2`. `components/TimeSeriesChart.tsx` and `components/TrendChart.tsx` are the shared chart components; `components/dashboard/Sparkline.tsx` for inline micro-charts. Don't add a second charting library. Hand-rolled SVG is used where Chart.js would be overkill (gauges, waterfall, fan) — **beware inverted y-axes**: a `<rect>` height computed as `y(high) - y(low)` comes out negative and logs a console error on every render.
- **Shared presentation primitives** live in `client/src/components/common/`: `DeltaBadge`, `SectionCard`, `KeyTakeaway`, `ScoreGauge` / `ScoreBar`, `Waterfall`, `Heatmap`. Compose these rather than re-deriving colour or polarity logic. Polarity is always an explicit prop — a rise is good for growth and bad for risk, inflation or unemployment, and the component can't infer that from the number. Country-specific vocabulary badges (outlook, momentum, watch status) are in `components/country/shared.tsx`.
- **Flags**: use `components/Flag.tsx` (hand-written SVGs). Emoji flags are intentionally avoided because they don't render on Windows/Chrome.
- **i18n**: `lib/i18n.tsx` provides `useI18n()` / `t(key)` for FR/EN/ES/PT/AR (AR is RTL). `AppLayout` carries its own separate `NAV_I18N` dictionary for sidebar labels. Existing pages mix hardcoded French and English strings; prefer `t()` for new copy.
- **Language**: code comments, docs and commit messages are in French. Follow that.
- **Bundle**: `vite.config.ts` hand-splits vendor chunks (`react`, `chart`, `ui-core`, `data`). Adding a heavyweight dependency means revisiting `manualChunks`.
