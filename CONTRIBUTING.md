# Contributing

Thank you for helping. This page says how to set up, what a change needs, and how we review it.

## Set up
1. Install Node 24 and pnpm 10 on Windows 10 or 11.
2. Run `pnpm install`.
3. Run `pnpm dev` to start the app from source.

## Before you open a pull request
Run the full gate and make it pass:

```
pnpm gate
```

It runs `pnpm typecheck`, `pnpm lint` (ESLint and the rules lint), `pnpm test` and the end-to-end tests. Run `pnpm format` to format your files.

## What every change needs
- Tests for new logic. A parser change needs a fixture test. A UI change needs a smoke test or an end-to-end check.
- No skipped tests and no flaky tests. Fix a flaky test you find, even when your change did not cause it.
- Screenshots of any new or changed panel and page, checked for clipped text, overlap, alignment and spacing.
- Docs: update the tool's README and `docs/features/<tool>.md`.

## Code rules
- TypeScript strict. No `any` without a reason in a comment.
- Comments are one line, two at most. Write what the code does now, in the present tense.
- Never use the em dash character. Use a plain dash.
- Colors come from the theme tokens only.
- Follow the design rules in [docs/plugin-guide.md](docs/plugin-guide.md).
- Remove temporary debug lines before you commit.

## Fair play
A change must keep to GGG's third-party tool policy: one game action per key press, no automation, no memory access. If your tool sends anything to the game, add a row to [docs/policy-checklist.md](docs/policy-checklist.md) and explain the action in the pull request.

## Game data
Game data comes from RePoE, poe.ninja or the official trade API at runtime. Do not copy data from other tools without permission from their authors.

## Write a new tool
Read [docs/plugin-guide.md](docs/plugin-guide.md). A tool is a folder in `plugins/` with a manifest, a main side, a UI side, tests and docs.

## Report a bug or ask for a feature
Use the issue templates. For a security problem, follow [SECURITY.md](SECURITY.md) instead.
