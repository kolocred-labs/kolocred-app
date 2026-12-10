import { useEffect, useState } from "react";
import { Text } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Card, Heading, MONO, Screen, useStyles } from "@/components/ui";
import { CreditApiError, type AccessEntry } from "@/lib/credit-api";
import { shortAddress } from "@/lib/format";
import { useMessages } from "@/components/I18nProvider";

export function AccessLog() {
  const { s } = useStyles();
  const messages = useMessages();
  const t = messages.log;
  const { creditApi } = useReadyMember();
  const { back } = useNavigation();
  const [entries, setEntries] = useState<AccessEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!creditApi) return;
    creditApi.accessLog().then(setEntries, (failure: unknown) =>
      setError(failure instanceof CreditApiError && failure.code !== "UNREACHABLE" ? failure.message : messages.consents.unreachable),
    );
  }, [creditApi, messages.consents.unreachable]);

  return (
    <Screen onBack={back}>
      <Heading>{t.title}</Heading>
      {!creditApi && <Text style={s.muted}>{messages.consents.noApi}</Text>}
      {entries && entries.length === 0 && <Text style={[s.muted, { marginTop: 16 }]}>{t.empty}</Text>}
      {entries?.map((entry) => (
        <Card key={entry.id}>
          <Text style={[s.body, { fontFamily: MONO }]}>{shortAddress(entry.lender)}</Text>
          <Text style={entry.allowed ? s.ok : s.error}>{entry.allowed ? t.allowed : t.refused}</Text>
          <Text style={s.small}>{new Date(entry.at).toLocaleString()}</Text>
        </Card>
      ))}
      {error && <Text style={s.error}>{error}</Text>}
    </Screen>
  );
}
