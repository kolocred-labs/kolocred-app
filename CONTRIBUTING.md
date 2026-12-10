# Contributing to kolocred-app

1. Pick an open issue and ask to be assigned. One contributor per issue at a time; an issue is unassigned after 48 hours without a draft pull request.
2. Read the issue's "Where the change goes" and "Acceptance criteria". Change only the editable files it lists.
3. Branch from the default branch: `<type>/<issue-number>-<short-name>`.
4. Commit with Conventional Commits: `type(scope): description`.
5. Run the local checks:

```bash
npm ci
npm run lint
npm run typecheck
npm test
```

6. Open a pull request with `Closes #<issue>`, what changed, and how you tested it.

Maintainers aim to review within 24 hours during Drips Wave weeks. Read [`docs/standards/05-waves-and-issues.md`](docs/standards/05-waves-and-issues.md) for how issues and complexity points work here.

## Writing screen component tests

Screen tests live in `test/screens/*.test.tsx` and run as part of `npm test` (`vitest run`):

1. Mock `@/lib/stellar` with `vi.mock("@/lib/stellar", ...)` so reads and transactions never touch the network.
2. Render the screen with `renderScreen(<MyScreen ... />, { session, navigation })` from `test/screens/harness`.
3. Query text and buttons (`screen.text()`, `screen.findButton(label)`), trigger interactions with `await screen.press(label)`, and assert the rendered copy, disabled state, and mocked `lib/stellar` calls.
