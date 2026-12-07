/**
 * The mark drawn in a box of the contribution card: a tick for "Paid on
 * time", a clock for "Paid late", a cross for "Missed". Drawn as vector
 * strokes, so every phone shows the same mark at the same weight, whatever
 * its fonts.
 */
import Svg, { Circle, Path } from "react-native-svg";
import type { StatusIcon as Kind } from "@/lib/theme";

export function StatusIcon({ kind, color, size = 18 }: { kind: Kind; color: string; size?: number }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {kind === "tick" && <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} />}
      {kind === "clock" && (
        <>
          <Circle cx="12" cy="12" r="8" {...stroke} />
          <Path d="M12 8v4.5l3 2" {...stroke} />
        </>
      )}
      {kind === "cross" && <Path d="M7 7l10 10M17 7L7 17" {...stroke} />}
    </Svg>
  );
}
