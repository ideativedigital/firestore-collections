# @ideative/firestore-collections

[![Documentation](https://img.shields.io/badge/docs-GitHub%20Pages-blue)](https://ideativedigital.github.io/firestore-collections)

Typed Firestore collection utilities for web and admin SDKs, plus an optional Zustand store layer.

## Documentation

- [firestore-collections docs](https://ideativedigital.github.io/firestore-collections)

## Features

- Typed collection definitions with `colDef(...)` and registry inference.
- Frontend collection helpers (`/client`) with Zod parsing and timestamp conversion.
- Admin collection helpers (`/admin`) with matching typed APIs.
- Zustand helpers (`/zustand`) for common list CRUD flows with live snapshots.

## Installation

```bash
pnpm add @ideative/firestore-collections firebase zod
```

Install optional peers depending on your usage:

- Frontend client + Zustand store: `react`, `zustand`, `use-sync-external-store`
- Admin collections: `firebase-admin`

## Quick Start

## Design Philosophy

Declare your Firestore domain once (collection paths + schemas), then reuse that single registry in both runtimes:

- frontend with `mkFirestoreFrontCollections`
- backend/admin with `mkFirestoreAdminCollections`

This keeps data contracts aligned across app layers and avoids duplicated model definitions.

It is especially well-suited for monorepos where Expo/React Native and backend or Next.js projects share one domain registry.

### 1) Define your collection registry

```ts
import { colDef } from "@ideative/firestore-collections";
import { z } from "zod";

const User = z.object({
  email: z.string().email(),
  createdAt: z.date(),
});

export const CollectionsDef = {
  users: colDef("users", User),
  drivers: (companyId: string) =>
    colDef(`companies/${companyId}/drivers`, User),
};
```

### 2) Build frontend collections

```ts
import { getFirestore } from "firebase/firestore";
import { mkFirestoreFrontCollections } from "@ideative/firestore-collections/client";

const db = getFirestore(app);
export const Collections = mkFirestoreFrontCollections(db, CollectionsDef);

const users = await Collections.users.docs();
```

### 3) Build admin collections

```ts
import { getFirestore } from "firebase-admin/firestore";
import { mkFirestoreAdminCollections } from "@ideative/firestore-collections/admin";

const adminDb = getFirestore(adminApp);
export const AdminCollections = mkFirestoreAdminCollections(
  adminDb,
  CollectionsDef
);

const createdId = await AdminCollections.users.create({
  email: "a@b.com",
  createdAt: new Date(),
});
```

### 4) Optional Zustand store

```ts
import { createFeuerStore } from "@ideative/firestore-collections/zustand";

const [useUsersStore] = createFeuerStore(Collections.users);

await useUsersStore.getState().fetch();
```

## API Surface

### Root export (`@ideative/firestore-collections`)

- `colDef`
- Collection registry and definition types
- Firestore doc helper types
- Generic serializer type

### Client export (`@ideative/firestore-collections/client`)

Key exports:

- `mkFirestoreFrontCollections`
- `makeFeuerCollection`
- `zodFirestoreConverter`
- `convertObjectToTimestamps` / `convertObjectFromTimestamps`

Collection helpers include:

- Read: `docs`, `get`, `exists`, `query`, `count`, `search`
- Write: `create`, `update`, `upsert`, `delete`
- Live subscriptions: `onSnapshot`, `onDocSnapshot`, `onQuerySnapshot`

### Admin export (`@ideative/firestore-collections/admin`)

Key exports:

- `mkFirestoreAdminCollections`
- `makeAdminCollection`

Collection helpers include:

- Read: `docs`, `getOne`, `getOrCreate`, `exists`, `query`
- Write: `create`, `update`, `delete`

### Zustand export (`@ideative/firestore-collections/zustand`)

Key exports:

- `createFeuerStore` (canonical)
- `createFueurStore` (backward-compatible alias)

Store methods include:

- Lifecycle: `init`, `fetch`, `setSearch`
- Mutations: `update`, `upsert`, `create`, `remove`, `merge`
- UI helpers: `toggleForm`, `isFetching`, `isInitialized`

## Design Notes

- Zod schemas validate and shape collection data on reads/writes.
- Timestamp conversion supports nested structures and common Firestore sentinel patterns.
- Store design favors simple, reusable CRUD data flows over framework-specific abstractions.

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

### Docs site

```bash
pnpm docs:dev
pnpm docs:build
pnpm docs:preview
```

See `CONTRIBUTING.md` for development and release workflow details.

## Publish Checklist

```bash
pnpm typecheck
pnpm test --coverage
pnpm build
```

- Bump version in `package.json`
- Create and push tag `vX.Y.Z` (publish workflow runs on version tags)

## License

MIT
