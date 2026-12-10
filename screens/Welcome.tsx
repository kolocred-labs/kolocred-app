import { StyleSheet, Text, View } from "react-native";
import { ContributionCard } from "@/components/ContributionCard";
import { useMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Card, Heading, MONO, MONO_SEMIBOLD, Screen, useStyles } from "@/components/ui";
import type { Cell } from "@/lib/circle";
import { formatAmount } from "@/lib/format";
import { fontSize, space, type Palette } from "@/lib/theme";
import { useMessages } from "@/components/I18nProvider";

export function Welcome() {
  const { s, p } = useStyles();
  const t = useMessages().welcome;
  const styles = makeStyles(p);
  const { session, config } = useMember();
  const code = config.asset.code;
  const { go, reset } = useNavigation();
  const contribution = formatAmount(BigInt(t.exampleContribution), code);

  return (
    <Screen>
      <Heading>{t.title}</Heading>
      <Text style={s.lead}>{t.lead}</Text>

      {session.status === "unconfigured" && <Text style={s.error}>{t.unconfigured}</Text>}
      {session.status === "no-account" && <Button label={t.start} onPress={() => go({ name: "setup" })} />}
      {session.status === "ready" && <Button label={t.open} onPress={() => reset({ name: "home" })} />}

      <Card label={t.exampleLabel}>
        <Text style={s.small}>{t.exampleLabel}</Text>
        <Text style={styles.circleName}>{t.exampleCircle}</Text>
        <Text style={s.muted}>{t.exampleCircleDetail.replace("{amount}", contribution)}</Text>
        <View style={styles.roundRow}>
          <Text style={[s.small, s.mono]}>{t.exampleRound}</Text>
          <Text style={styles.turn}>{t.exampleTurn}</Text>
        </View>
        <ContributionCard rows={t.exampleMembers.map((member, index) => ({ label: member.name, cells: member.rounds as Cell[], highlight: index === 0 }))} />
        <View style={styles.divider} />
        <Text style={s.small}>{t.exampleSavedLabel}</Text>
        <Text style={styles.figure}>{formatAmount(BigInt(t.exampleSaved), code)}</Text>
        <Text style={s.body}>{t.exampleSummary}</Text>
      </Card>

      <Text accessibilityRole="header" style={s.h2}>
        {t.stepsTitle}
      </Text>
      {t.steps.map((step, index) => (
        <View key={step.title} style={styles.step}>
          <Text style={styles.stepNumber} accessibilityElementsHidden importantForAccessibility="no">
            {String(index + 1).padStart(2, "0")}
          </Text>
          <View style={styles.stepText}>
            <Text style={styles.stepTitle}>{step.title}</Text>
            <Text style={s.muted}>{step.body}</Text>
          </View>
        </View>
      ))}

      <Text accessibilityRole="header" style={s.h2}>
        {t.privacyTitle}
      </Text>
      <Text style={s.muted}>{t.privacyBody}</Text>
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    circleName: { color: p.ink, fontSize: fontSize.lead, fontWeight: "600", marginTop: space.xs },
    roundRow: { marginBottom: space.md, marginTop: space.lg },
    turn: { color: p.indigo, fontSize: fontSize.body, fontWeight: "600", marginTop: space.xs },
    divider: { backgroundColor: p.line, height: 1, marginVertical: space.lg },
    figure: { color: p.ink, fontFamily: MONO_SEMIBOLD, fontSize: fontSize.figure, marginVertical: space.xs },
    step: { flexDirection: "row", gap: space.md, marginBottom: space.lg },
    stepNumber: { color: p.indigo, fontFamily: MONO, fontSize: fontSize.small, paddingTop: 3 },
    stepText: { flex: 1 },
    stepTitle: { color: p.ink, fontSize: fontSize.lead, fontWeight: "600", marginBottom: space.xs },
  });
}
