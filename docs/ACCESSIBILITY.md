# Accessibility audit (`kolocred-app`)

Audit of every screen and shared component against large system font scaling (Android Largest / 200%+ font scale), minimum 48 dp touch targets (`minTouch = 48` in `lib/theme.ts`), and screen-reader announcements (TalkBack / VoiceOver).

## Shared components

- **`components/ui.tsx`**:
  - Back button enforces `minHeight: 48` and `minWidth: 48` with explicit `accessibilityRole="button"` and `accessibilityLabel={messages.nav.back}`.
  - `Button` enforces `minHeight: 48`, allows multi-line wrapping at large font scales (`flexShrink: 1`), and sets `accessibilityRole="button"`, `accessibilityLabel`, and `accessibilityState={{ disabled, busy }}`.
  - `Field` sets `accessibilityLabel={label}` and `accessibilityHint={hint}` when a hint is present.
  - `TxLine` uses `accessibilityRole="alert"` for errors and `accessibilityLiveRegion="polite"` for progress and confirmation updates.
- **`components/ContributionCard.tsx`**:
  - Removed rigid `width: 104` + `numberOfLines={1}` truncation on member names so names wrap cleanly at 200% font scale without clipping or overlapping status boxes.
  - Every status box is `accessible` with a complete `accessibilityLabel` (`"<member>, round <n>: <status>"`); decorative SVG strokes (`StatusIcon`) are hidden from screen readers.

## Screen-by-screen audit & fixes

| Screen | Large font scale (200%) | Screen reader (TalkBack / VoiceOver) | Touch targets (>= 48 dp) |
| --- | --- | --- | --- |
| `Welcome.tsx` | All headings, steps, and example card wrap cleanly | Decorative step numbers hidden (`accessibilityElementsHidden`); headers marked `accessibilityRole="header"` | Primary CTA >= 48 dp |
| `Setup.tsx` | Bullet points and lead text wrap without clipping | Error alerts use `accessibilityRole="alert"` | Back + Create buttons >= 48 dp |
| `Home.tsx` | Circle rows stack vertically with wrapping text | Account balance announces asset code (`formatAccessibleAmount`); each `CircleRow` announces name, status, and payment state | Every `CircleRow` and button >= 48 dp |
| `Create.tsx` | Duration unit radio buttons now `flexWrap: "wrap"` so labels never clip at 200% font scale | Unit selector uses `radiogroup` / `radio` with `accessibilityLabel` | All unit buttons and Submit >= 48 dp |
| `Join.tsx` | Rule key/value rows now `flexWrap: "wrap"` with `gap` so label and value never collide at large text | Contribution, collateral, and balance announce spoken amounts (`formatAccessibleAmount`) | Back + Confirm button >= 48 dp |
| `CircleDetail.tsx` | Cards and member list wrap cleanly | Pot, collateral, debt, and claimable amounts carry explicit spoken `accessibilityLabel`s with asset code | All action buttons >= 48 dp |
| `Contribute.tsx` | Large figure and status lines wrap cleanly | Primary amount and balance announce asset code (`formatAccessibleAmount`) | Back + Pay button >= 48 dp |
| `Record.tsx` | KPI figure row now `flexWrap: "wrap"` with `minWidth: 88` so `On time / Late / Missed` never overlap at large text | Each KPI box is grouped (`accessible`) with `"<label>: <value>"`; saved total announces asset code | Back + Share button >= 48 dp |
| `Consents.tsx` | Consent cards and preview wrap cleanly | Alerts use `accessibilityRole="alert"` | All buttons >= 48 dp |
| `AccessLog.tsx` | Entries wrap cleanly | Each card announces lender, outcome, and timestamp | Back button >= 48 dp |

## Automated checks

- `test/theme.test.ts`: enforces WCAG AA contrast ratios across light and dark palettes.
- `test/a11y.test.ts`: verifies `minTouch >= 48` and tests `formatAccessibleAmount` for whole, fractional, negative, and custom-decimal amounts with asset codes.
