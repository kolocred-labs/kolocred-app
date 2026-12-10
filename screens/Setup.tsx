import { useState } from "react";
import { Platform, Text } from "react-native";
import { useMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Heading, Screen, useStyles } from "@/components/ui";
import { useMessages } from "@/components/I18nProvider";

export function Setup({ next }: { next: () => void }) {
  const { s } = useStyles();
  const t = useMessages().setup;
  const { createAccount } = useMember();
  const { back } = useNavigation();
  const [busy, setBusy] = useState(false);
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
      <Button label={t.create} onPress={() => void create()} busy={busy} />
      {busy && <Text style={s.waiting}>{t.creating}</Text>}
      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </Screen>
  );
}
