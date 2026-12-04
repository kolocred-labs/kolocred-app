import { StatusBar } from "expo-status-bar";
import { Platform, ScrollView, StyleSheet, Text, View, useColorScheme, useWindowDimensions } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { formatAmount } from "@/lib/format";
import { fontSize, paletteFor, radius, space, statusStyle, type Palette, type RoundStatus } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.welcome;
// Platform monospace until IBM Plex Mono is bundled in M3 (docs/DESIGN.md).
const MONO = Platform.select({ ios: "Menlo", default: "monospace" });
const BOX = 40;

export default function App() {
  const scheme = useColorScheme();
  const palette = paletteFor(scheme);
  const { width } = useWindowDimensions();
  const styles = makeStyles(palette, width >= 600 ? space.xl : space.lg);
  const contribution = formatAmount(BigInt(t.exampleContribution), "USDC");

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <Text accessibilityRole="alert" style={styles.banner}>
          {messages.site.testnetBanner}
        </Text>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.h1}>
            {t.title}
          </Text>
          <Text style={styles.lead}>{t.lead}</Text>

          <View style={styles.card} accessibilityLabel={t.exampleLabel}>
            <Text style={styles.label}>{t.exampleLabel}</Text>
            <Text style={styles.circleName}>{t.exampleCircle}</Text>
            <Text style={styles.muted}>{t.exampleCircleDetail.replace("{amount}", contribution)}</Text>

            <View style={styles.roundRow}>
              <Text style={styles.round}>{t.exampleRound}</Text>
              <Text style={styles.turn}>{t.exampleTurn}</Text>
            </View>

            {t.exampleMembers.map((member) => (
              <View key={member.name} style={styles.memberRow}>
                <Text style={styles.memberName}>{member.name}</Text>
                <View style={styles.boxes}>
                  {member.rounds.map((round, index) => {
                    const status = round as RoundStatus;
                    const { color, symbol } = statusStyle(status, palette);
                    const word = t.status[status];
                    return (
                      <View
                        key={index}
                        accessible
                        accessibilityLabel={`${member.name}, round ${String(index + 1)}: ${word}`}
                        style={[styles.box, status === "due" ? styles.boxEmpty : { borderColor: color }]}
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
                const { color, symbol } = statusStyle(status, palette);
                return (
                  <Text key={status} style={[styles.legendItem, { color }]}>
                    {symbol} {t.status[status]}
                  </Text>
                );
              })}
            </View>

            <View style={styles.divider} />

            <Text style={styles.label}>{t.exampleSavedLabel}</Text>
            <Text style={styles.figure}>{formatAmount(BigInt(t.exampleSaved), "USDC")}</Text>
            <Text style={styles.body}>{t.exampleSummary}</Text>
            <Text style={styles.note}>{t.exampleNote}</Text>
          </View>

          <Text accessibilityRole="header" style={styles.h2}>
            {t.stepsTitle}
          </Text>
          {t.steps.map((step, index) => (
            <View key={step.title} style={styles.step}>
              <Text style={styles.stepNumber} accessibilityElementsHidden importantForAccessibility="no">
                {String(index + 1).padStart(2, "0")}
              </Text>
              <View style={styles.stepText}>
                <Text style={styles.stepTitle}>{step.title}</Text>
                <Text style={styles.muted}>{step.body}</Text>
              </View>
            </View>
          ))}

          <Text accessibilityRole="header" style={styles.h2}>
            {t.privacyTitle}
          </Text>
          <Text style={styles.muted}>{t.privacyBody}</Text>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function makeStyles(p: Palette, gutter: number) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: p.paper },
    banner: {
      backgroundColor: p.card,
      borderBottomColor: p.line,
      borderBottomWidth: 1,
      color: p.ochre,
      fontSize: fontSize.small,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      textAlign: "center",
    },
    content: { alignSelf: "center", maxWidth: 640, paddingHorizontal: gutter, paddingVertical: space.xxl, width: "100%" },
    h1: { color: p.ink, fontSize: fontSize.h1, fontWeight: "600", lineHeight: fontSize.h1 * 1.2 },
    h2: { color: p.ink, fontSize: fontSize.h2, fontWeight: "600", marginBottom: space.md, marginTop: space.xxl },
    lead: { color: p.muted, fontSize: fontSize.lead, lineHeight: fontSize.lead * 1.5, marginTop: space.md },
    body: { color: p.ink, fontSize: fontSize.body, lineHeight: fontSize.body * 1.5 },
    muted: { color: p.muted, fontSize: fontSize.body, lineHeight: fontSize.body * 1.5 },
    label: { color: p.muted, fontSize: fontSize.small },
    card: {
      backgroundColor: p.card,
      borderColor: p.line,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: space.xl,
      padding: space.lg,
    },
    circleName: { color: p.ink, fontSize: fontSize.lead, fontWeight: "600", marginTop: space.xs },
    roundRow: { marginBottom: space.md, marginTop: space.lg },
    round: { color: p.ink, fontFamily: MONO, fontSize: fontSize.small },
    turn: { color: p.indigo, fontSize: fontSize.body, fontWeight: "600", marginTop: space.xs },
    memberRow: { alignItems: "center", flexDirection: "row", marginBottom: space.sm },
    memberName: { color: p.ink, fontSize: fontSize.body, width: 64 },
    boxes: { flexDirection: "row", gap: space.sm },
    box: {
      alignItems: "center",
      borderRadius: radius.box,
      borderWidth: 2,
      height: BOX,
      justifyContent: "center",
      width: BOX,
    },
    boxEmpty: { borderColor: p.line, borderStyle: "dashed" },
    symbol: { fontSize: fontSize.lead, fontWeight: "600" },
    legend: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, marginTop: space.sm },
    legendItem: { fontSize: fontSize.small, fontWeight: "600" },
    divider: { backgroundColor: p.line, height: 1, marginVertical: space.lg },
    figure: { color: p.ink, fontFamily: MONO, fontSize: fontSize.figure, fontWeight: "600", marginVertical: space.xs },
    note: { color: p.muted, fontSize: fontSize.small, marginTop: space.md },
    step: { flexDirection: "row", gap: space.md, marginBottom: space.lg },
    stepNumber: { color: p.indigo, fontFamily: MONO, fontSize: fontSize.small, paddingTop: 3 },
    stepText: { flex: 1 },
    stepTitle: { color: p.ink, fontSize: fontSize.lead, fontWeight: "600", marginBottom: space.xs },
  });
}
