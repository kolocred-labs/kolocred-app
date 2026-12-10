import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { useCircle } from "@/components/useCircle";
import { useTx } from "@/components/useTx";
import { Button, Card, Heading, Screen, TxLine, useStyles } from "@/components/ui";
import { formatAmount, shortAddress } from "@/lib/format";
import { assetCode, joinCircle, readBalance } from "@/lib/stellar";
import { span } from "@/lib/time";
import { fontSize, space, type Palette } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.join;

export function Join({ address }: { address: string }) {
  const { s, p } = useStyles();
  const styles = makeStyles(p);
  const { config, signer, circles, rememberCircle, reminderPref, setReminderPreference } = useReadyMember();
  const { back, replace } = useNavigation();
  const { loaded, error } = useCircle(address, false);
  const tx = useTx();
  const [balance, setBalance] = useState<bigint | null>(null);
  const [askReminder, setAskReminder] = useState(false);
  const circle = loaded?.circle;
  const saved = circles.find((item) => item.address === address);
  const name = saved?.name || shortAddress(address);

  useEffect(() => {
    if (!circle) return;
    readBalance(config, circle.asset, signer.address).then(setBalance, () => undefined);
  }, [config, circle, signer]);

  if (!circle) {
    return (
      <Screen onBack={back}>
        <Heading>{t.title.replace("{name}", name)}</Heading>
        {error ? <Text style={s.error}>{error}</Text> : <Text style={s.waiting}>{messages.circle.loading}</Text>}
      </Screen>
    );
  }

  const code = assetCode(config, circle.asset);
  const amount = formatAmount(circle.contribution, code);
  const turn = circle.members.indexOf(signer.address) + 1;
  const rows: [string, string][] = [
    [t.contribution, amount],
    [t.collateral, amount],
    [t.rounds, String(circle.members.length)],
    [t.yourTurn, turn > 0 ? t.yourTurnValue.replace("{round}", String(turn)) : messages.circle.notMember],
    [t.roundLength, span(circle.roundSecs)],
    [t.grace, span(circle.graceSecs)],
  ];

  const join = async () => {
    const done = await tx.run((onState) => joinCircle(config, signer, address, onState));
    if (done !== undefined) {
      if (!saved) await rememberCircle(address, "");
      if (reminderPref === "unset") {
        setAskReminder(true);
        return;
      }
      replace({ name: "circle", address });
    }
  };

  return (
    <Screen onBack={back}>
      <Heading>{t.title.replace("{name}", name)}</Heading>
      <Text style={s.lead}>{t.lead}</Text>
      <Card>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={s.muted}>{label}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        ))}
        <Text style={[s.small, { marginTop: space.md }]}>{t.collateralHint}</Text>
      </Card>
      <Text style={[s.body, { marginTop: space.lg }]}>
        {t.members}: {circle.joined.size} / {circle.members.length}
      </Text>
      {balance !== null && <Text style={s.muted}>{t.balance.replace("{amount}", formatAmount(balance, code))}</Text>}
      <Button label={t.confirm.replace("{amount}", amount)} onPress={() => void join()} busy={tx.busy} disabled={turn === 0 || circle.status !== "forming"} />
      <TxLine state={tx.state} error={tx.error} done={t.done} />
      {askReminder && (
        <Card label={messages.reminders.title}>
          <Text style={[s.body, { fontWeight: "600" }]}>{messages.reminders.title}</Text>
          <Text style={[s.muted, { marginTop: space.xs }]}>{messages.reminders.promptBody}</Text>
          <Button
            label={messages.reminders.enable}
            onPress={() => {
              void setReminderPreference("enabled").then(() => replace({ name: "circle", address }));
            }}
          />
          <Button
            label={messages.reminders.decline}
            variant="outline"
            onPress={() => {
              void setReminderPreference("declined").then(() => replace({ name: "circle", address }));
            }}
          />
        </Card>
      )}
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: space.xs },
    value: { color: p.ink, fontSize: fontSize.body, fontWeight: "600" },
  });
}
