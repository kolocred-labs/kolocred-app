# kolocred-app

The mobile app of **KoloCred**, for members and organizers of savings circles (Ajo, Esusu, chama, tontine) on Stellar.

Members save with people they know: everyone pays the same USDC amount each round and one member takes the pot. The app keeps the contribution card on chain, where nobody can change it afterwards, and lets the member choose which lender may see their savings record.

## What makes KoloCred different

Other savings-circle apps run the circle. KoloCred also keeps the **record**: every round, on time, late or missed, is written by the circle itself to an append-only contract that no admin can edit. The member shares it with a lender by signing a consent they can revoke, and sees every time a lender looked. See [`kolocred-contracts`](https://github.com/kolocred-labs/kolocred-contracts) and [`kolocred-credit-api`](https://github.com/kolocred-labs/kolocred-credit-api).

## Status

| Milestone | State |
| --- | --- |
| M0 bootstrap: screens spec, design, Expo project, welcome screen, CI | done |
| M1 contracts, M2 credit API | in their repos |
| M3 this app: create, join, contribute, record and consents on a phone against testnet | planned |
| M4 Wave-ready | planned |

The M0 app shows the welcome screen with an example contribution card. Testnet only. See [`HANDOFF.md`](HANDOFF.md) for the current state and the next step.

## Quick start

Requirements: Node.js 22 or later and npm 10. To run on a phone, install Expo Go.

```bash
git clone https://github.com/kolocred-labs/kolocred-app.git
cd kolocred-app
npm ci
cp .env.example .env   # testnet defaults; contract ids stay empty until the contracts' M1
npm start              # scan the QR code with Expo Go, or press w for the web version
```

## Checks

The same checks run in CI on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npx expo export --platform web   # bundles the app, catching import and asset errors
```

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md). Change `docs/SCREENS.md` first, in its own commit, then the code and tests. Colours and sizes come from `lib/theme.ts` only ([`docs/DESIGN.md`](docs/DESIGN.md)). Report security problems privately through the Security tab ([`SECURITY.md`](SECURITY.md)).

## Documents

| Document | What it holds |
| --- | --- |
| [`docs/SCREENS.md`](docs/SCREENS.md) | This app's specification: screens, shared behaviour, error messages |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Design direction, palette with contrast, type and copy |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Components, trust boundaries and state |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Dated decisions |
| [`docs/PRD.md`](docs/PRD.md) | What the product must do and for whom |
| [`docs/PROJECT_PLAN.md`](docs/PROJECT_PLAN.md) | Every repo, milestones and starter issues |
| [`docs/standards/`](docs/standards/) | Engineering standards shared by every KoloCred repo |

## Other KoloCred repos

- [`kolocred-contracts`](https://github.com/kolocred-labs/kolocred-contracts): Soroban contracts for circles and the savings record (Rust)
- [`kolocred-credit-api`](https://github.com/kolocred-labs/kolocred-credit-api): indexes the record and serves it to lenders with the member's consent (TypeScript, Fastify, PostgreSQL)

## Licence

[Apache-2.0](LICENSE).
