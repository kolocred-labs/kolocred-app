# Design: kolocred-app

Design direction and tokens for the member app, following `docs/standards/08-ui-and-design.md`. Every colour, font size and spacing value in the code comes from `lib/theme.ts`; no component uses a literal colour.

## Subject and audience

- **Subject:** a savings circle among people who know each other, and the record it leaves behind: who paid, when, and what that says about each member.
- **Audience:** market traders, artisans, salaried workers and students in Nigeria, Ghana, Kenya and similar places who already save in an Ajo, Esusu or chama; on mid-range Android phones with slow or metered data; many reading English as a second language.
- **The one job of the main screen:** answer "do I owe anything this round, and when?" at a glance; the record is one tap away.

## Direction: the contribution card

Ajo and Esusu collectors keep a card for each saver, a grid of boxes ticked or stamped each time the saver pays. KoloCred is that card made trustworthy: warm paper, deep adire indigo ink for actions and headings (the dyed cloth many members wear), a green tick for "Paid on time", ochre for "Paid late" and "Due soon", brick red for "Missed". The round timeline is drawn as the card's grid of boxes, one row per member, one box per round. Amounts and addresses are set in a monospace face so a member can compare them digit by digit.

Avoid: piggy-bank cartoons, coins raining, credit-score dials and gauges (KoloCred shows behaviour, not a score), stock-photo handshakes, confetti on payment, anything that makes saving feel like a game or a loan advert.

## Palette

All text and interactive colours pass WCAG 2.2 AA (4.5:1) against both background colours in their theme; contrast was calculated on 2026-12-04 and is re-checked by `test/theme.test.ts`.

| Token | Role | Light | Dark | Lowest contrast (light / dark) |
| --- | --- | --- | --- | --- |
| `paper` | screen background | `#F7F3EA` | `#121320` | |
| `card` | cards, inputs | `#FFFFFF` | `#1C1D2E` | |
| `line` | borders, empty boxes on the card | `#DED6C6` | `#34364D` | decorative only |
| `ink` | body text, headings, amounts | `#1B1A2B` | `#EEEDF5` | 15.4 / 14.3 |
| `muted` | secondary text, labels | `#55526A` | `#B3B1C7` | 6.8 / 7.9 |
| `indigo` | primary actions, links, "Your turn" | `#2F3B8C` | `#A3ADF5` | 8.9 / 7.8 |
| `button` | primary button and selected chip fill | `#2F3B8C` | `#5260D0` | white text 9.9 / 5.3 |
| `green` | paid on time | `#1E6B3B` | `#72D195` | 5.9 / 8.9 |
| `ochre` | paid late, due soon, testnet banner | `#8A5600` | `#EBB65C` | 5.6 / 9.0 |
| `red` | missed, errors | `#A6322A` | `#F48E81` | 6.1 / 7.1 |

The primary button is filled with `button`: `#2F3B8C` in light mode and a deeper `#5260D0` in dark mode, so it reads as indigo ink rather than a pale lavender. Its text is `onButton`, white in both (9.9:1 light, 5.3:1 dark), and the fill stands at least 3:1 from both backgrounds (changed 2026-12-07). `onIndigo` remains the text colour on other indigo fills. Status always has its word and a shape (tick, clock, cross) as well as its colour, so nothing depends on colour vision.

## Type

| Family | Use |
| --- | --- |
| System sans (Roboto on Android, San Francisco on iOS) | everything except amounts; no download, follows the system font size |
| IBM Plex Mono 400 and 600, bundled with the app (`@expo-google-fonts/ibm-plex-mono`, loaded in `App.tsx` before the first screen) | amounts, addresses, round numbers; the platform font if it fails to load |

Scale (dp, before the system font scale): 14 small, 16 body, 18 lead, 22 heading 2, 28 heading 1, 40 figure. Weights 400 and 600. Body line height 1.5 × size.

## Space and shape

- Spacing steps (dp): 4, 8, 12, 16, 24, 32, 48. Screen padding 16; 24 from 600 dp wide.
- Radius: 6 (the boxes of the contribution card), 8 (inputs, chips), 12 (cards, buttons).
- Borders over shadows: cards have a 1 dp `line` border, no elevation.
- Touch targets at least 48 dp. One primary button per screen, full width.

## Motion

Only to confirm an outcome: a box on the contribution card fills in 200 ms when a payment confirms (`react-native-reanimated`, M3). Nothing animates on launch; all motion is off when the phone's reduce-motion setting is on.

## Copy

- Plain and personal: "You pay 10.00 USDC by Friday 14:00", "Ada receives the pot this round", "Paid on time in 14 of 15 rounds".
- Never "invoke", "ledger", "XDR", "outcome", "credit score". The record is "your savings record"; a lender's access is "who can see your record".
- Errors say what went wrong and what to do next (see `docs/SCREENS.md`, "Contract error messages").

## References

1. A paper Ajo or Esusu contribution card: one row of boxes per saver, ticked as they pay.
2. M-Pesa's confirmation screens: the other party and the amount first, in large type, and one clear choice.
3. GOV.UK Design System: plain words, one thing per screen.
