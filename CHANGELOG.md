# Changelog

All notable changes to this repo are recorded here. The format follows Keep a Changelog.

## [Unreleased]

### Added (languages)

- Yoruba and Nigerian Pidgin (`messages/yo.json`, `messages/pcm.json`) beside English, read through `lib/i18n.ts`. The app starts in the phone's language when it is Yoruba or Pidgin; a choice on My savings record overrides it and is kept on the phone. A test fails when a language lacks a key, changes a placeholder, or has text that is not in composed form. The translations are drafts until a fluent speaker has checked them.

### Added (M3 member app)

- The member's key is made on the phone and kept in the secure store behind the screen lock; it signs transactions and SEP-53 consent messages. The web build keeps it in `localStorage` as a testnet preview.
- Typed `factory`, `circle` and `record` clients generated from the testnet contracts, and `scripts/generate-bindings.sh`.
- Circle reads in two requests from the circle's storage, with the contribution card derived as the contract's `paid` view does; balances; the savings record.
- Screens: Set up, My circles, Create circle, Join, Circle detail (start, pay, close the round, withdraw), Contribute, My savings record, Lender access and Who read my record.
- Circles kept on the phone with their names; share links (`?circle=`), opened after set-up on the web.
- Credit API client: SEP-10 sign-in, consents, access log.
- CI also bundles the Android app with Hermes.
- Checked on testnet from the web build: created a circle, joined, started, paid on time, closed a round with a missed member, and read the record.

### Added (M0 bootstrap)

- `docs/SCREENS.md` with every screen, shared behaviour, the contract error messages and configuration, each marked with its milestone; `docs/DESIGN.md` with the contribution-card direction and a palette that passes WCAG AA.
- Expo SDK 58 project with strict TypeScript, Expo's ESLint config and Vitest.
- Exact `bigint` amount formatting and parsing, address grouping, testnet-only network and contract id configuration, and plain-language messages for `circle` and `factory` errors, all with tests.
- Design tokens with a contrast test, KoloCred icons, and the welcome screen with an example contribution card.
- CI: lint, typecheck, tests, a web bundle, `npm audit` and a gitleaks history scan, with actions pinned to commit SHAs.
- Apache-2.0 licence and Contributor Covenant code of conduct.
