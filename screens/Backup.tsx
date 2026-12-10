import { useCallback, useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, Text, View } from "react-native";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { Button, Card, Field, Heading, MONO, MONO_SEMIBOLD, Screen, useStyles } from "@/components/ui";
import { KeyUnavailableError, type BackupMaterial } from "@/lib/keys";
import { pickConfirmationIndices } from "@/lib/sep5";
import { fontSize, radius, space, type Palette } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.backup;

export function Backup() {
  const { s, p } = useStyles();
  const styles = makeStyles(p);
  const { backedUp, readBackup, confirmBackedUp } = useReadyMember();
  const { back } = useNavigation();
  const [material, setMaterial] = useState<BackupMaterial | null>(null);
  const [step, setStep] = useState<"locked" | "show" | "confirm" | "done">("locked");
  const [indices, setIndices] = useState<number[]>([]);
  const [answers, setAnswers] = useState<string[]>(["", "", ""]);
  const [legacyCheck, setLegacyCheck] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wipe = useCallback(() => {
    setMaterial(null);
    setAnswers(["", "", ""]);
    setLegacyCheck("");
    setStep((current) => (current === "done" ? "done" : "locked"));
  }, []);

  // Never keep the phrase or secret in screen state longer than the screen is visible.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") wipe();
    });
    const onVisibility = () => {
      if (typeof document !== "undefined" && document.hidden) wipe();
    };
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      sub.remove();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      setMaterial(null);
    };
  }, [wipe]);

  const reveal = async () => {
    setBusy(true);
    setError(null);
    try {
      const loaded = await readBackup();
      setMaterial(loaded);
      if (loaded.kind === "phrase") {
        setIndices(pickConfirmationIndices(loaded.words.length, 3));
        setAnswers(["", "", ""]);
      } else {
        setLegacyCheck("");
      }
      setStep("show");
    } catch (failure) {
      setError(failure instanceof KeyUnavailableError ? messages.keys.cancelled : t.unlockFailed);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!material) return;
    setError(null);
    if (material.kind === "phrase") {
      const allMatch = indices.every((wordIdx, pos) => answers[pos]?.trim().toLowerCase() === material.words[wordIdx]);
      if (!allMatch) {
        setError(t.mismatch);
        return;
      }
    } else {
      const expected = material.secret.slice(-4).toUpperCase();
      if (legacyCheck.trim().toUpperCase() !== expected) {
        setError(t.legacyMismatch);
        return;
      }
    }
    await confirmBackedUp();
    setMaterial(null);
    setAnswers(["", "", ""]);
    setLegacyCheck("");
    setStep("done");
  };

  return (
    <Screen onBack={back}>
      <Heading>{t.title}</Heading>
      <Text style={s.lead}>{t.lead}</Text>
      {backedUp && step === "locked" && <Text style={s.ok}>{t.alreadyBackedUp}</Text>}

      {step === "locked" && (
        <Card>
          <Text style={s.body}>{t.warning}</Text>
          <Text style={[s.small, { marginTop: space.sm }]}>{t.noScreenshots}</Text>
          <Button label={t.reveal} onPress={() => void reveal()} busy={busy} />
        </Card>
      )}

      {step === "show" && material?.kind === "phrase" && (
        <Card label={t.phraseLabel}>
          <Text style={s.small}>{t.writeDown}</Text>
          <View style={styles.grid}>
            {material.words.map((word, index) => (
              <View key={`${String(index)}-${word}`} style={styles.wordBox}>
                <Text style={styles.wordNum}>{String(index + 1)}.</Text>
                <Text selectable={false} style={styles.wordText}>
                  {word}
                </Text>
              </View>
            ))}
          </View>
          <Text style={[s.small, { marginTop: space.md }]}>{t.neverShare}</Text>
          <Button label={t.written} onPress={() => setStep("confirm")} />
          <Button label={t.hide} variant="outline" onPress={wipe} />
        </Card>
      )}

      {step === "show" && material?.kind === "secret" && (
        <Card label={t.legacyTitle}>
          <Text style={s.body}>{t.legacyLead}</Text>
          <Text selectable={false} style={[s.body, { fontFamily: MONO_SEMIBOLD, marginTop: space.md }]}>
            {material.secret}
          </Text>
          <Text style={[s.small, { marginTop: space.md }]}>{t.neverShare}</Text>
          <Button label={t.written} onPress={() => setStep("confirm")} />
          <Button label={t.hide} variant="outline" onPress={wipe} />
        </Card>
      )}

      {step === "confirm" && material?.kind === "phrase" && (
        <Card label={t.confirmTitle}>
          <Text style={s.body}>{t.confirmLead}</Text>
          {indices.map((wordIdx, pos) => (
            <Field
              key={wordIdx}
              label={t.wordPrompt.replace("{n}", String(wordIdx + 1))}
              value={answers[pos] ?? ""}
              onChangeText={(val) =>
                setAnswers((prev) => prev.map((item, i) => (i === pos ? val : item)))
              }
              autoCapitalize="none"
            />
          ))}
          <Button label={t.confirmButton} onPress={() => void verify()} />
          <Button label={t.showAgain} variant="outline" onPress={() => setStep("show")} />
        </Card>
      )}

      {step === "confirm" && material?.kind === "secret" && (
        <Card label={t.confirmTitle}>
          <Text style={s.body}>{t.legacyConfirmLead}</Text>
          <Field label={t.legacyConfirmPrompt} value={legacyCheck} onChangeText={setLegacyCheck} autoCapitalize="characters" maxLength={4} />
          <Button label={t.confirmButton} onPress={() => void verify()} />
          <Button label={t.showAgain} variant="outline" onPress={() => setStep("show")} />
        </Card>
      )}

      {step === "done" && (
        <Card>
          <Text style={s.ok}>{t.done}</Text>
          <Button label={messages.nav.back} variant="outline" onPress={back} />
        </Card>
      )}

      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </Screen>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.md },
    wordBox: {
      alignItems: "center",
      backgroundColor: p.paper,
      borderColor: p.line,
      borderRadius: radius.control,
      borderWidth: 1,
      flexDirection: "row",
      gap: space.xs,
      minWidth: "46%",
      paddingHorizontal: space.sm,
      paddingVertical: space.xs,
    },
    wordNum: { color: p.muted, fontFamily: MONO, fontSize: fontSize.small, width: 24 },
    wordText: { color: p.ink, fontFamily: MONO_SEMIBOLD, fontSize: fontSize.body },
  });
}
