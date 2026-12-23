# AppBoard Admin Panel

## Overview

AppBoard admin panel — an ASO (App Store Optimization) tool for managing apps, listings, screenshots, and metadata on the App Store and Google Play. Users arrive here from the public marketing website (appboard_website).

---

## Tech Stack

| Category | Technology | Version |
|----------|-----------|---------|
| Framework | Next.js (App Router) | 16.x |
| UI Library | React | 19.x |
| Server State | TanStack React Query | 5.x |
| Auth | Better Auth (client) | 1.x |
| Styling | Tailwind CSS | 4.x |
| UI Components | shadcn/ui + Radix UI | latest |
| Drag & Drop | dnd-kit | latest |
| Icons | Lucide React | latest |
| Toasts | Sonner | latest |
| Theme | next-themes | latest |
| Linter | ESLint (next config) | 9.x |
| Testing | Bun test + RTL + happy-dom | latest |
| Package Manager | Bun | latest |

---

## Development Commands

| Command | Description |
|---------|------------|
| `bun dev` | Start dev server on port 6600 |
| `bun run build` | Production build |
| `bun run start` | Start production server |
| `bun run lint` | ESLint check |
| `bun test` | Run tests (Bun + happy-dom). Run it as `bun run test` (= `bun test --parallel=1`; `bunfig.toml` also sets `parallel = false`, but the CLI flag is what reliably gives a clean run): bun 1.3 runs files in parallel workers by default, and this suite mocks `fetch`, modules (`mock.module` is process-global) and happy-dom globals per file - in parallel that gave 14-19 random failures, serial gives 0-3. Files that `mock.module("@/lib/api")` must put the real module back in `afterAll` (see `use-scene-localization.test.ts`) |

---

## Directory Structure

```
src/
├── app/
│   ├── (app)/                   # Authenticated layout group
│   │   ├── layout.tsx           # Sidebar + providers
│   │   ├── page.tsx             # Dashboard redirect
│   │   ├── dashboard/           # Main dashboard
│   │   ├── apps/
│   │   │   └── [appId]/         # App detail pages
│   │   │       ├── layout.tsx   # App-level layout
│   │   │       ├── dashboard/   # App dashboard
│   │   │       ├── information/ # App metadata/listing
│   │   │       ├── versions/    # Version management
│   │   │       │   └── [versionId]/ # Version detail
│   │   │       │       ├── age-rating/
│   │   │       │       ├── graphics/
│   │   │       │       └── languages/
│   │   │       ├── publish/     # Publishing flow
│   │   │       ├── purchases/   # In-app purchases
│   │   │       ├── reviews/     # User reviews
│   │   │       ├── settings/    # App settings
│   │   │       └── setup/       # Initial setup
│   │   ├── onboarding/          # First-time setup
│   │   ├── settings/            # Workspace settings
│   │   └── templates/           # Listing templates
│   ├── (auth)/                  # Auth layout group (login/register)
│   ├── layout.tsx               # Root layout
│   ├── globals.css              # Global styles (Tailwind)
│   └── not-found.tsx            # 404 page
├── components/
│   ├── ui/                      # shadcn/ui components
│   ├── app-sidebar.tsx          # Main sidebar navigation
│   ├── page-header.tsx          # Page header component
│   ├── providers.tsx            # QueryClient + Theme providers
│   ├── actions-menu.tsx         # Context actions menu
│   ├── character-counter.tsx    # Input character counter
│   ├── prompt-editor.tsx        # AI prompt editor
│   ├── screenshot-crop-dialog.tsx
│   ├── screenshot-split-dialog.tsx
│   └── monetization-planner/    # Monetization planning widget
├── hooks/
│   ├── use-apps.ts              # App CRUD operations
│   ├── use-stores.ts            # Store connections
│   ├── use-settings.ts          # Workspace settings
│   ├── use-aso-profile.ts       # ASO profile management
│   ├── use-assets.ts            # Screenshots/graphics
│   ├── use-publishing.ts        # Publishing flow
│   ├── use-purchases.ts        # In-app purchases
│   ├── use-reviews.ts           # App reviews
│   ├── use-ai.ts                # AI features
│   ├── use-app-ai-prompts.ts    # AI prompt management
│   ├── use-age-rating.ts        # Age rating
│   ├── use-app-groups.ts        # App grouping
│   ├── use-auto-save.ts         # Auto-save hook
│   ├── use-capabilities.ts      # Feature capabilities
│   ├── use-mobile.ts            # Mobile detection
│   ├── use-monetization-chat.ts # Monetization AI chat
│   ├── use-privacy-declaration.ts # Privacy declarations
│   └── use-prompts.ts           # Prompt management
├── lib/
│   ├── api.ts                   # API client (fetch wrapper)
│   ├── auth-client.ts           # Better Auth client
│   ├── types.ts                 # Shared TypeScript types
│   ├── utils.ts                 # Utility functions (cn, etc.)
│   ├── aso-profile-csv.ts       # ASO profile CSV export
│   ├── listings-csv.ts          # Listings CSV export
│   ├── gp-data-safety-catalog.ts # Google Play data safety
│   └── privacy-catalog.ts       # Privacy catalog data
├── proxy.ts                     # API proxy configuration
└── test/                        # Test setup & utilities
```

---

## Architecture Pattern

**App Router + Hooks-based architecture** (no feature-based folders):

```
Pages (src/app/)  →  Hooks (src/hooks/)  →  API Client (src/lib/api.ts)  →  Backend
     ↓                     ↓
Components            TanStack Query
(src/components/)     (cache + mutations)
```

### Layer Responsibilities

| Layer | Location | Responsibility |
|-------|----------|----------------|
| **Pages** | `src/app/` | Route handling, layout, page composition |
| **Components** | `src/components/` | Reusable UI, presentation logic |
| **Hooks** | `src/hooks/` | Business logic, API calls via TanStack Query |
| **Lib** | `src/lib/` | API client, types, utilities, auth client |

### Key Patterns

- **Hooks = business logic layer** — each hook wraps TanStack Query (`useQuery`, `useMutation`)
- **Components = presentation** — they never call the API directly, they use hooks
- **Pages = composition** — they assemble hooks + components into a page
- **API client** (`lib/api.ts`) — central fetch wrapper, proxied through Next.js rewrites to the backend

---

## Free ASO Check-up (/aso-check)

- Public no-account page (like /editor): the visitor's browser fetches iTunes directly (fetch -> JSONP fallback in `src/lib/aso-check/itunes.ts`), scores keywords locally and POSTs only results to `/api/public/aso-reports` (via the /api proxy).
- **Scoring engine is SYNCED from the backend** - `src/lib/aso-engine/*` is GENERATED by `scripts/sync-aso-engine.sh` (copies `keyword-scoring.ts` + `scoring-types.ts` from appboard_backend). Never edit those files here; edit the backend and re-run the sync.
- Heuristic (no-AI) parts live in `src/lib/aso-check/audit.ts`: keyword candidates from listing text, rules-based audit, ASO score, "do next" steps.

- **Wszystkie rynki (0.17.0)**: `src/lib/aso-check/run-check.ts` (`runCheck`) iteruje po `KEYWORD_COUNTRIES` (30 storefrontow, rynek z linku pierwszy), per rynek lookup + max `ALL_MARKETS_CANDIDATES` (8, Play 5) keywordow, pauza 300 ms miedzy KAZDYM callem do sklepu; brak apki w storefroncie = `missing`, a nie blad. Komponent tylko reaguje na eventy (`onMarket`, `onScores`, `onMissing`, `onProgress`) i moze przerwac przez `isCancelled` (przycisk "Stop here", raport `partial`). Tryb pojedynczego rynku = ta sama funkcja z `mode: "single"` i pelnym `MAX_CANDIDATES`.
- **Link do raportu**: po skonczonym biegu `createShare` wysyla caly snapshot (`SharedAsoReport`, `version: 1`) do `POST /api/public/aso-reports/share`, a adres w pasku zmienia sie przez `history.replaceState` na `/aso-check/r/<id>` (`src/app/aso-check/r/[id]/page.tsx`, noindex). Strona udostepniona pobiera snapshot i renderuje go WYLACZNIE po `sanitizeSharedReport` (`src/lib/aso-check/share.ts`): stringi ciete, liczby skonczone, obrazki tylko z mzstatic/googleusercontent, linki tylko do apps.apple.com/play.google.com, kazde CTA przepisane na sign-up. To tresc od anonimow pod naszym originem - nie renderowac surowego payloadu, nie dodawac pol bez sanitizera.

## Store performance (/apps/:appId/store-performance, 0.22.0)

- Google Play listing visitors / acquisitions / conversion per month (traffic source, search term, UTM campaign, country, installs overview) from `GET /api/apps/:id/store-performance?months=6`. Nav: Marketing & ASO > Store performance (RESEARCH flag).
- The response is always 200: problems are `status` values (bucket_missing, access_denied, bucket_not_found, credentials_invalid, integration_required, error) and `StorePerformanceView` renders the fix for each. iOS = `supported: false` ("App Store analytics coming later"). Keep the view prop-driven (tested without module mocks); the page only wires hooks.
- Bucket per Play connection: `PlayReportsBucketDialog` (Settings > Connected Stores, trending-up icon, and from the page) -> `PATCH /api/stores/:id/play-reports-bucket`.

## Feature Flags System

Workspace-scoped toggles for 12 modules. The sidebar navigation is filtered by the flags, and endpoints are gated on the backend (403 when a flag is disabled).

- **Hook**: `src/hooks/use-features.ts` — `useFeatures()`, `useUpdateFeatures()`, `useIsFeatureEnabled(key)` (defaults to `true` while loading)
- **Settings page**: `src/app/(app)/settings/features/page.tsx` — per-flag toggle switches with auto-save
- **Nav filtering**: `src/app/(app)/apps/[appId]/layout.tsx` and `src/components/app-sidebar.tsx` filter nav items by `featureKey`
- **Types**: `FeatureDefinition`, `FeaturesResponse` in `src/lib/types.ts`
- **API**: `api.features.get()`, `api.features.update()` in `src/lib/api.ts`

---

## Diff System

GitHub-style visual diff for listing fields (word/line-level LCS).

- **Algorithm**: `src/lib/diff.ts` — `computeDiff()` picks inline/line-by-line mode by length, `MAX_DIFF_TOKENS = 5000` guard, memoization
- **Components** (`src/components/diff/`):
  - `DiffBadge` — amber dot on a changed field with a tooltip showing the original value
  - `InlineDiff` — renders `DiffSegment[]` with added/removed colors
  - `FieldDiffPanel` — collapsible panel under the field with the full diff
  - `index.ts` — barrel export
- **Field labels**: `src/lib/field-labels.ts` — shared mapping of field keys to human-readable names (used by diff and history)
- **Hook**: `src/hooks/use-listing-diffs.ts` — fetch `/api/apps/:id/listings/diffs`
- **Integration**: Version detail page (`apps/[appId]/versions/[versionId]/page.tsx`) + Push preview dialog (`components/push-preview-dialog.tsx`)

---

## History System

Listing change history with rollback — git-log style.

- **Hook**: `src/hooks/use-history.ts` — `useHistory(appId, { language?, field?, enabled? })` + `useRollback(appId)` with invalidation of listings/diffs queries
- **Timeline component**: `src/components/history/history-timeline.tsx` — Sheet grouped by `publishedAt` with per-entry rollback
- **History page**: `src/app/(app)/apps/[appId]/history/page.tsx` — full page with language/field filters, expandable entries with `InlineDiff`, `allEntries` computed via `useMemo`
- **Nav item**: `History` (`Clock` icon) in `NAV_ITEMS` with `featureKey: "HISTORY"`

---

## Downloads per keyword (0.30.0)

- `useKeywordDownloads(appId, country)` -> `GET /api/apps/:id/tracking/keyword-downloads` (separate from the board so a slow Play bucket never blocks positions). Cells, sorting, tooltips and the total line are pure functions in `src/lib/keyword-downloads.ts`; `src/components/tracking/keyword-downloads.tsx` only renders them.
- Shown in the dashboard `KeywordPositionsCard` (header button sorts) and the tracker `KeywordBoardTable` ("Sort: downloads"). Google Play = real installs (latest full month, else month so far, all countries). App Store = "est. X-Y/mo", always labelled as an estimate and never as Apple data. "-" means no number (not in Play's report, no score or no position), never zero.

## iPhone Duo screenshots (0.31.0)

- **One store display type, two editor canvases.** The backend knows only `APP_IPHONE_DUO` (one set, one order, one limit of 10 for both displays). The editor draws on `APP_IPHONE_DUO_OUTER` (1398 x 2034) and `APP_IPHONE_DUO_INNER` (2853 x 2007, the only landscape target: Apple shows the open phone that way). `canvasesForDisplayType` / `storeDisplayType` in `src/lib/screenshot-editor.ts` are the only translation. The upload hooks in `use-publishing.ts` apply `storeDisplayType`, so callers pass the canvas key; saved scenes keep it.
- **Frames** `iphone-duo` (closed), `iphone-duo-open`, `iphone-duo-open-upright` are drawn by us in `render-scene.ts` from Apple's published dimensions. There is no photographic Duo bezel in `public/device-bezels`. The open frames turn with the canvas (`applyOrientation`). No 3D model exists, so `withDeviceFrame` drops 3D to the drawn style and the panel hides the 3D option for frames without a model.
- **Sizes live in three places** that must agree: `REQUIRED_SIZES` (backend `publishing.service.ts`), `TARGET_SIZES` (`screenshot-crop-dialog.tsx`) and `DISPLAY_TYPE_TARGETS` (`screenshot-editor.ts`, one accepted size of each Apple type).
- `useUnavailableDisplayTypes` = types the store did not answer for. Show "unknown", never "0 of 10".

## AI agents (0.32.0)

- **Key page** `/settings/agents` (`src/components/agents/`, `use-api-keys.ts`): create a key (`drafts` preselected, or `full`), copy the text for a client, revoke. Three rules for the key itself: it lives only in the data of the create mutation (`gcTime: 0`, `reset()` hides it), never in storage, an address or an event; every box that can show it has the class `ph-no-capture`; no `access` in the answer (older backend) means full access, and the page says so.
- **Client texts** are pure functions in `src/lib/mcp-clients.ts`. The address is the origin of this panel plus `/mcp`, which `next.config.ts` rewrites to the backend and `src/proxy.ts` lets through without a cookie. The formats belong to the clients and change: read their documentation before editing one. In Claude Code `--header` takes every word after it, so it stays last.
- **`next`**: a link into the panel survives sign-in as `/login?next=`. `src/lib/login-redirect.ts` is the only place with the rules for it (`safeNextPath`, `loginPath`, `socialCallbackUrl`): the value comes from whoever made the link, so never pass it to a router or a redirect without `safeNextPath`.
- **Publish is the approval page.** A `drafts` key cannot publish; it hands over `/apps/:appId/publish`. `TextChanges` (`src/components/publish/text-changes.tsx`) shows store text and new text for connected and link-imported apps. For connected apps the texts come from `listings.changes[].diffs` of the publishing overview, for link-imported apps from `useListingDiffs`; without `diffs` (older backend) the page lists the field names. `source: "listing"` can be thrown out with `useKeepStoreText` (a language that the store does not have only as a whole), `source: "version"` links to the version editor. Undo is not an edit: it sends `undo.leftoverFields`, so an older text stays older and another text that waits in the version editor stays there. `isLeftover` entries hold the older texts of a language, next to an entry with its newer ones: Push to App Store sends only the newer ones, and nothing at all through a backend that sends no `diffs`, because that one ignores `skipLeftovers`. `useReadChanges` remembers which changes were on the screen: it announces new ones when the page reads its list again, and the publish mutations run its check first and stop when a change is not on the screen or only just came. The text editor saves only the fields a person changed, because an assistant writes to the same draft.
- **Phones**: `isPhoneAppPage` (`src/lib/nav.ts`) lists the app pages that open below `md` (`/publish`, `/fixes`). For them `MobileGate` is `open`, the global bar and the app bar step aside, and the app layout shows one small header. Buttons there are at least 44 px high.

## Naming Conventions

| Context | Convention | Example |
|---------|-----------|---------|
| Files (components) | kebab-case.tsx | `actions-menu.tsx` |
| Files (hooks) | use-kebab-case.ts | `use-apps.ts` |
| Files (lib) | kebab-case.ts | `auth-client.ts` |
| Components | PascalCase | `ActionsMenu` |
| Hooks | camelCase (use prefix) | `useApps` |
| Functions | camelCase | `fetchApps` |
| Constants | SCREAMING_SNAKE | `MAX_SCREENSHOT_SIZE` |
| Types/Interfaces | PascalCase | `AppListItem` |
| Route params | camelCase | `[appId]`, `[versionId]` |

---

## Error Handling

- API errors handled through TanStack Query `onError` callbacks
- Toast notifications via Sonner for user-facing errors
- Never swallow errors silently — always show toast or log

```typescript
// Pattern for mutations
const mutation = useMutation({
  mutationFn: (data) => api.post("/api/apps", data),
  onSuccess: () => {
    toast.success("App created");
    queryClient.invalidateQueries({ queryKey: ["apps"] });
  },
  onError: (error) => {
    toast.error(error.message || "Something went wrong");
  },
});
```

---

## Anti-patterns

- NEVER use `console.log` in production — use toast or error boundaries
- NEVER call API directly from components — use hooks from `src/hooks/`
- NEVER use `any` type — always use explicit types from `src/lib/types.ts`
- NEVER hardcode API URLs — use relative `/api/*` paths (proxy handles routing)
- NEVER put business logic in page components — extract to hooks
- NEVER use inline styles when Tailwind classes exist
- NEVER skip `queryKey` in TanStack Query — cache depends on it
- NEVER use `fetch` directly — use the API client from `src/lib/api.ts`
- NEVER create components without considering shadcn/ui first

---

## Best Practices

- ALWAYS use shadcn/ui components for UI — check `src/components/ui/` first
- ALWAYS use TanStack Query for server state (queries + mutations)
- ALWAYS invalidate related queries after mutations
- ALWAYS use `@/` path aliases for imports (never deep relative `../../..`)
- ALWAYS use Sonner `toast` for user feedback
- ALWAYS type API responses in `src/lib/types.ts`
- ALWAYS use `cn()` from `src/lib/utils.ts` for conditional classes
- ALWAYS run `bun run lint` before committing
- ALWAYS create hooks in `src/hooks/` for new API integrations
- ALWAYS use Next.js `<Image>` for optimized images

---

## New Feature Checklist

1. **Define types** in `src/lib/types.ts`
2. **Create hook** in `src/hooks/use-{feature}.ts` with TanStack Query
3. **Create/update page** in `src/app/(app)/...`
4. **Create components** in `src/components/` (use shadcn/ui)
5. **Add navigation** in `src/components/app-sidebar.tsx` (if new section)
6. **Write tests** in co-located `.test.tsx` files
7. **Run quality check** — `bun run lint && bun test && bun run build`

---

## Claude Code Integration

### Agents

| Agent | File | Scope |
|-------|------|-------|
| architecture-review | `.claude/agents/architecture-review.md` | Directory structure, layers, dependencies |
| code-review | `.claude/agents/code-review.md` | Code quality, types, naming, imports |
| security-review | `.claude/agents/security-review.md` | Auth, validation, XSS, sensitive data |
| testing-review | `.claude/agents/testing-review.md` | Test quality, coverage, isolation |
| performance-review | `.claude/agents/performance-review.md` | Rendering, bundle, Core Web Vitals |

### Commands

| Command | Purpose |
|---------|---------|
| `/commit` | Conventional commit with pre-commit checks |
| `/pr` | Structured PR with template |
| `/review` | Route changes to the relevant agents |
| `/quality-check` | lint + test + build pipeline |

---

## Ports

| Service | Port |
|---------|------|
| Next.js dev server | 6600 |
| Backend API (proxy target) | 6680 |
