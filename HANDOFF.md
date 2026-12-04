# Handoff

The state of this repo for whoever works on it next, human or agent. Rewrite this file at the end of every working session; do not append a diary. Keep it under one screen.

Last updated: 2026-12-04

## Status

Owner accounts: the GitHub organization `kolocred-labs` has two owners, **OTimileyin** and **Pafekzy**. Work done by agents for OTimileyin is committed as `OTimileyin <279148355+OTimileyin@users.noreply.github.com>`; Pafekzy commits his own work under his own account. No AI co-author lines; merges are done locally (`docs/standards/11-wave-launch.md`, Part A).

M0 bootstrap is done: `docs/SCREENS.md` and `docs/DESIGN.md` are complete, the Expo app shows the welcome screen with an example contribution card, the `lib/` modules have tests, and CI runs lint, typecheck, tests, a web bundle, `npm audit` and a gitleaks scan.

## Done in the last session

- Screens spec (every screen with reads, writes and milestone; error messages for `circle` and `factory`; configuration) and design (contribution card, palette with contrast).
- `lib/format.ts`, `lib/stellar.ts` (factory and record ids), `lib/errors.ts`, `lib/theme.ts`, `messages/en.json`, `App.tsx`, icons.
- Decisions: Expo and test stack, visual identity, per-contract error messages, licence.

## In progress

- Nothing uncommitted.

## Next step

M3 waits for the contracts' M1 (testnet ids) and the credit API's M2. First decide where the member's key lives (on the phone behind its lock, as the owners' other Expo app does, or a wallet app through SEP-7) and record it in `docs/DECISIONS.md`; then Expo Router screens in the order of `docs/SCREENS.md`.

## Open questions

- Which repos or issues Pafekzy takes on, so two people never change the same files at once.
- Key custody for members (above).

## Things that will bite you

- Savings circles are already well covered in Drips Wave (Ajosave, OpenAjo, CircleUp, Moistello, EsuStellar and others). KoloCred stands out on the record and consented lender access: the record and consent screens matter more than circle features.
- Use npm 10 (`npx npm@10 install`) when changing dependencies, so the lockfile stays version 3 and CI's `npm ci` accepts it.
- `circle` and `factory` error codes overlap; always pass the contract to `contractErrorMessage`.

## Do not change without asking

- The repo and organization names, and the design direction in `docs/DESIGN.md`.
