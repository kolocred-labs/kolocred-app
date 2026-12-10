# kolocred-app specification

The public surface of this repo: the screens, what each one reads and does, and the messages a member sees. Change this file first, in its own commit, then the code, then the tests.

The **M** column says which milestone builds each part. "Issue" marks parts left for contributors as Wave issues.

## Who uses the app

- **Member:** saves in a circle with people they know (Ajo, Esusu, chama, tontine). Wants to see whose turn it is, pay on time, and use their record to get a loan.
- **Organizer:** a member who creates the circle, invites the others and starts it.

Lenders do not use the app; they use [`kolocred-credit-api`](https://github.com/kolocred-labs/kolocred-credit-api).

## Screens

| Screen | What it shows | What the member can do | Reads | Writes | M |
| --- | --- | --- | --- | --- | --- |
| Welcome | What KoloCred is, an example savings record, how a circle works, privacy | nothing yet (example only) | | | M0 |
| Set up | Whether this phone has a KoloCred account | create an account on testnet (funded by Friendbot), or restore an existing account from a 24-word SEP-5 recovery phrase | RPC account entry | | M3 |
| My circles | Each circle saved on this phone: its name, contribution, round `r of n` or "Forming" or "Finished", and whether this member has paid this round | open a circle; create a circle; open a circle by its address or share link | `circle.config`, `status`, `round`, `paid` for each saved circle | | M3 |
| Create circle | Form: name, contribution, members' addresses in payout order (this member first by default), round length, late period | create; then share the circle's link with the members | | `factory.create_circle` | M3 |
| Join | The circle's rules: contribution, collateral (one contribution), number of rounds, this member's turn, round length and late period, who has joined | join and pay the collateral | `circle.config`, `status`, `member` for each member | `circle.join` | M3 |
| Circle detail | Round timeline (paid on time, late, missed per member and round), who receives the pot this round and when, pot so far, this member's collateral and any debt, the share link | contribute; start (organizer, once all have joined); close the round (anyone, after it closes); withdraw (after the circle finishes) | `circle` views | `contribute`, `start`, `close_round`, `withdraw` | M3 |
| Contribute | The amount, the round, whether it is on time or late now, the member's balance | confirm and pay | `circle.due_at`, `closes_at`, the asset's `balance` | `circle.contribute` | M3 |
| My savings record | `on_time`, `late`, `missed`, total saved, circles completed and defaulted, and each saved circle's rounds | share with a lender (opens Consents); open Back up key | `record.summary`, `record.outcome` | | M3 |
| Back up key | After the phone's lock check, the 24-word SEP-5 recovery phrase (`m/44'/148'/0'`) — or the secret key for legacy random-key accounts — cleared immediately on leaving or backgrounding | confirm three words (or last 4 characters for legacy keys) to mark the key backed up | secure store (locked) | secure store (backed-up flag) | M3 |
| Consents | Lenders who can read the record, each with its expiry; past consents | grant (a lender's address, an expiry up to a year), revoke | credit API `GET /consents` | credit API `POST /consents` (signed SEP-53 message), `DELETE /consents/:id` | M3, revoke: Issue |
| Who read my record | Each lender request, allowed or refused, with its time | | credit API access log | | M3 |
| Reminder | A notification one day before a round closes if this member has not paid | | | | Issue |

## Shared behaviour

- **Amounts** are `bigint` in the asset's smallest unit (7 decimals; 1 USDC = 10,000,000) and never pass through floating point. Shown with at least two decimals and the asset code: `"10.00 USDC"`. Typed amounts accept a comma or a point as the decimal separator.
- **Addresses** are shown shortened in lists (`GABC…WXYZ`) and in groups of four where a member compares them (`GABC DEFG …`).
- **Times** are shown in the phone's time zone, with the time left: "Due Friday 14:00 (in 2 days)". A round shows "On time until …", then "Late until …", then "Closed".
- **Status words** always go with their colour: "Paid on time", "Paid late", "Missed", "Your turn", "Waiting".
- **Testnet** is the only network until the mainnet milestone; a banner on every screen says so.
- **No personal data.** The app never asks for a name, phone number or document. Circle names are kept on the phone only.
- **Every write** is simulated first; a contract error is shown with its message below, never as a code alone. A write shows its state: preparing, waiting for the phone's lock, sent, confirmed.
- **Circles on this phone.** The app keeps the address and name of each circle the member created, joined or opened. Nothing else knows the name. A circle is opened from its share link (`?circle=C…` on the web) or by pasting its address.
- **Refresh.** An open circle re-reads its state every 10 seconds while the app is in the foreground.
- **Credit API not set.** When `EXPO_PUBLIC_CREDIT_API_URL` is empty or the API cannot be reached, Consents and Who read my record say so; circles and the record keep working.

## Contract error messages

`circle` errors (`CircleError` in `kolocred-contracts/SPEC.md`) a member's own actions can cause:

| Code | Name | Message |
| --- | --- | --- |
| 2 | `NotInvited` | You are not on this circle's member list. Ask the organizer to invite your address. |
| 3 | `AlreadyJoined` | You have already joined this circle. |
| 4 | `AlreadyStarted` | This circle has already started, so it cannot be joined or started again. |
| 5 | `NotAllJoined` | Not everyone has joined yet. The circle can start once every member has paid their collateral. |
| 6 | `NotMember` | You are not a member of this circle. |
| 7 | `NotStarted` | This circle has not started yet. The organizer starts it once everyone has joined. |
| 8 | `AlreadyPaidThisRound` | You have already paid for this round. |
| 9 | `RoundClosed` | This round has closed. A missed payment is taken from your collateral. |
| 10 | `RoundNotOver` | This round is still open. It can be closed after its late period ends. |
| 11 | `CircleFinished` | This circle has finished. You can withdraw what is left of your collateral. |
| 12 | `CircleNotFinished` | You can withdraw once the last round is closed. |
| 13 | `NothingToWithdraw` | There is nothing left for you to withdraw from this circle. |

`factory` errors (`FactoryError`) when creating a circle:

| Code | Name | Message |
| --- | --- | --- |
| 1 | `TooFewMembers` | A circle needs at least 3 members. |
| 2 | `TooManyMembers` | A circle can have at most 20 members. |
| 3 | `DuplicateMember` | The same address is in the member list twice. |
| 4 | `InvalidAmount` | Enter a contribution greater than zero. |
| 5 | `InvalidSchedule` | Rounds must last between 1 minute and 90 days, with a late period shorter than a round. |

Any other code shows: "Something went wrong (error N). Try again; if it keeps happening, tell the circle's organizer."

## Configuration

Public values, built into the app by Expo (`EXPO_PUBLIC_` variables). None of them is a secret.

| Variable | Default | Meaning | M |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_STELLAR_NETWORK` | `testnet` | Only `testnet` is accepted | M0 |
| `EXPO_PUBLIC_STELLAR_RPC_URL` | `https://soroban-testnet.stellar.org` | Stellar RPC, `https` only | M0 |
| `EXPO_PUBLIC_STELLAR_NETWORK_PASSPHRASE` | testnet passphrase | Must match the network | M0 |
| `EXPO_PUBLIC_FACTORY_CONTRACT_ID`, `EXPO_PUBLIC_RECORD_CONTRACT_ID` | empty | From `deployments/testnet.json` in `kolocred-contracts`; both or neither | M0 |
| `EXPO_PUBLIC_ASSET_CONTRACT_ID` | testnet XLM (`CDLZFC3S…CYSC`) | The Stellar Asset Contract new circles save in | M3 |
| `EXPO_PUBLIC_ASSET_CODE` | `XLM` | The code shown next to amounts | M3 |
| `EXPO_PUBLIC_CREDIT_API_URL` | empty | The credit API, `https` only (`http://localhost` allowed for development) | M3 |

## Decided for M3

- The member's key lives on the phone, behind its lock; circles on testnet save in XLM. See `docs/DECISIONS.md`.
