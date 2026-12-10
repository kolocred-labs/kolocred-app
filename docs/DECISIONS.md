# Decisions

Architecture and product decisions for this repo, newest first. Add an entry whenever a choice is made that the PRD, SPEC or standards do not already settle. Never edit an old entry; if a decision changes, add a new entry that supersedes it.

## 2026-12-10: Local-only payment reminders with zero new dependencies

- Status: accepted
- Context: most missed Ajo payments are forgotten rather than refused. A reminder 24 hours and 1 hour before `dueAt` prevents accidental collateral loss without requiring any backend server or push tokens.
- Options: (a) run a server push service (violates no-personal-data / no-server rule); (b) schedule local-only reminders from pure contract state (`dueAt` and `owesThisRound`) through a pluggable `ReminderBackend` adapter.
- Decision: implement pure reminder planning in `lib/reminders.ts` (24h and 1h before `dueAt` for active circles where the member still owes; rounds shorter than 1 hour such as 5-minute testnet circles get no reminder). Store reminder preference (`unset | enabled | declined`) locally in AsyncStorage; prompt once after the member's first join with an explanation, respect refusal without prompting again, and provide a toggle in My record. Provide a zero-dependency local `ReminderBackend` (Web Notifications API on web, graceful no-op fallback where native notification plugins are not installed).
- Consequences: no server, no push tokens, no new dependencies; native Expo Notifications can be plugged into `ReminderBackend` without changing scheduling logic or tests.

## 2026-12-08: Public organization branding and education reference

- Status: accepted
- Context: the organization profile and project READMEs need a visible, factual pointer to the owner's Stellar education evidence for the Wave application.
- Decision: embed the shared KoloCred Labs SVG logo and link to the owner's public Stellar Quest education NFT profile, while making no additional credential, endorsement or audit claims.
- Consequences: the Quest page remains the source of truth for its contents; the organization avatar still has to be selected separately in GitHub settings.

## 2026-12-05: Circle screens read the circle's storage

- Status: accepted
- Context: a circle screen needs the config, status, round, pot, every member's money and the contribution card. Through the contract's views that is one simulation per value, and one per member and round for the card: 30 or more requests for a five-member circle, every 10 seconds.
- Decision: `lib/stellar.ts` reads the circle's instance storage and its `Paid(member, round)` entries with `getLedgerEntries`: two requests for any circle. `lib/circle.ts` decodes them and derives missed rounds the way the contract's `paid` view does. A contract whose storage does not decode, or whose record is not this app's record contract, is refused as "not a KoloCred circle".
- Consequences: the storage layout in `kolocred-contracts/SPEC.md` is part of what the app depends on. A contract change to circle storage must update `lib/circle.ts` in the same release; `test/circle.test.ts` holds the layout the app expects.

## 2026-12-05: Circles on testnet save in XLM

- Status: accepted
- Context: the contracts accept any Stellar Asset Contract. The test USDC in `kolocred-contracts/deployments/testnet.json` is issued by the owners' admin key, so a visitor to the web preview could not get any.
- Options: a faucet for the test USDC run by the owners; testnet XLM, which Friendbot gives every new account.
- Decision: the app creates circles in testnet XLM through its Stellar Asset Contract, set by `EXPO_PUBLIC_ASSET_CONTRACT_ID` and `EXPO_PUBLIC_ASSET_CODE`. Circles in another asset still open and work; amounts show that circle's code when it is the configured asset, and the raw unit otherwise.
- Reason: anyone can try a full circle in a few minutes with no help from the owners.
- Consequences: the record's `saved` adds up amounts in whatever asset each circle used. That is fine on testnet; mainnet needs one asset per record or a per-asset total (a contracts issue).

## 2026-12-05: Circles are found from the phone's own list

- Status: accepted
- Context: My circles needs the member's circles. The factory's `circle_created` event names the organizer but not the members, and Stellar RPC keeps events for about a week only.
- Options: scan events (misses older circles and invited members); ask the credit API (needs it running); keep a list on the phone.
- Decision: the phone keeps each circle the member created, joined or opened, with the name they gave it. A circle is added by its share link or address. The list holds no key and nothing secret.
- Consequences: a member on a new phone opens their circles again from the share links. Rebuilding the list from the credit API's index is a Wave issue.

## 2026-12-05: Own navigation, no router

- Status: accepted (supersedes the `app/` (Expo Router) row in `docs/ARCHITECTURE.md`)
- Decision: a small stack in `components/Navigation.tsx`, with Android's back button, as in the owners' other Expo app. Screens live in `screens/`.
- Reason: nine screens, no deep links on the phone yet; a router adds a dependency and file-based routing the app does not need. The web preview reads `?circle=` itself.

## 2026-12-05: The member's key lives on the phone, behind its lock

- Status: accepted
- Context: every circle action and every consent is signed by the member. Members in the target markets mostly do not have a Stellar wallet app.
- Options: a wallet app through SEP-7 links (most members would have to install and learn one first); the key made and kept on the phone.
- Decision: Set up makes a key on the phone and stores it with `expo-secure-store` (Android Keystore, iOS Keychain), readable only after the phone's fingerprint, face or PIN check. The secret is read only to sign, never shown or sent. The web build keeps it in the browser's `localStorage` and is a testnet preview only.
- Reason: a member can join a circle in one step; it is the same choice the owners made in their other Expo app, which has run on a real phone.
- Consequences: losing the phone loses the account. A backup and recovery screen, and SEP-7 signing for members who do have a wallet, are Wave issues. Signing code takes the key store as a parameter so it is tested without a phone.

## 2026-12-04: Expo SDK 58, Vitest for library tests, web target for CI

- Status: accepted
- Context: the standards name Expo and Vitest but no versions, and the repo's checks have no build step.
- Decision: Expo SDK 58 (React Native 0.88, React 19.3), the same versions as the owners' other Expo app; Vitest 5.1.2 for the plain TypeScript modules in `lib/`; `react-native-web` so CI can bundle the app with `expo export --platform web`.
- Reason: the newest stable SDK; a web bundle catches import and asset errors without a native toolchain.
- Consequences: component tests for screens (M3) need React Native Testing Library or `jest-expo`, chosen then and recorded here.

## 2026-12-04: Visual identity: the contribution card

- Status: accepted
- Decision: the Ajo collector's contribution card: warm paper, adire indigo for actions, green tick for on time, ochre clock for late, red cross for missed; the round timeline drawn as the card's grid. No score dials. Details and contrast numbers in `docs/DESIGN.md`; `test/theme.test.ts` fails if a colour drops below WCAG AA. Icons are the 3x3 card with one box still open, drawn by a script, not taken from a template.
- Reason: members already trust the card; the app should look like the thing it replaces, and show behaviour rather than a score.

## 2026-12-04: Contract error messages per contract

- Status: accepted
- Context: `circle` and `factory` both number their errors from 1, so the same code means different things.
- Decision: `contractErrorMessage(source, code)` takes the contract as well as the code.
- Consequences: every call site knows which contract it called, which it does anyway.

## 2026-12-04: Licence and security contact

- Status: accepted
- Decision: Apache-2.0; vulnerability reports through GitHub private vulnerability reporting, switched on for every KoloCred repo.

## 2026-12-04: Renamed to KoloCred, organization kolocred-labs

- Status: accepted (supersedes the 2026-11-28 names entry)
- Context: before creating the organization, the owners checked the Stellar Wave list. `esusuproof` was still free, but savings circles were already well covered in the Wave (about nine approved repos, including Ajosave, OpenAjo, CircleUp, Moistello and EsuStellar).
- Options: keep EsusuProof; pick a fresh name that is free on GitHub and in the Wave.
- Decision: product name KoloCred ("kolo" is the Nigerian piggy bank); GitHub organization `kolocred-labs`, owned by OTimileyin and Pafekzy; repos `kolocred-contracts`, `kolocred-app`, `kolocred-credit-api`.
- Reason: a distinct name for a project whose focus is the credit record, not the circle itself.
- Consequences: every document and link uses the new names.

## 2026-11-28: Project and repo names

- Status: accepted
- Context: The first names proposed were already used on GitHub.
- Options: keep the original names; choose new names that are free.
- Decision: `esusuproof` for the organization and `esusuproof-app` for this repo.
- Reason: on 2026-11-28 no GitHub account, organization or repo used the name, and no Stellar Wave repo did.
- Consequences: re-check right before creating the organization; names can be taken at any time.
