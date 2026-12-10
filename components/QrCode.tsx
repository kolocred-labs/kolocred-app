/**
 * Renders a KoloCred share link as a scannable QR code using react-native-svg
 * and the zero-dependency ISO/IEC 18004 encoder in lib/qr.ts.
 */
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { encodeQr } from "@/lib/qr";
import { radius, space } from "@/lib/theme";

const QUIET = 4;

export function QrCode({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const matrix = useMemo(() => encodeQr(value), [value]);
  const total = matrix.size + QUIET * 2;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.frame}>
      <Svg width={size} height={size} viewBox={`0 0 ${String(total)} ${String(total)}`}>
        <Rect x={0} y={0} width={total} height={total} fill="#FFFFFF" />
        {matrix.modules.map((row, r) =>
          row.map((dark, c) =>
            dark ? <Rect key={`${String(r)}:${String(c)}`} x={c + QUIET} y={r + QUIET} width={1} height={1} fill="#141824" /> : null,
          ),
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: radius.card,
    marginTop: space.md,
    padding: space.sm,
  },
});
