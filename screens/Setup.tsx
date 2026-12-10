import { useState } from "react";
import { Platform, Text } from "react-native";
import { useMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Card, Field, Heading, Screen, useStyles } from "@/components/ui";
import messages from "@/messages/en.json";

const t = messages.setup;

export function Setup({ next }: { next: () => void }) {
  const { s } = useStyles();
  const { createAccount, restoreAccount } = useMember();
  const { back } = useNavigation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [phrase, setPhrase] = useState("");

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

  const restore = async () => {
    setBusy(true);
    setError(null);
    try {
      await restoreAccount(phrase);
      setPhrase("");
      next();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      setBusy(false);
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
      <Button label={t.create} onPress={() => void create()} busy={busy && !restoring} disabled={busy} />
      {!restoring && <Button label={t.restoreToggle} variant="outline" onPress={() => { setError(null); setRestoring(true); }} disabled={busy} />}
      {restoring && (
        <Card label={t.restoreTitle}>
          <Text style={s.body}>{t.restoreLead}</Text>
          <Field
            label={t.restoreLabel}
            hint={t.restoreHint}
            value={phrase}
            onChangeText={setPhrase}
            multiline
            autoCapitalize="none"
          />
          <Button label={t.restoreSubmit} onPress={() => void restore()} busy={busy} disabled={!phrase.trim()} />
          <Button label={t.restoreCancel} variant="outline" onPress={() => { setPhrase(""); setError(null); setRestoring(false); }} disabled={busy} />
        </Card>
      )}
      {busy && <Text style={s.waiting}>{restoring ? t.restoring : t.creating}</Text>}
      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </Screen>
  );
}
