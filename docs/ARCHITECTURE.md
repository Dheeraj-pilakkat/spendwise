# SpendWise Architecture (100% Offline Local-First PWA)

## 1. Monorepo Topology
- `packages/types`: Shared TypeScript contracts & DTOs.
- `packages/shared`: Time-ordered UUIDv7 generator (`generateId`), exact decimal currency & FX math, RBAC hierarchy (`owner > admin > editor > viewer`), and plan limits.
- `packages/validation`: Shared Zod schemas used identically by React Hook Form and domain helpers.
- `apps/web`: Next.js App Router PWA operating **100% locally in the browser** via Dexie.js + IndexedDB (`spendwise_fully_offline_v1`) with zero online sync, Service Worker (`public/sw.js`) app-shell caching, local receipt Blob vault, offline FX table, and full JSON/CSV export.
- `packages/database` & `apps/api`: Optional local PostgreSQL / Express reference backend retained in the monorepo for standalone API testing.

## 2. Offline Storage & Privacy Model
- All user profiles, local sessions, personal/family workspaces, wallets, transactions, budgets, savings goals, recurring rules, FX rates, notifications, and receipt attachments live locally inside IndexedDB (`apps/web/src/lib/local-db.ts` and `local-service.ts`).
- No network requests or cloud synchronization occur at runtime.
- Users can export full account backups to JSON or transaction ledgers to CSV directly from the browser.
