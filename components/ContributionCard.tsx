/**
 * The contribution card (docs/DESIGN.md): one row per member, one box per
 * round, each box with its status colour, symbol and spoken word.
 */
import { StyleSheet, Text, View } from "react-native";
import { useStyles } from "@/components/ui";
import type { Cell } from "@/lib/circle";
import { fontSize, radius, space, statusStyle, type Palette } from "@/lib/theme";
import messages from "@/messages/en.json";

const BOX = 36;

export interface CardRow {
  label: string;
  cells: Cell[];
  /** Drawn in the action colour: this member. */
  highlight?: boolean;
}

export function ContributionCard({ rows, currentRound }: { rows: CardRow[]; currentRound?: number }) {
  const { p } = useStyles();
  const styles = makeStyles(p);
  const words = messages.circle.status;
  return (
    <View>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <Text numberOfLines={1} style={[styles.name, row.highlight && styles.highlight]}>
            {row.label}
          </Text>
          <View style={styles.boxes}>
            {row.cells.map((cell, index) => {
              const { color, symbol } = statusStyle(cell, p);
              const round = index + 1;
              return (
                <View
                  key={round}
                  accessible
                  accessibilityLabel={`${row.label}, round ${String(round)}: ${words[cell]}`}
                  style={[styles.box, cell === "due" ? styles.empty : { borderColor: color }, round === currentRound && cell === "due" && styles.current]}
                >
                  <Text style={[styles.symbol, { color }]}>{symbol}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ))}
      <View style={styles.legend}>
        {(["on_time", "late", "missed"] as const).map((status) => {
          const { color, symbol } = statusStyle(status, p);
          return (
            <Text key={status} style={[styles.legendItem, { color }]}>
              {symbol} {words[status]}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    row: { alignItems: "center", flexDirection: "row", marginBottom: space.sm },
    name: { color: p.ink, fontSize: fontSize.body, width: 104 },
    highlight: { color: p.indigo, fontWeight: "600" },
    boxes: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: space.xs },
    box: { alignItems: "center", borderRadius: radius.box, borderWidth: 2, height: BOX, justifyContent: "center", width: BOX },
    empty: { borderColor: p.line, borderStyle: "dashed" },
    current: { borderColor: p.indigo },
    symbol: { fontSize: fontSize.lead, fontWeight: "600" },
    legend: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, marginTop: space.sm },
    legendItem: { fontSize: fontSize.small, fontWeight: "600" },
  });
}
