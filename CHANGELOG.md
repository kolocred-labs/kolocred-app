# Changelog

All notable changes to this repo are recorded here. The format follows Keep a Changelog.

## [Unreleased]

### Added (M0 bootstrap)

- `docs/SCREENS.md` with every screen, shared behaviour, the contract error messages and configuration, each marked with its milestone; `docs/DESIGN.md` with the contribution-card direction and a palette that passes WCAG AA.
- Expo SDK 58 project with strict TypeScript, Expo's ESLint config and Vitest.
- Exact `bigint` amount formatting and parsing, address grouping, testnet-only network and contract id configuration, and plain-language messages for `circle` and `factory` errors, all with tests.
- Design tokens with a contrast test, KoloCred icons, and the welcome screen with an example contribution card.
- CI: lint, typecheck, tests, a web bundle, `npm audit` and a gitleaks history scan, with actions pinned to commit SHAs.
- Apache-2.0 licence and Contributor Covenant code of conduct.
