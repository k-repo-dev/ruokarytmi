# <project-name>

<One paragraph: what this project is and who it is for.>

## Commands

Run from the repo root. Node version is pinned in `.nvmrc`; pnpm in `packageManager`.

```sh
pnpm install                 # install (asks first)
pnpm check                   # format:check + lint + typecheck + test: run before every commit
pnpm test                    # unit + property tests (Vitest) in all packages
pnpm --dir <pkg> test        # one package, e.g. pnpm --dir packages/core test
pnpm test:e2e                # Playwright end-to-end tests
pnpm lint                    # ESLint, zero warnings allowed
pnpm typecheck               # tsc --noEmit in every package
pnpm format                  # Prettier write (the edit hook already formats edited files)
pnpm build                   # build all packages
```

## Workflow

Follow the `issue-workflow` skill: lowest-numbered open issue labeled `ready`, one branch per
issue (`feature/` `fix/` `ci/` `docs/` `perf/`), implement with tests, run `pnpm check`,
commits prefixed with the branch name, PR body starting `Close #n.`, then stop for review.

## Layout

```
packages/core/   <pure domain logic, no I/O: runs in browser and server>
apps/web/        <frontend>
apps/api/        <backend>
```

<Add one line per directory that matters. Say which package may import which.>

## Conventions

- TypeScript strict (see `tsconfig.base.json`); no `any`, no non-null `!` without a comment
  explaining why it is safe.
- Validate all untrusted data at the boundary with <validation library> (API responses, AI
  output, storage reads). Inside the boundary, trust the types.
- Pure functions in `packages/core`; side effects only in `apps/`.
- Minimal comments: public API docs (TSDoc) and tool directives only. Reasoning goes in the PR.
- <Naming, error-handling style, i18n rules: fill in per project.>

## Tests

- Unit tests next to the code: `foo.ts` → `foo.test.ts`.
- Property tests (`fast-check`) for invariants, e.g. "<example invariant for this project>".
  `fc.assert` returns a Promise: always `await fc.assert(...)` inside an `async` test.
- Prefer differential tests against a reference implementation: <reference for this project>.
- Every bug fix starts with a failing test.
- Decided edge-case behaviour is listed here, so tests can check it:
  - <decision 1>

## Ground rules

- Change only what the issue needs. Report other problems instead of fixing them.
- Never edit CI, hooks, lint/format/tsconfig or wrangler config without asking.
- Never commit secrets; `.env*` and `.dev.vars` are git-ignored and must not be read.
- Never touch `main` directly.
