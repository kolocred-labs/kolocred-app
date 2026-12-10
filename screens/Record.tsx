import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLocale } from "@/components/I18nProvider";
import { LOCALE_CHOICES } from "@/lib/i18n";
import { ContributionCard } from "@/components/ContributionCard";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Card, Heading, MONO_SEMIBOLD, Screen, useStyles } from "@/components/ui";
import { contributionCard } from "@/lib/circle";
import { formatAmount, shortAddress } from "@/lib/format";
import { readCircle, readPaid, readSummary, type RecordSummary } from "@/lib/stellar";
import { fontSize, minTouch, radius, space, type Palette } from "@/lib/theme";

interface CircleLine {
  address: string;
  name: string;
  cells: ReturnType<typeof contributionCard>[number]["cells"];
}

export function Record() {
  const { s, p } = useStyles();
  const { choice, messages, setChoice } = useLocale();
  const t = messages.record;
  const styles = makeStyles(p);
  const { config, signer, circles } = useReadyMember();
  const { back, go } = useNavigation();
  const [summary, setSummary] = useState<RecordSummary | null>(null);
  const [lines, setLines] = useState<CircleLine[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSummary(await readSummary(config, signer.address));
      setError(null);
    } catch {
      setError(messages.home.loadFailed);
    }
    const found: CircleLine[] = [];
    for (const saved of circles) {
      try {
        const circle = await readCircle(config, saved.address);
        if (!circle.joined.has(signer.address)) continue;
        const row = contributionCard(circle, await readPaid(config, circle)).find((item) => item.member === signer.address);
        if (row) found.push({ address: saved.address, name: saved.name || shortAddress(saved.address), cells: row.cells });
      } catch {
        // A circle that cannot be read now is left out; the summary above still counts it.
      }
    }
    setLines(found);
  }, [config, signer, circles, messages.home.loadFailed]);

  useEffect(() => {
    // Reading the network is a call to an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const figures: [string, string, string][] = summary
    ? [
        [t.onTime, String(summary.onTime), p.green],
        [t.late, String(summary.late), p.ochre],
        [t.missed, String(summary.missed), p.red],
      ]
    : [];

  return (
    <Screen onBack={back}>
      <Heading>{t.title}</Heading>
      <Text style={s.lead}>{t.lead}</Text>
      {error && <Text style={s.error}>{error}</Text>}
      {summary && (
        <Card>
          <View style={styles.figures}>
            {figures.map(([label, value, color]) => (
              <View key={label} style={styles.figureBox}>
                <Text style={[styles.figure, { color }]}>{value}</Text>
                <Text style={s.small}>{label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.divider} />
          <Text style={s.small}>{t.saved}</Text>
          <Text style={styles.saved}>{formatAmount(summary.saved, config.asset.code)}</Text>
          <Text style={s.body}>
            {t.completed}: {summary.circlesCompleted}
          </Text>
          <Text style={s.body}>
            {t.defaulted}: {summary.circlesDefaulted}
          </Text>
          {summary.onTime + summary.late + summary.missed === 0 && <Text style={[s.muted, { marginTop: space.md }]}>{t.empty}</Text>}
        </Card>
      )}

      {lines.length > 0 && (
        <>
          <Text accessibilityRole="header" style={s.h2}>
            {t.byCircle}
          </Text>
          <Card>
            <ContributionCard rows={lines.map((line) => ({ label: line.name, cells: line.cells }))} />
          </Card>
        </>
      )}

      <Card label={messages.language.title}>
        <Text accessibilityRole="header" style={[s.body, { fontWeight: "600" }]}>
          {messages.language.title}
        </Text>
        <View style={styles.langRow} accessibilityRole="radiogroup">
          {LOCALE_CHOICES.map((opt) => {
            const selected = opt === choice;
            const label = messages.language[opt];
            return (
              <Pressable
                key={opt}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
                onPress={() => void setChoice(opt)}
                style={[styles.langBtn, selected && styles.langBtnSelected]}
              >
                <Text style={[styles.langText, selected && styles.langTextSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[s.small, { marginTop: space.sm }]}>{messages.language.note}</Text>
      </Card>

      <Button label={t.share} onPress={() => go({ name: "consents" })} />
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    figures: { flexDirection: "row", justifyContent: "space-between" },
    figureBox: { alignItems: "center", flex: 1 },
    figure: { fontFamily: MONO_SEMIBOLD, fontSize: fontSize.figure },
    divider: { backgroundColor: p.line, height: 1, marginVertical: space.lg },
    saved: { color: p.ink, fontFamily: MONO_SEMIBOLD, fontSize: fontSize.h1, marginBottom: space.sm },
    langRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm },
    langBtn: { alignItems: "center", borderColor: p.line, borderRadius: radius.control, borderWidth: 1, justifyContent: "center", minHeight: minTouch, paddingHorizontal: space.md, paddingVertical: space.xs },
    langBtnSelected: { backgroundColor: p.button, borderColor: p.button },
    langText: { color: p.ink, fontSize: fontSize.body },
    langTextSelected: { color: p.onButton, fontWeight: "600" },
  });
}
