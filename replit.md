# Lumora

A cinematic emotional storytelling mobile app (Expo/React Native). Users craft immersive "memories" by pinning real-world locations on a map and attaching ordered story blocks (text, photo, voice, video) to each stop. Recipients enter a share code and follow GPS compass navigation to each location, where story blocks are revealed one at a time with fade transitions. A scrapbook memoir PDF (with real OSM tile maps) can be exported at the end.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/tourlove run dev` — run the Expo mobile app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Mobile: Expo (React Native), expo-router v6 (file-based routing)
- API: Express 5
- DB: PostgreSQL + Drizzle ORM (`lib/db`)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec in `lib/api-spec/openapi.yaml`)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for API contract (StoryBlock schema included)
- `lib/api-client-react/` — generated React Query hooks
- `lib/api-zod/` — generated Zod request/response schemas
- `lib/db/src/schema/` — Drizzle ORM schema (tours + waypoints tables, storyBlocks JSON column)
- `artifacts/api-server/src/routes/tours.ts` — all tour/waypoint CRUD routes (synthesizeStoryBlocks for backward compat)
- `artifacts/tourlove/app/(tabs)/` — all mobile screens
- `artifacts/tourlove/context/TourContext.tsx` — shared state for received tour
- `artifacts/tourlove/components/CompassArrow.tsx` — GPS-driven animated compass
- `artifacts/tourlove/components/StoryBlockEditor.tsx` — ordered story block builder (text/photo/voice/video)
- `artifacts/tourlove/components/MiniMap.tsx` — TypeScript stub (Metro resolves .native.tsx / .web.tsx at bundle time)
- `artifacts/tourlove/components/MiniMap.native.tsx` — react-native-maps compact view for navigation
- `artifacts/tourlove/components/MiniMap.web.tsx` — web fallback for mini map
- `artifacts/tourlove/components/TourMap.native.tsx` — react-native-maps map (native only)
- `artifacts/tourlove/components/TourMap.web.tsx` — web fallback for map screen
- `artifacts/tourlove/constants/colors.ts` — design tokens (warm coral + gold palette)
- `artifacts/tourlove/utils/memoir.ts` — OSM tile map + scrapbook PDF generator

## Architecture decisions

- **Platform-specific map components**: `.native.tsx` + `.web.tsx` so react-native-maps is never bundled for web. A `.tsx` stub exists for TypeScript resolution; Metro overrides it with platform-specific files at bundle time.
- **No tabs UI**: `(tabs)/` is used as a route group only; `(tabs)/_layout.tsx` renders a plain `Stack` with no tab bar visible.
- **Code in DB, not URL**: share codes are 6-char alphanumeric strings stored in the `tours` table (unique index); recipients look them up via `GET /api/tours/by-code/:code`.
- **In-memory tour context**: received tour is stored in `TourContext` (React context) for the navigation session — no AsyncStorage needed.
- **Dynamic compass**: `CompassArrow` uses `Location.watchHeadingAsync` for device heading + Haversine formula for bearing; smooth animation with `Animated.spring`.
- **Story blocks**: Each waypoint stores an ordered `storyBlocks` JSON array `{id, type, text?, url?}`. `synthesizeStoryBlocks()` on the server converts legacy `message` + `mediaAttachments` to blocks for backward compatibility.
- **Sequential reveal**: `navigate.tsx` shows one story block at a time with animated fade transitions and progress dots; user taps "Next" to advance through blocks before moving to the next stop.
- **OSM tile map memoir**: `memoir.ts` fetches real OpenStreetMap tile images, calculates pixel positions via Mercator projection, overlays an SVG route + numbered markers, and embeds everything in a scrapbook-aesthetic HTML/PDF.

## Product

**Create flow**: Enter tour title + creator name → tour created in DB with 6-char code → tap map to pin stops → per stop: name it + build ordered story blocks (text, photo, voice, video) using StoryBlockEditor → share the code.

**Receive flow**: Enter code → fetch tour by code → GPS compass + MiniMap guides to each stop → "I'm Here!" unlocks within 50m → sequential story block reveal with fade transitions → continue to next stop → completion screen → optionally export OSM-mapped memoir PDF.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Do NOT add `react-native-maps` to `app.json` plugins — it crashes the app in Expo Go.
- Always run codegen after editing `openapi.yaml`: `pnpm --filter @workspace/api-spec run codegen`
- `react-native-maps@1.18.0` is pinned for Expo Go compatibility (newer versions require a dev build).
- `expo-clipboard@55.0.13` is installed; Expo warns about version mismatch but it works fine.
- The (tabs) directory is a route group only — do not add Tabs.Screen components there.
- `setBaseUrl` must be called at module level in `_layout.tsx`, not inside a component.
- Platform-specific components (MiniMap, TourMap) need a base `.tsx` stub for TypeScript, even though Metro uses the platform-specific versions at runtime.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
