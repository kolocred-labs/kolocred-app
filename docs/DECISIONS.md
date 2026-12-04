# Decisions

Architecture and product decisions for this repo, newest first. Add an entry whenever a choice is made that the PRD, SPEC or standards do not already settle. Never edit an old entry; if a decision changes, add a new entry that supersedes it.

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
