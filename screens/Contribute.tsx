import { useEffect, useState } from "react";
import { Text } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { useCircle } from "@/components/useCircle";
import { useTx } from "@/components/useTx";
import { Button, Card, Heading, MONO_SEMIBOLD, Screen, TxLine, useStyles } from "@/components/ui";
import { phase } from "@/lib/circle";
import { formatAccessibleAmount, formatAmount } from "@/lib/format";
import { assetCode, contribute, nowSecs, readBalance } from "@/lib/stellar";
import { when } from "@/lib/time";
import { fontSize, space } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.contribute;

export function Contribute({ address }: { address: string }) {
  const { s, p } = useStyles();
  const { config, signer } = useReadyMember();
  const { back } = useNavigation();
  const { loaded, error } = useCircle(address, false);
  const tx = useTx();
  const [balance, setBalance] = useState<bigint | null>(null);
  const [now, setNow] = useState(nowSecs());
  const circle = loaded?.circle;

  useEffect(() => {
    const timer = setInterval(() => setNow(nowSecs()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!circle) return;
    readBalance(config, circle.asset, signer.address).then(setBalance, () => undefined);
  }, [config, circle, signer, tx.state]);

  if (!circle) {
    return <Screen onBack={back}>{error ? <Text style={s.error}>{error}</Text> : <Text style={s.waiting}>{messages.circle.loading}</Text>}</Screen>;
  }

  const code = assetCode(config, circle.asset);
  const amount = formatAmount(circle.contribution, code);
  const current = phase(circle, now);
  const open = current.kind === "on_time" || current.kind === "late";
  const paid = tx.state === "confirmed" && !tx.error;

  return (
    <Screen onBack={back}>
      <Heading>{t.title.replace("{round}", String(circle.round))}</Heading>
      <Card>
        <Text style={s.small}>{t.amount}</Text>
        <Text accessibilityLabel={formatAccessibleAmount(circle.contribution, code)} style={{ color: p.ink, fontFamily: MONO_SEMIBOLD, fontSize: fontSize.figure }}>{amount}</Text>
        {current.kind === "on_time" && <Text style={s.ok}>{t.onTime.replace("{time}", when(current.until, now))}</Text>}
        {current.kind === "late" && <Text style={s.waiting}>{t.late.replace("{time}", when(current.until, now))}</Text>}
        {!open && <Text style={s.error}>{t.closed}</Text>}
        {balance !== null && <Text accessibilityLabel={t.balance.replace("{amount}", formatAccessibleAmount(balance, code))} style={[s.muted, { marginTop: space.md }]}>{t.balance.replace("{amount}", formatAmount(balance, code))}</Text>}
      </Card>
      {!paid && (
        <Button
          label={t.confirm.replace("{amount}", amount)}
          onPress={() => void tx.run((onState) => contribute(config, signer, address, onState))}
          busy={tx.busy}
          disabled={!open}
        />
      )}
      <TxLine state={tx.state} error={tx.error} done={t.done} />
      {paid && <Button label={messages.nav.back} variant="outline" onPress={back} />}
    </Screen>
  );
}
