/**
 * Design tokens from docs/DESIGN.md. Components take colours, sizes and
 * spacing from here only. Changing a colour means re-running the contrast
 * check in test/theme.test.ts and updating the table in docs/DESIGN.md.
 */

export interface Palette {
  paper: string;
  card: string;
  line: string;
  ink: string;
  muted: string;
  indigo: string;
  onIndigo: string;
  /** Fill of the primary button; `onButton` is its text. */
  button: string;
  onButton: string;
  green: string;
  ochre: string;
  red: string;
}

export const palettes: Readonly<Record<"light" | "dark", Palette>> = {
  light: {
    paper: "#F7F3EA",
    card: "#FFFFFF",
    line: "#DED6C6",
    ink: "#1B1A2B",
    muted: "#55526A",
    indigo: "#2F3B8C",
    onIndigo: "#FFFFFF",
    button: "#2F3B8C",
    onButton: "#FFFFFF",
    green: "#1E6B3B",
    ochre: "#8A5600",
    red: "#A6322A",
  },
  dark: {
    paper: "#121320",
    card: "#1C1D2E",
    line: "#34364D",
    ink: "#EEEDF5",
    muted: "#B3B1C7",
    indigo: "#A3ADF5",
    onIndigo: "#121320",
    button: "#5260D0",
    onButton: "#FFFFFF",
    green: "#72D195",
    ochre: "#EBB65C",
    red: "#F48E81",
  },
};

/** The palette for the phone's colour scheme; anything unknown is light. */
export function paletteFor(scheme: string | null | undefined): Palette {
  return scheme === "dark" ? palettes.dark : palettes.light;
}

/** The status of one member in one round, as drawn on the contribution card. */
export type RoundStatus = "on_time" | "late" | "missed" | "due";

/** The mark drawn for a status: see components/StatusIcon.tsx. */
export type StatusIcon = "tick" | "clock" | "cross";

/** Colour and mark for each status; the word comes from messages/en.json. */
export function statusStyle(status: RoundStatus, p: Palette): { color: string; icon: StatusIcon | null } {
  switch (status) {
    case "on_time":
      return { color: p.green, icon: "tick" };
    case "late":
      return { color: p.ochre, icon: "clock" };
    case "missed":
      return { color: p.red, icon: "cross" };
    case "due":
      return { color: p.muted, icon: null };
  }
}

/** Font sizes in dp before the system font scale. */
export const fontSize = { small: 14, body: 16, lead: 18, h2: 22, h1: 28, figure: 40 } as const;

/** Spacing steps in dp. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { box: 6, control: 8, card: 12 } as const;

/** Smallest touch target in dp. */
export const minTouch = 48;
