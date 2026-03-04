# Contributing

## Setup

- Use a recent Node.js LTS release.
- Use `pnpm` as package manager.

```bash
pnpm install
```

## Local Development

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Project Structure

- `src/` - library source code
- `__tests__/` - automated tests

## Pull Request Checklist

- Add or update tests for behavior changes.
- Keep public API backward compatible unless release notes explicitly call out a breaking change.
- Update `README.md` when user-facing behavior changes.
- Ensure `pnpm typecheck`, `pnpm test`, and `pnpm build` pass locally.

## Versioning and Releases

- Follow semantic versioning.
- Document notable changes in `CHANGELOG.md`.
- Keep deprecated API aliases documented until a major release removes them.
