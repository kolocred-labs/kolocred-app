/**
 * The contribution card (docs/DESIGN.md): one row per member, one box per
 * round, each box with its status colour, mark and spoken word.
 */
import { StyleSheet, Text, View } from "react-native";
import { StatusIcon } from "@/components/StatusIcon";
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
          <Text style={[styles.name, row.highlight && styles.highlight]}>
            {row.label}
          </Text>
          <View style={styles.boxes}>
            {row.cells.map((cell, index) => {
              const { color, icon } = statusStyle(cell, p);
              const round = index + 1;
              return (
                <View
                  key={round}
                  accessible
                  accessibilityLabel={`${row.label}, round ${String(round)}: ${words[cell]}`}
                  style={[styles.box, cell === "due" ? styles.empty : { borderColor: color }, round === currentRound && cell === "due" && styles.current]}
                >
                  {icon && <StatusIcon kind={icon} color={color} />}
                </View>
              );
            })}
          </View>
        </View>
      ))}
      <View style={styles.legend}>
        {(["on_time", "late", "missed"] as const).map((status) => {
          const { color, icon } = statusStyle(status, p);
          return (
            <View key={status} style={styles.legendEntry}>
              {icon && <StatusIcon kind={icon} color={color} size={14} />}
              <Text style={[styles.legendItem, { color }]}>{words[status]}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    row: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: space.xs, marginBottom: space.sm },
    name: { color: p.ink, flexShrink: 1, fontSize: fontSize.body, minWidth: 88 },
    highlight: { color: p.indigo, fontWeight: "600" },
    boxes: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: space.xs },
    box: { alignItems: "center", borderRadius: radius.box, borderWidth: 2, height: BOX, justifyContent: "center", width: BOX },
    empty: { borderColor: p.line, borderStyle: "dashed" },
    current: { borderColor: p.indigo },
    legend: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, marginTop: space.sm },
    legendEntry: { alignItems: "center", flexDirection: "row", gap: space.xs },
    legendItem: { fontSize: fontSize.small, fontWeight: "600" },
  });
}
