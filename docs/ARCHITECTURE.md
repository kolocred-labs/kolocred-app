# Architecture: kolocred-app

How this repo fits into KoloCred and how it is built inside. Update it in the same pull request as any change that adds a component, a dependency between repos, or a trust boundary.

## The project as a whole

```mermaid
flowchart LR
  Members[Member wallets] -->|join / contribute| Circle
  Organizer -->|create / start| Factory
  Factory -->|deploys| Circle
  Circle -->|record| Ledger[record contract]
  CreditAPI[credit-api] -->|reads events + records| Ledger
  Lender -->|consented query| CreditAPI
  App[kolocred-app] --> Factory
  App --> Circle
```

| Repo | What it is |
| --- | --- |
| [`kolocred-contracts`](https://github.com/kolocred-labs/kolocred-contracts) | Soroban smart contracts (Rust) |
| [`kolocred-app`](https://github.com/kolocred-labs/kolocred-app) | Mobile app (React Native, Expo) |
| [`kolocred-credit-api`](https://github.com/kolocred-labs/kolocred-credit-api) | TypeScript service (Fastify, PostgreSQL) |

This repo: **kolocred-app** (Mobile app (React Native, Expo)).

## Inside this repo

| Component | Path | Responsibility | M |
| --- | --- | --- | --- |
| Entry | `index.ts`, `App.tsx` | Register the app; M0 shows the welcome screen | M0 |
| Formatting | `lib/format.ts` | Exact `bigint` amounts, address grouping and shortening | M0 |
| Network | `lib/stellar.ts` | The only module that knows the network: testnet-only config and contract ids; M3 adds signing and contract calls | M0 |
| Error messages | `lib/errors.ts`, `messages/en.json` | Plain-language messages for `circle` and `factory` error codes | M0 |
| Design tokens | `lib/theme.ts` | Palette, type scale, spacing, status colours and symbols | M0 |
| Screens | `app/` (Expo Router) | The screens in `docs/SCREENS.md` | M3 |
| Credit API client | `lib/credit-api.ts` | SEP-10 sign-in, consents, access log | M3 |

## Data flow

A member pays this round (M3):

1. My circles reads each circle's round, due time and whether this member has paid (`lib/stellar.ts`, contract views).
2. Contribute shows the amount and whether it is on time or late now, from `due_at(round)`.
3. On confirm, `lib/stellar.ts` builds `circle.contribute(member)`, simulates it, signs it with the member's key and submits it.
4. The circle moves the USDC into the pot and logs the outcome to the `record` contract; the screen shows the new box on the contribution card once the transaction is confirmed.

## Trust boundaries

| Boundary | What crosses it | How it is checked |
| --- | --- | --- |
| Member to contract | signed invocation | `require_auth` on the member in the contract; the app simulates first and shows the outcome |
| App to Stellar RPC | reads and submissions over HTTPS | testnet passphrase and contract ids validated at start (`readNetworkConfig`) |
| App to credit API (M3) | SEP-10 sign-in, SEP-53 signed consents | the API verifies signatures; the app shows the exact consent text before the member signs |
| Build to app | `EXPO_PUBLIC_` variables | public values only; never a secret key |

## State

| Where | What is stored | Who can change it |
| --- | --- | --- |
| Chain | circles, contributions, the savings record | contracts only, with the member's signature |
| Phone (M3) | the member's key (decided in M3), circle names | the member |
| Credit API | consents, access log | the member (consents), the API (log) |

## External dependencies

| Dependency | Used for | What happens if it is down |
| --- | --- | --- |
| Stellar RPC (testnet) | reads, simulation, submission | screens show the last loaded state and say they cannot reach the network; nothing is submitted |
| Credit API (M3) | consents and access log | the consents screens say so; circles keep working |

## Deployment

Testnet only until the mainnet milestone. Contract ids are recorded in `deployments/testnet.json` in the contracts repo.
