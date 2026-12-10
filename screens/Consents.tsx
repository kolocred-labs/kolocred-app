import { useCallback, useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Card, Field, Heading, MONO, Screen, useStyles } from "@/components/ui";
import { CreditApiError, consentMessage, isActive, rfc3339, type Consent } from "@/lib/credit-api";
import { shortAddress } from "@/lib/format";
import { KeyUnavailableError } from "@/lib/keys";
import { isAccountId } from "@/lib/stellar";
import { day } from "@/lib/time";
import { space } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.consents;
const DAY_MS = 86_400_000;

function failureText(error: unknown): string {
  if (error instanceof KeyUnavailableError) return messages.keys.cancelled;
  if (error instanceof CreditApiError) {
    if (error.code === "UNREACHABLE") return t.unreachable;
    if (error.code === "ALREADY_REVOKED") return t.alreadyRevoked;
    if (error.code === "NOT_FOUND") return t.notFound;
    return error.message;
  }
  return t.unreachable;
}

export function Consents() {
  const { s } = useStyles();
  const { config, signer, creditApi } = useReadyMember();
  const { back, go } = useNavigation();
  const [consents, setConsents] = useState<Consent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lender, setLender] = useState("");
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokedDone, setRevokedDone] = useState(false);
  // The screen's clock: when it opened, for the expiry and for what is still active.
  const [openedAt] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!creditApi) return;
    try {
      setConsents(await creditApi.consents());
      setError(null);
    } catch (failure) {
      setError(failureText(failure));
    }
  }, [creditApi]);

  useEffect(() => {
    // Reading the credit API is a call to an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const dayCount = /^\d{1,3}$/.test(days.trim()) ? Number(days.trim()) : 0;
  const validDays = dayCount >= 1 && dayCount <= 365;
  const validLender = isAccountId(lender.trim()) && lender.trim() !== signer.address;
  // Rounded to the second, as the signed message holds it.
  const expiresAt = useMemo(() => new Date(Math.floor((openedAt + dayCount * DAY_MS) / 1000) * 1000), [openedAt, dayCount]);
  const preview = validLender && validDays ? consentMessage({ passphrase: config.passphrase, member: signer.address, lender: lender.trim(), expiresAt: rfc3339(expiresAt), nonce: "…" }) : null;

  const grant = async () => {
    if (!creditApi) return;
    if (!validLender) return setError(t.invalidLender);
    if (!validDays) return setError(t.invalidDays);
    setBusy(true);
    setDone(false);
    setRevokedDone(false);
    setError(null);
    try {
      await creditApi.grant(lender.trim(), expiresAt);
      setDone(true);
      setLender("");
      await load();
    } catch (failure) {
      setError(failureText(failure));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (consent: Consent) => {
    if (!creditApi) return;
    setRevokingId(consent.id);
    setDone(false);
    setRevokedDone(false);
    setError(null);
    try {
      await creditApi.revoke(consent.id);
      setConfirmingId(null);
      setRevokedDone(true);
      await load();
    } catch (failure) {
      setError(failureText(failure));
    } finally {
      setRevokingId(null);
    }
  };

  const now = new Date(openedAt);
  const active = (consents ?? []).filter((consent) => isActive(consent, now));
  const past = (consents ?? []).filter((consent) => !isActive(consent, now));

  return (
    <Screen onBack={back}>
      <Heading>{t.title}</Heading>
      <Text style={s.lead}>{t.lead}</Text>

      {!creditApi && <Text style={[s.muted, { marginTop: space.lg }]}>{t.noApi}</Text>}

      {creditApi && (
        <>
          <Text accessibilityRole="header" style={s.h2}>
            {t.active}
          </Text>
          {consents && active.length === 0 && <Text style={s.muted}>{t.none}</Text>}
          {active.map((consent) => {
            const lenderShort = shortAddress(consent.lender);
            const isConfirming = confirmingId === consent.id;
            const isRevoking = revokingId === consent.id;
            return (
              <Card key={consent.id}>
                <Text style={[s.body, { fontFamily: MONO }]}>{lenderShort}</Text>
                <Text style={s.ok}>{t.until.replace("{date}", day(consent.expiresAt))}</Text>
                {!isConfirming ? (
                  <Button
                    label={t.revoke}
                    variant="outline"
                    onPress={() => {
                      setConfirmingId(consent.id);
                      setError(null);
                      setRevokedDone(false);
                    }}
                    disabled={revokingId !== null}
                  />
                ) : (
                  <View style={{ marginTop: space.md }}>
                    <Text style={s.body}>{t.revokeConfirm.replace("{lender}", lenderShort)}</Text>
                    <Button label={t.revokeYes} variant="danger" onPress={() => void revoke(consent)} busy={isRevoking} />
                    <Button label={t.revokeCancel} variant="outline" onPress={() => setConfirmingId(null)} disabled={isRevoking} />
                  </View>
                )}
              </Card>
            );
          })}
          {revokedDone && <Text style={[s.ok, { marginTop: space.sm }]}>{t.revokedDone}</Text>}

          <Text accessibilityRole="header" style={s.h2}>
            {t.grantTitle}
          </Text>
          <Field label={t.lender} value={lender} onChangeText={setLender} autoCapitalize="characters" placeholder="G…" />
          <Field label={t.days} value={days} onChangeText={setDays} keyboardType="number-pad" />
          {preview && (
            <View style={{ marginTop: space.lg }}>
              <Text style={s.small}>{t.preview}</Text>
              <Text selectable style={[s.small, { fontFamily: MONO, marginTop: space.xs }]}>
                {preview}
              </Text>
            </View>
          )}
          <Button label={t.grant} onPress={() => void grant()} busy={busy} disabled={!lender.trim()} />
          {done && <Text style={s.ok}>{t.granted}</Text>}

          {past.length > 0 && (
            <>
              <Text accessibilityRole="header" style={s.h2}>
                {t.past}
              </Text>
              {past.map((consent) => (
                <Text key={consent.id} style={s.muted}>
                  {shortAddress(consent.lender)} ·{" "}
                  {consent.revokedAt ? t.revoked.replace("{date}", day(consent.revokedAt)) : t.expired.replace("{date}", day(consent.expiresAt))}
                </Text>
              ))}
            </>
          )}

          <Button label={t.log} variant="outline" onPress={() => go({ name: "log" })} />
        </>
      )}
      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </Screen>
  );
}
