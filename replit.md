# TourLove

A mobile app where users create virtual tour gifts by pinning real-world locations on a map, attaching personal messages, and generating a shareable code. Recipients enter the code and follow GPS compass navigation to each waypoint to reveal the messages.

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

- `lib/api-spec/openapi.yaml` — source of truth for API contract
- `lib/api-client-react/` — generated React Query hooks
- `lib/api-zod/` — generated Zod request/response schemas
- `lib/db/src/schema/` — Drizzle ORM schema (tours + waypoints tables)
- `artifacts/api-server/src/routes/tours.ts` — all tour/waypoint CRUD routes
- `artifacts/tourlove/app/(tabs)/` — all mobile screens
- `artifacts/tourlove/context/TourContext.tsx` — shared state for received tour
- `artifacts/tourlove/components/CompassArrow.tsx` — GPS-driven animated compass
- `artifacts/tourlove/components/TourMap.native.tsx` — react-native-maps map (native only)
- `artifacts/tourlove/components/TourMap.web.tsx` — web fallback for map screen
- `artifacts/tourlove/constants/colors.ts` — design tokens (warm coral + gold palette)

## Architecture decisions

- **Platform-specific map component**: `TourMap.native.tsx` + `TourMap.web.tsx` so react-native-maps is never bundled for web (Metro resolves by platform extension).
- **No tabs UI**: `(tabs)/` is used as a route group only; `(tabs)/_layout.tsx` renders a plain `Stack` with no tab bar visible.
- **Code in DB, not URL**: share codes are 6-char alphanumeric strings stored in the `tours` table (unique index); recipients look them up via `GET /api/tours/by-code/:code`.
- **In-memory tour context**: received tour is stored in `TourContext` (React context) for the navigation session — no AsyncStorage needed.
- **Dynamic compass**: `CompassArrow` uses `Location.watchHeadingAsync` for device heading + Haversine formula for bearing; smooth animation with `Animated.spring`.

## Product

**Create flow**: Enter tour title + creator name → tour created in DB with 6-char code → tap map to pin waypoints (title + message per stop) → share the code.

**Receive flow**: Enter code → fetch tour by code → GPS compass guides to each stop → "I'm Here!" unlocks (within 50m) → tap to reveal message → continue to next stop → completion screen.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Do NOT add `react-native-maps` to `app.json` plugins — it crashes the app in Expo Go.
- Always run codegen after editing `openapi.yaml`: `pnpm --filter @workspace/api-spec run codegen`
- `react-native-maps@1.18.0` is pinned for Expo Go compatibility (newer versions require a dev build).
- `expo-clipboard@55.0.13` is installed; Expo warns about version mismatch but it works fine.
- The (tabs) directory is a route group only — do not add Tabs.Screen components there.
- `setBaseUrl` must be called at module level in `_layout.tsx`, not inside a component.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
