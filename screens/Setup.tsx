import { useState } from "react";
import { Platform, Text } from "react-native";
import { useMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Card, Field, Heading, Screen, useStyles } from "@/components/ui";
import { isAccountId } from "@/lib/stellar";
import { getFreighterApi } from "@/lib/wallet";
import { space } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.setup;

export function Setup({ next }: { next: () => void }) {
  const { s } = useStyles();
  const { createAccount, connectFreighter, connectSep7Wallet } = useMember();
  const { back } = useNavigation();
  const [busy, setBusy] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletAddress, setWalletAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await createAccount();
      next();
    } catch (failure) {
      setError(t.failed.replace("{reason}", failure instanceof Error ? failure.message : String(failure)));
      setBusy(false);
    }
  };

  const handleFreighter = async () => {
    if (!getFreighterApi()) {
      setError(t.freighterMissing);
      return;
    }
    setWalletBusy(true);
    setError(null);
    try {
      await connectFreighter();
      next();
    } catch (failure) {
      setError(t.failed.replace("{reason}", failure instanceof Error ? failure.message : String(failure)));
      setWalletBusy(false);
    }
  };

  const handleSep7 = async () => {
    const trimmed = walletAddress.trim();
    if (!isAccountId(trimmed)) {
      setError(t.invalidWalletAddress);
      return;
    }
    setWalletBusy(true);
    setError(null);
    try {
      await connectSep7Wallet(trimmed);
      next();
    } catch (failure) {
      setError(t.failed.replace("{reason}", failure instanceof Error ? failure.message : String(failure)));
      setWalletBusy(false);
    }
  };

  return (
    <Screen onBack={back}>
      <Heading>{t.title}</Heading>
      <Text style={s.lead}>{t.lead}</Text>
      {t.points.map((point) => (
        <Text key={point} style={[s.body, { marginTop: 12 }]}>
          {"•  "}
          {point}
        </Text>
      ))}
      {Platform.OS === "web" && <Text style={[s.small, { marginTop: 12 }]}>{t.webNote}</Text>}
      <Button label={t.create} onPress={() => void create()} busy={busy} disabled={walletBusy} />
      {busy && <Text style={s.waiting}>{t.creating}</Text>}

      <Card label={t.walletTitle}>
        <Text accessibilityRole="header" style={[s.body, { fontWeight: "600" }]}>
          {t.walletTitle}
        </Text>
        <Text style={[s.small, { marginTop: space.xs }]}>{t.walletLead}</Text>
        {Platform.OS === "web" && (
          <Button label={t.connectFreighter} variant="outline" onPress={() => void handleFreighter()} busy={walletBusy} disabled={busy} />
        )}
        <Field
          label={t.walletAddressLabel}
          hint={t.walletAddressHint}
          value={walletAddress}
          onChangeText={setWalletAddress}
          autoCapitalize="characters"
          placeholder="G…"
        />
        <Button label={t.connectSep7} variant="outline" onPress={() => void handleSep7()} busy={walletBusy} disabled={busy || !walletAddress.trim()} />
      </Card>

      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </Screen>
  );
}
