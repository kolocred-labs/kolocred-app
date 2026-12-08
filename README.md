# kolocred-app

<p align="center">
  <img src="https://raw.githubusercontent.com/kolocred-labs/.github/main/brand/kolocred-labs-logo.svg" alt="KoloCred Labs logo" width="180" />
</p>

The mobile app of **KoloCred**, for members and organizers of savings circles (Ajo, Esusu, chama, tontine) on Stellar.

Members save with people they know: everyone pays the same amount each round and one member takes the pot. The app keeps the contribution card on chain, where nobody can change it afterwards, and lets the member choose which lender may see their savings record.

## Owner's Stellar education profile

[Pafekzy's public Stellar Quest education NFT profile](https://quest.stellar.org/profile/1287193992890683463) is included as an external education reference for this Stellar project. Verify any NFT or education details on the linked page; this link does not imply an endorsement, audit, or additional credential.

## What makes KoloCred different

Other savings-circle apps run the circle. KoloCred also keeps the **record**: every round, on time, late or missed, is written by the circle itself to an append-only contract that no admin can edit. The member shares it with a lender by signing a consent they can revoke, and sees every time a lender looked. See [`kolocred-contracts`](https://github.com/kolocred-labs/kolocred-contracts) and [`kolocred-credit-api`](https://github.com/kolocred-labs/kolocred-credit-api).

## Status

| Milestone | State |
| --- | --- |
| M0 bootstrap: screens spec, design, Expo project, welcome screen, CI | done |
| M1 contracts, M2 credit API | in their repos |
| M3 this app: create, join, contribute, record and consents against testnet | done |
| M4 Wave-ready | planned |

Testnet only. See [`HANDOFF.md`](HANDOFF.md) for the current state and the next step.

## Try it

**[kolocred-app.vercel.app](https://kolocred-app.vercel.app)**: the web build against testnet. It keeps your key in the browser, so use it for testing only.

## What works

Against the contracts on testnet (ids in [`.env.example`](.env.example)):

- **Set up:** the app makes a Stellar key on the phone, kept behind the phone's screen lock, and funds it with Friendbot. No name, phone number or ID.
- **Create a circle:** contribution, members in payout order, round length and late period; the app shows the circle's share link.
- **Join:** open a share link or paste the address, check the rules and pay one contribution as collateral.
- **Circle detail:** the contribution card (paid on time, late, missed per member and round), whose turn it is, the pot, your collateral and debt; start, pay, close the round and withdraw. It refreshes every 10 seconds.
- **My savings record:** on time, late, missed, total saved, circles completed and defaulted, read from the record contract.
- **Lender access** and **Who read my record:** grant a lender access with a consent signed on the phone (SEP-53) after SEP-10 sign-in, and see each read. These need [`kolocred-credit-api`](https://github.com/kolocred-labs/kolocred-credit-api) running; without it the screens say so.

Circles on testnet save in XLM so anyone can try one with Friendbot's test XLM ([`docs/DECISIONS.md`](docs/DECISIONS.md)).

### Try a circle in ten minutes

1. Run the app (below) and press **Get started**.
2. **Create a circle** with 3 members: you and two testnet accounts you control (for example `stellar keys generate friend-1 --network testnet --fund`). Choose 3-minute rounds and a 1-minute late period.
3. Have the two accounts join: `stellar contract invoke --id <circle> --source-account friend-1 --network testnet -- join --member <friend-1 address>`, or open the share link in a second browser profile.
4. Join in the app, **Start the circle**, pay, and watch the card fill in. Close each round once its late period ends.

## Quick start

Requirements: Node.js 22 or later and npm 10. To run on a phone, install Expo Go.

```bash
git clone https://github.com/kolocred-labs/kolocred-app.git
cd kolocred-app
npm ci
cp .env.example .env   # testnet contracts and defaults
npm start              # scan the QR code with Expo Go, or press w for the web version
```

## Checks

The same checks run in CI on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npx expo export --platform web       # bundles the app, catching import and asset errors
npx expo export --platform android --output-dir dist/android   # the native bundle, with Hermes
```

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md). Change `docs/SCREENS.md` first, in its own commit, then the code and tests. Colours and sizes come from `lib/theme.ts` only ([`docs/DESIGN.md`](docs/DESIGN.md)). Report security problems privately through the Security tab ([`SECURITY.md`](SECURITY.md)); known attacks and open problems are in the [threat model](https://github.com/kolocred-labs/kolocred-contracts/blob/main/docs/THREAT_MODEL.md).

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
