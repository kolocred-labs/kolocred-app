# UI and design

These products move people's money, so the interface must first be clear, fast and trustworthy, and only then striking. Most users are on phones, many on slow connections, some reading in a second language.

## Principles

1. **Clarity before effect.** Every money screen shows, in plain words: what will happen, the amount and asset, the fee, and what the user receives. Effects never sit between the user and that information.
2. **Built for the subject.** Each project has its own visual identity drawn from its world (a crop insurance product looks different from a developer tool). Avoid generic defaults: purple-to-blue gradients, cards nested in cards, grey text on coloured backgrounds, an icon tile above every heading, one font for everything.
3. **Phone first.** Design at 400 px wide first, then widen. Touch targets at least 44 px.
4. **Accessible.** WCAG 2.2 AA contrast, every control keyboard reachable and labelled, charts with a text alternative, `prefers-reduced-motion` respected, works in light and dark mode.
5. **Fast.** Every effect stays inside the budgets in `07-performance-checklist.md`.

## Libraries

| Library | Licence | Use it for | Where | Rules |
| --- | --- | --- | --- | --- |
| [Apache ECharts](https://github.com/apache/echarts) | Apache-2.0 | All charts: index progress (CropVane), usage (Solaroll), treasury and grant flows (CoopQuorum, TrancheGrant), yields (InvoYield), cost diffs (SoroCost docs) | Web | Import only the chart types used (`echarts/core` plus the specific charts and components), load it with `next/dynamic`, use the SVG renderer for small charts, add an `aria` description. |
| [Anime.js](https://github.com/juliangarnier/anime) | MIT | Purposeful motion: a payment confirmation, a progress fill, a step transition | Web | Short (under 400 ms for UI feedback), never on first paint, disabled under `prefers-reduced-motion`. |
| [React Bits](https://github.com/DavidHDev/react-bits) | MIT + Commons Clause | Selected animated components for landing and marketing pages: a hero background, an animated counter, a text reveal | Web landing pages only | Copy only the components you use, keep their licence notice in `NOTICE`, never redistribute or sell them as a component set. No 3D galleries, tilting cards or pixel effects on transaction screens. Each one dynamically imported. |
| [Watermelon UI](https://ui.watermelon.sh) ([source](https://github.com/WatermelonCorp/watermelon-platform)) | MIT | Landing page sections and layouts (built on shadcn/ui) | Web landing pages | Adapt to the project's own palette and type; do not ship the template's default look. |
| Coconut UI | Not verified | | | The source could not be identified with confidence. Do not use it until its repository and licence are confirmed and recorded in `docs/DECISIONS.md`. |

For the application screens themselves, use Tailwind CSS with a small set of the project's own components (buttons, inputs, amount display, transaction status, empty states, skeletons). Effects libraries are for marketing pages; app screens stay calm.

Mobile apps (Expo) cannot use these web libraries directly. Use React Native's own components and `react-native-reanimated` for motion, following the same principles.

## Design process for each front end

1. **Direction (M0 of the web or app repo):** write `docs/DESIGN.md` with the subject, the audience, the one job of the main screen, a palette of four to six named colours (with dark-mode values), two typefaces at most, a type scale, spacing and radius tokens, and three reference images or sites that fit the subject. Agents with the design skills in `09-agent-skills.md` installed should use them here.
2. **Tokens:** put the palette, type and spacing into `tailwind.config` and CSS variables, so every component uses tokens and none uses literal colours.
3. **Screens:** build the screens listed in the repo's `docs/SCREENS.md` with real content from the PRD, never lorem ipsum.
4. **Review:** before a front-end milestone closes, run a design critique and an accessibility audit (the `impeccable` critique and audit commands, or the checklist above by hand), take screenshots at 400 px and 1280 px in light and dark mode with Playwright, and attach them to the pull request.

## Copy

- Name things the way users do: "Your policy pays out if rainfall stays under 300 mm", not "trigger threshold reached".
- Buttons say what happens: "Pay 12.50 USDC", then "Paid".
- Errors say what went wrong and what to do next. Contract errors are translated to plain language in one messages file.
- All text lives in `messages/<lang>.json` so translations can be contributed as issues.
