# Handoff

The state of this repo for whoever works on it next, human or agent. Rewrite this file at the end of every working session; do not append a diary. Keep it under one screen.

Last updated: 2026-12-04

## Status

Owner accounts: the GitHub organization `kolocred-labs` has two owners, **OTimileyin** and **Pafekzy**. Work done by agents for OTimileyin is committed as `OTimileyin <279148355+OTimileyin@users.noreply.github.com>`; Pafekzy commits his own work under his own account. No AI co-author lines; merges are done locally (`docs/standards/11-wave-launch.md`, Part A).

M3 is done: every screen in `docs/SCREENS.md` marked M3 works against the testnet contracts. Checked from the web build on 2026-12-04: set up an account, created circle `CAT3P4G2ZV6EUYCV7FJP4SEJVUOMGFTVSM2SYGWH2ZYZWJK4JEZ4U2IH`, joined, started, paid round 1 on time, closed it with one member missed, and read the record. Lender access needs the credit API's M2 (Pafekzy, branch `m2-credit-api`); its client is tested against a fake API that checks SEP-10 and SEP-53 as the spec says.

The web build is live at https://kolocred-app.vercel.app (Vercel account `otimileyin`, project `kolocred-app`), published from `npx expo export --platform web` with the `.env.example` values. To republish: export, then run `vercel deploy --prod` from the export folder linked to that project. Share links there use that address.

## Done in the last session

- Decisions: the key on the phone; own navigation; circles listed on the phone; testnet XLM; reading circle storage directly.
- `lib/keys.ts` (SEP-53 signing), `lib/circle.ts`, `lib/stellar.ts` reads and transactions, `lib/saved-circles.ts`, `lib/credit-api.ts`, `lib/time.ts`, generated clients in `lib/contracts/`.
- All M3 screens, CI Android bundle, README, ARCHITECTURE, CHANGELOG.

## In progress

- Nothing uncommitted.

## Next step

1. Once the credit API is hosted, set `EXPO_PUBLIC_CREDIT_API_URL`, register a test lender and grant a consent from the app.
2. M4 Launch: Wave issues for this repo (see "Open questions"), threat model links, readiness check.

## Open questions

- Good Wave issues: revoke consent (`DELETE /consents/:id`), key backup and recovery, SEP-7 signing for members with a wallet app, rebuild My circles from the credit API's index, a reminder a day before a round closes, component tests for screens, IBM Plex Mono bundled, a QR code for share links.

## Things that will bite you

- Use npm 10 (`npx npm@10 install`) when changing dependencies, so the lockfile stays version 3.
- `circle` and `factory` error codes overlap, and in `join` and `contribute` codes 10 and 13 come from the asset contract: see `PAYMENT_OVERRIDES` in `lib/stellar.ts`.
- `lib/circle.ts` depends on the circle's storage layout in `kolocred-contracts/SPEC.md`. A contract change to storage must update it.
- The phone's clock decides when Close the round appears; the ledger's clock may be a few seconds behind, so an early press shows "This round is still open".
- Fast Refresh in development resets the screen stack to My circles.

## Do not change without asking

- The repo and organization names, and the design direction in `docs/DESIGN.md`.
