# Lovaura

Digital wedding invitations: a mobile wedding website, a QR code and an owner dashboard.
Product context, plan and decisions live in [business/](business/README.md).

## Workspace

| Path | What | Port |
|---|---|---|
| `apps/web` | Next.js App Router website (TypeScript, Tailwind) | 3000 |
| `apps/api` | Express 5 API, routes under `/api/v1` | 3900 |
| `packages/contracts` | Shared Zod schemas and types | – |

## Requirements

- Node.js 24 (see `.nvmrc`) and npm 11. `engine-strict` blocks other Node versions.
- Docker Desktop (for local Postgres and object storage, from P02).

## Start on Windows (PowerShell)

```powershell
cd C:\Users\<you>\Desktop\lovora
npm ci                 # install exactly what package-lock.json says
Copy-Item .env.example .env   # first time only; fill DATABASE_URL and S3_* using the comments inside
npm run infra:up       # start Postgres 17 + local S3 in Docker (needs Docker Desktop running)
npm run infra:check    # optional: verify storage and database (all lines PASS)
npm run dev            # web on http://localhost:3000, API on http://localhost:3900
```

Check it works:

```powershell
Invoke-RestMethod http://127.0.0.1:3900/api/v1/health/live   # data.status = ok
Start-Process http://127.0.0.1:3000                          # landing placeholder
```

Stop with `Ctrl+C`. If you see `Port 3000/3900 ... already in use`, another copy is already running: close it first.
`npm run infra:down` stops the containers and keeps their data.

## Quality scripts

```powershell
npm run lint        # ESLint
npm run typecheck   # TypeScript, every workspace
npm test            # Vitest (unit and smoke tests)
npm run build       # production build of contracts, API and web
```

`npm test` runs through `scripts/vitest.mjs`, which fixes a Windows issue where a terminal path starting
with lowercase `c:\` makes Vitest load twice. Use `npm test` rather than calling `npx vitest` directly.
