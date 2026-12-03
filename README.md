# Sahl DZ (`easy-stock-dz`)

Shared PC Desktop & Web POS, Inventory, and Algerian Invoicing Suite.

## Structure

- `apps/web` — Web application & marketing site (`@sahl/web`)
- `apps/desktop` — Electron desktop application (`@sahl/desktop`)
- `apps/api` — Backend API (`@sahl/api`)
- `packages/shared` — Shared domain types, fiscal/tax helpers, inventory & licensing (`@sahl/shared`)
- `packages/db` — Database schema, seed, and repository (`@sahl/db`)

## Development

```bash
npm install
npm run dev:web
npm run dev:api
npm run dev:desktop
```

## Build & Test

```bash
npm run build
npm run test
npm run typecheck
```

## Deployment

Pushes to `main` automatically build `@sahl/shared` and `@sahl/web` (`build:site`) and deploy `apps/web/dist-site` to Firebase Hosting (`easy-stock-dz`) via [.github/workflows/firebase-deploy.yml](.github/workflows/firebase-deploy.yml).
