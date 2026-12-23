# Valorant College Auction

A real-time collegiate **VALORANT** player auction platform built with React, TypeScript, Tailwind CSS, and Supabase (with a full offline/localStorage mode for testing and demos).

## Features

- **Live Auction Room (`/live`)**:
  - **45-Second Scouting Phase**: Each lot opens with a 45-second scouting countdown where bidding is locked on the server so teams can review the player and their Tracker.gg profile before bidding opens (admins can pause, resume, or skip scouting).
  - **Real-Time Bidding & Anti-Sniping**: Tiered bid increments, automatic timer extensions on late bids, server-clock synchronization (`get_server_time`), and concurrent bid protection (`FOR UPDATE` + advisory locks in PostgreSQL).
  - **Live Feed & Bid Ladder**: Instant bid history, team budget bars, and upcoming queue.
- **Role-Based Access**:
  - **Team Leaders & Admins** can access `/live`, `/teams`, `/players`, and `/results`.
  - **Auction Admins** have full control in `/admin` (Live Control, Players & Pool, Teams & Budgets, Leaders, Bids & Ledger, and Settings).
- **Player Pool (`/players`) & Tracker.gg Integration**:
  - Filter by status, role (`Duelist`, `Controller`, `Initiator`, `Sentinel`, `Flex`), search by IGN/name/college/rank, and sort by queue order, base price, or sale price.
  - Rank icons (`public/ranks/`), optional K/D display, and validated HTTPS `tracker.gg` profile links.
- **Teams & Results (`/teams`, `/results`)**:
  - Team rosters, remaining budgets, squad progress, top signings, and unsold pool tracking.
- **CSV Import & Templates**:
  - Bulk import players (`public/players-template.csv`) and team leaders (`public/leaders-template.csv`) with automatic rank-based pricing and team matching.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Framer Motion / Motion, GSAP, Lenis, Lucide Icons
- **Backend**: Supabase (PostgreSQL, Row-Level Security, RPC functions, Realtime `postgres_changes`, Edge Function `admin-manage-leader`)
- **Testing**: Vitest

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Environment setup

By default, if Supabase environment variables are not set, the app runs in **Local Mode** (persisting state in `localStorage` with seeded demo data).

To connect to Supabase, copy `.env.example` to `.env.local` and fill in your project credentials:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 3. Database migrations (Supabase mode)

Apply the SQL migrations in `supabase/migrations/` (`001_schema.sql` through `008_remove_role_limits.sql`):

```bash
npx supabase db push --remote=<your-project-ref>
```

Deploy the leader management Edge Function if creating/updating leader logins from the admin console:

```bash
npx supabase functions deploy admin-manage-leader --project-ref <your-project-ref>
```

### 4. Run locally

```bash
npm run dev
```

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — Type-check (`tsc -b`) and build production bundle (`dist/`)
- `npm run preview` — Preview production build locally
- `npm test` — Run Vitest unit and integration tests

## Deployment

Includes SPA fallback rewrites in `vercel.json` and `public/_redirects` for clean client-side routing on refresh across Vercel, Netlify, and Cloudflare Pages.
