# SpendWise — Take control of your money

**100% Offline-First Personal Finance and Family Finance Management PWA** built with Next.js App Router, Tailwind CSS, Recharts, and Dexie.js (IndexedDB) — running completely locally in your browser with **zero online sync**.

## Workspace Structure

```
spendwise/
├── apps/
│   ├── web/        # Next.js 15 App Router PWA + Dexie.js IndexedDB local engine
│   └── api/        # Optional reference Express API + Vitest/Supertest suite
├── packages/
│   ├── database/   # Drizzle PostgreSQL schema & migrations (optional API)
│   ├── shared/     # UUIDv7, FX math, RBAC, plan limits
│   ├── types/      # Shared TypeScript DTOs
│   └── validation/ # Shared Zod schemas
└── docs/
```

## Quick Start (100% Offline PWA)

1. **Install dependencies & build shared packages:**
   ```bash
   pnpm install
   pnpm --filter @spendwise/types --filter @spendwise/shared --filter @spendwise/validation build
   ```

2. **Start the Offline PWA:**
   ```bash
   pnpm dev:web
   ```
   Open `http://localhost:3010` — all data is stored locally in IndexedDB with zero external network sync.

## Seeded Local Demo Accounts
- **Personal + Pro + Family Owner:** `alex@spendwise.app` / `SpendWise123!`
- **Family Member:** `maya@spendwise.app` / `SpendWise123!`
- **System Admin:** `admin@spendwise.app` / `AdminPass123!`

## Testing
- **Unit & Validation Tests:** `pnpm test`
- **Playwright Offline E2E Tests:** `pnpm test:e2e`
