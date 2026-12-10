import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { QrScanner } from "@/components/QrScanner";
import { useNavigation } from "@/components/Navigation";
import { useCircle } from "@/components/useCircle";
import { usePoll } from "@/components/usePoll";
import { Button, Card, Field, Heading, MONO, Screen, useStyles } from "@/components/ui";
import { owesThisRound, recipient } from "@/lib/circle";
import { formatAmount, shortAddress } from "@/lib/format";
import { circleFromLink, type SavedCircle } from "@/lib/saved-circles";
import { assetCode, readBalance } from "@/lib/stellar";
import { fontSize, minTouch, space, type Palette } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.home;

export function Home() {
  const { s } = useStyles();
  const { config, signer, circles } = useReadyMember();
  const { go } = useNavigation();
  const [balance, setBalance] = useState<bigint | null>(null);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const loadBalance = useCallback(async () => {
    try {
      setBalance(await readBalance(config, config.asset.contract, signer.address));
    } catch {
      // The balance is shown again on the next refresh.
    }
  }, [config, signer]);
  useEffect(() => {
    // Reading the network is a call to an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadBalance();
  }, [loadBalance]);
  usePoll(loadBalance, true);

  const open = () => {
    const address = circleFromLink(link);
    if (!address) {
      setLinkError(t.openInvalid);
      return;
    }
    setLinkError(null);
    setLink("");
    go({ name: "circle", address });
  };

  return (
    <Screen>
      <Heading>{t.title}</Heading>
      <Card>
        <Text style={s.small}>{t.account}</Text>
        <Text selectable style={[s.body, s.mono]}>
          {signer.address}
        </Text>
        {balance !== null && <Text style={[s.muted, { marginTop: space.sm }]}>{t.balance.replace("{amount}", formatAmount(balance, config.asset.code))}</Text>}
      </Card>

      {circles.length === 0 && <Text style={[s.muted, { marginTop: space.xl }]}>{t.empty}</Text>}
      {circles.map((saved) => (
        <CircleRow key={saved.address} saved={saved} onPress={() => go({ name: "circle", address: saved.address })} />
      ))}

      <Button label={t.create} onPress={() => go({ name: "create" })} />
      <Button label={t.record} variant="outline" onPress={() => go({ name: "record" })} />
      <Button label={t.consents} variant="outline" onPress={() => go({ name: "consents" })} />

      <Field label={t.openLabel} hint={t.openHint} value={link} onChangeText={setLink} autoCapitalize="none" onSubmitEditing={open} />
      <Button label={t.open} variant="outline" onPress={open} disabled={!link.trim()} />
      {!scanning && <Button label={messages.qr.scan} variant="outline" onPress={() => setScanning(true)} />}
      {scanning && (
        <QrScanner
          onScanned={(scannedAddress) => {
            setScanning(false);
            go({ name: "join", address: scannedAddress });
          }}
          onCancel={() => setScanning(false)}
        />
      )}
      {linkError && (
        <Text accessibilityRole="alert" style={s.error}>
          {linkError}
        </Text>
      )}
    </Screen>
  );
}

function CircleRow({ saved, onPress }: { saved: SavedCircle; onPress: () => void }) {
  const { s, p } = useStyles();
  const styles = makeStyles(p);
  const { config, signer } = useReadyMember();
  const { loaded, error } = useCircle(saved.address, false);
  const circle = loaded?.circle;
  const name = saved.name || t.unnamed.replace("{short}", shortAddress(saved.address));

  let line = "";
  let state: string | null = null;
  if (circle) {
    const code = assetCode(config, circle.asset);
    const amount = formatAmount(circle.contribution, code);
    if (circle.status === "forming") line = `${amount} · ${t.forming.replace("{joined}", String(circle.joined.size)).replace("{of}", String(circle.members.length))}`;
    else if (circle.status === "finished") line = `${amount} · ${t.finished}`;
    else {
      line = `${amount} · ${t.round.replace("{round}", String(circle.round)).replace("{rounds}", String(circle.members.length))}`;
      if (recipient(circle, circle.round) === signer.address) state = t.turn;
      else if (circle.joined.has(signer.address)) state = owesThisRound(circle, signer.address) ? t.owe : t.paid;
    }
  }

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={styles.row}>
      <Text style={styles.name}>{name}</Text>
      <Text style={[s.small, { fontFamily: MONO }]}>{shortAddress(saved.address)}</Text>
      {circle && <Text style={s.muted}>{line}</Text>}
      {state && <Text style={state === t.owe ? styles.owe : styles.ok}>{state}</Text>}
      {!circle && error && <Text style={s.error}>{error}</Text>}
    </Pressable>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    row: { backgroundColor: p.card, borderColor: p.line, borderRadius: 12, borderWidth: 1, marginTop: space.md, minHeight: minTouch, padding: space.lg },
    name: { color: p.ink, fontSize: fontSize.lead, fontWeight: "600" },
    owe: { color: p.ochre, fontSize: fontSize.body, fontWeight: "600", marginTop: space.xs },
    ok: { color: p.green, fontSize: fontSize.body, fontWeight: "600", marginTop: space.xs },
  });
}
