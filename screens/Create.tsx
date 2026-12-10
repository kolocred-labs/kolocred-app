import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { useTx } from "@/components/useTx";
import { Button, Field, Heading, Screen, TxLine, useStyles } from "@/components/ui";
import { formatAmount, parseAmount } from "@/lib/format";
import { createCircle, isAccountId } from "@/lib/stellar";
import { toSeconds, type TimeUnit } from "@/lib/time";
import { fontSize, minTouch, radius, space, type Palette } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.create;
const UNITS: TimeUnit[] = ["minutes", "hours", "days"];

/** The member list from the text field: one address per line, blank lines ignored. */
function readMembers(text: string): { members: string[] } | { badLine: number } {
  const members: string[] = [];
  const lines = text.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    const address = line.trim();
    if (!address) continue;
    if (!isAccountId(address)) return { badLine: index + 1 };
    members.push(address);
  }
  return { members };
}

export function Create() {
  const { s, p } = useStyles();
  const styles = makeStyles(p);
  const { config, signer, rememberCircle } = useReadyMember();
  const { back, replace } = useNavigation();
  const tx = useTx();
  const code = config.asset.code;

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [memberText, setMemberText] = useState(`${signer.address}\n`);
  const [round, setRound] = useState("5");
  const [roundUnit, setRoundUnit] = useState<TimeUnit>("minutes");
  const [grace, setGrace] = useState("2");
  const [graceUnit, setGraceUnit] = useState<TimeUnit>("minutes");
  const [problem, setProblem] = useState<string | null>(null);

  const contribution = parseAmount(amount);
  const parsed = readMembers(memberText);
  const members = "members" in parsed ? parsed.members : [];

  const submit = async () => {
    if (contribution === null || contribution <= 0n) return setProblem(t.invalidAmount);
    if ("badLine" in parsed) return setProblem(t.invalidMember.replace("{line}", String(parsed.badLine)));
    const roundSecs = toSeconds(round, roundUnit);
    const graceSecs = toSeconds(grace, graceUnit);
    if (roundSecs === null || graceSecs === null) return setProblem(t.invalidTime);
    setProblem(null);
    const address = await tx.run((onState) => createCircle(config, signer, { contribution, members, roundSecs, graceSecs }, onState));
    if (address) {
      await rememberCircle(address, name);
      replace({ name: "circle", address });
    }
  };

  const summary =
    contribution !== null && contribution > 0n && members.length > 0
      ? t.summary
          .replace("{members}", String(members.length))
          .replace("{rounds}", String(members.length))
          .replaceAll("{amount}", formatAmount(contribution, code))
      : null;

  return (
    <Screen onBack={back}>
      <Heading>{t.title}</Heading>
      <Text style={s.lead}>{t.lead}</Text>

      <Field label={t.name} placeholder={t.namePlaceholder} value={name} onChangeText={setName} maxLength={40} />
      <Field label={t.contribution.replace("{code}", code)} hint={t.contributionHint} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="10" />
      <Field
        label={t.members}
        hint={t.membersHint}
        value={memberText}
        onChangeText={setMemberText}
        multiline
        autoCapitalize="characters"
        style={[s.input, styles.members]}
      />
      {!members.includes(signer.address) && members.length > 0 && <Text style={s.small}>{t.notIncluded}</Text>}

      <Duration label={t.round} value={round} onChange={setRound} unit={roundUnit} onUnit={setRoundUnit} />
      <Duration label={t.grace} value={grace} onChange={setGrace} unit={graceUnit} onUnit={setGraceUnit} />

      {summary && <Text style={[s.body, { marginTop: space.lg }]}>{summary}</Text>}
      <Button label={t.submit} onPress={() => void submit()} busy={tx.busy} />
      {problem && (
        <Text accessibilityRole="alert" style={s.error}>
          {problem}
        </Text>
      )}
      <TxLine state={tx.state} error={tx.error} done={t.done} />
    </Screen>
  );
}

function Duration(props: { label: string; value: string; onChange: (value: string) => void; unit: TimeUnit; onUnit: (unit: TimeUnit) => void }) {
  const { p } = useStyles();
  const styles = makeStyles(p);
  return (
    <View>
      <Field label={props.label} value={props.value} onChangeText={props.onChange} keyboardType="number-pad" />
      <View style={styles.units} accessibilityRole="radiogroup">
        {UNITS.map((unit) => {
          const selected = unit === props.unit;
          return (
            <Pressable
              key={unit}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${props.label}: ${t.units[unit]}`}
              onPress={() => props.onUnit(unit)}
              style={[styles.unit, selected && styles.unitSelected]}
            >
              <Text style={[styles.unitText, selected && styles.unitTextSelected]}>{t.units[unit]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    members: { minHeight: 120, paddingVertical: space.sm, textAlignVertical: "top" },
    units: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm },
    unit: { alignItems: "center", borderColor: p.line, borderRadius: radius.control, borderWidth: 1, flexGrow: 1, justifyContent: "center", minHeight: minTouch, minWidth: 96, paddingHorizontal: space.sm, paddingVertical: space.xs },
    unitSelected: { backgroundColor: p.button, borderColor: p.button },
    unitText: { color: p.ink, fontSize: fontSize.body },
    unitTextSelected: { color: p.onButton, fontWeight: "600" },
  });
}
