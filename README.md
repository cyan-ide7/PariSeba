# Pariseva

Home and hyperlocal services platform built as a TypeScript monorepo.

## Platform Demo

[![Pariseva Platform Demo](./mockups/pariseva-demo-preview.gif)](./pariseva-platform-demo.mp4)

> **▶ [Watch / Download Full 1080p Demo Video with Audio (`pariseva-platform-demo.mp4`)](https://github.com/cyan-ide7/PariSeba/raw/main/pariseva-platform-demo.mp4)** · 45s showcase covering the **Customer App**, **Partner App**, and **Admin Operations Console**.

## Workspace layout

- `apps/api` — Node.js + Express + Prisma + PostgreSQL backend
- `apps/admin` — React + Vite Admin Portal
- `apps/customer` — React Native (Expo) Customer App
- `apps/partner` — React Native (Expo) Partner App
- `packages/shared` — Shared TypeScript types, Zod validation schemas, and typed API client
- `infra/` — Docker Compose, proxy, and infrastructure configs
- `docs/` — API specs, runbooks, and project documentation

## Prerequisites

- Node.js `>= 22` and npm `>= 10`
- Docker & Docker Compose (for PostgreSQL, Mailpit, and containerized API)
- Expo Go / Android Emulator / iOS Simulator (for mobile apps)

## Quick start

1. Copy `.env.example` to `.env`:

   ```bash
   cp .env.example .env
   ```

2. Install dependencies across all workspaces:

   ```bash
   npm install
   ```

3. Build `@pariseva/shared` and generate Prisma Client:

   ```bash
   npm run build --workspace=@pariseva/shared
   npm run prisma:generate --workspace=@pariseva/api
   ```

4. Start PostgreSQL, Mailpit, and the API via Docker Compose:

   ```bash
   npm run docker:up
   ```

   - API health: `http://localhost:4000/v1/health`
   - Mailpit UI: `http://localhost:8025`
   - PostgreSQL: `localhost:5432`

5. Start the frontends (in separate terminals):

   ```bash
   npm run dev:admin         # http://localhost:5173
   npm run dev:customer:web  # http://localhost:8081 (or npm run dev:customer for mobile)
   npm run dev:partner:web   # http://localhost:8082 (or npm run dev:partner for mobile)
   ```

   All three frontends call `GET /v1/health` and show the backend health status (`OK`).

## Verification

Run the full check (build, lint, formatting, type-checking, and tests) with one command:

```bash
npm run verify
```

## Notes for Mobile Emulators

When running the Expo apps on an Android emulator or physical phone, set `EXPO_PUBLIC_API_URL` in `.env` (or `apps/customer/.env` / `apps/partner/.env`):

- Android emulator: `http://10.0.2.2:4000`
- Physical phone on LAN: `http://<your-computer-lan-ip>:4000`
- Web / iOS simulator: `http://localhost:4000`
