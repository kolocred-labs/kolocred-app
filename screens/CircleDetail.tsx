import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { ContributionCard } from "@/components/ContributionCard";
import { useReadyMember } from "@/components/MemberSession";
import { useNavigation } from "@/components/Navigation";
import { useCircle } from "@/components/useCircle";
import { useTx } from "@/components/useTx";
import { Button, Card, Field, Heading, MONO, Screen, TxLine, useStyles } from "@/components/ui";
import { contributionCard, owesThisRound, pastRounds, phase, recipient, type Outcome } from "@/lib/circle";
import { formatAmount, shortAddress } from "@/lib/format";
import { shareLink } from "@/lib/saved-circles";
import { assetCode, closeRound, nowSecs, startCircle, withdraw } from "@/lib/stellar";
import { span, when } from "@/lib/time";
import { space } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.circle;

/** The web preview's own address, for share links; phones share the address alone. */
function webUrl(): string | undefined {
  return Platform.OS === "web" && typeof window !== "undefined" ? window.location.href : undefined;
}

export function CircleDetail({ address }: { address: string }) {
  const { s } = useStyles();
  const { config, signer, circles, rememberCircle, forget } = useReadyMember();
  const { back, go } = useNavigation();
  const { loaded, error, reload } = useCircle(address);
  const tx = useTx();
  const saved = circles.find((item) => item.address === address);
  // `null` until the member edits it, so the saved name shows once it loads.
  const [name, setName] = useState<string | null>(null);
  const shownName = name ?? saved?.name ?? "";
  const [now, setNow] = useState(nowSecs());
  const [pastOpen, setPastOpen] = useState<boolean | null>(null);

  // Opening a circle keeps it on this phone, so it shows in My circles.
  useEffect(() => {
    if (loaded && !saved) void rememberCircle(address, "");
  }, [loaded, saved, rememberCircle, address]);

  useEffect(() => {
    const timer = setInterval(() => setNow(nowSecs()), 1000);
    return () => clearInterval(timer);
  }, []);

  const title = saved?.name || messages.home.unnamed.replace("{short}", shortAddress(address));
  if (!loaded) {
    return (
      <Screen onBack={back}>
        <Heading>{title}</Heading>
        {error ? <Text style={s.error}>{error}</Text> : <Text style={s.waiting}>{t.loading}</Text>}
      </Screen>
    );
  }

  const { circle, paid } = loaded;
  const code = assetCode(config, circle.asset);
  const money = (amount: bigint) => formatAmount(amount, code);
  const me = signer.address;
  const isMember = circle.members.includes(me);
  const mine = circle.joined.get(me);
  const current = phase(circle, now);
  const label = (member: string) => (member === me ? t.you : shortAddress(member));
  const rows = contributionCard(circle, paid).map((row) => ({ label: label(row.member), cells: row.cells, highlight: row.member === me }));
  const history = pastRounds(circle, paid);
  const showPast = pastOpen ?? history.length <= 3;
  const outcomeStyle = (outcome: Outcome) => (outcome === "on_time" ? s.ok : outcome === "late" ? s.waiting : s.error);

  const act = async (send: Parameters<typeof tx.run>[0]) => {
    const done = await tx.run(send);
    if (done !== undefined) await reload();
  };

  return (
    <Screen onBack={back}>
      <Heading>{title}</Heading>
      <Text style={[s.small, { fontFamily: MONO, marginTop: space.xs }]} selectable>
        {address}
      </Text>

      <Card>
        {current.kind === "forming" && (
          <Text style={s.body}>{t.notStarted.replace("{joined}", String(current.joined)).replace("{of}", String(current.of))}</Text>
        )}
        {circle.status === "active" && (
          <>
            <Text style={[s.body, { fontWeight: "600" }]}>{recipient(circle, circle.round) === me
                ? t.turnYou.replace("{round}", String(circle.round))
                : t.turn.replace("{round}", String(circle.round)).replace("{who}", label(recipient(circle, circle.round) ?? ""))}</Text>
            <Text style={s.muted}>{t.pot.replace("{amount}", money(circle.pot))}</Text>
            {current.kind === "on_time" && <Text style={s.ok}>{t.onTimeUntil.replace("{time}", when(current.until, now))}</Text>}
            {current.kind === "late" && <Text style={s.waiting}>{t.lateUntil.replace("{time}", when(current.until, now))}</Text>}
            {current.kind === "closable" && <Text style={s.waiting}>{t.closable}</Text>}
          </>
        )}
        {current.kind === "finished" && <Text style={s.body}>{t.finished}</Text>}

        <Text style={[s.small, { marginBottom: space.sm, marginTop: space.lg }]}>{t.card}</Text>
        <ContributionCard rows={rows} currentRound={circle.status === "active" ? circle.round : undefined} />
      </Card>

      {!isMember && <Text style={[s.muted, { marginTop: space.lg }]}>{t.notMember}</Text>}

      {isMember && circle.status === "forming" && !mine && <Button label={t.join} onPress={() => go({ name: "join", address })} />}
      {circle.status === "forming" && circle.organizer === me && (
        <>
          {current.kind === "forming" && current.joined === current.of && <Text style={[s.muted, { marginTop: space.lg }]}>{t.startHint}</Text>}
          <Button label={t.start} onPress={() => void act((onState) => startCircle(config, signer, address, onState))} busy={tx.busy} disabled={circle.joined.size < circle.members.length} />
        </>
      )}
      {owesThisRound(circle, me) && current.kind !== "closable" && <Button label={t.contribute} onPress={() => go({ name: "contribute", address })} />}
      {current.kind === "closable" && <Button label={t.close} variant="outline" onPress={() => void act((onState) => closeRound(config, signer, address, onState))} busy={tx.busy} />}
      {circle.status === "finished" && mine && mine.claimable > 0n && (
        <Button label={t.withdraw.replace("{amount}", money(mine.claimable))} onPress={() => void act((onState) => withdraw(config, signer, address, onState))} busy={tx.busy} />
      )}
      <TxLine state={tx.state} error={tx.error} />

      {mine && (
        <Card label={t.yourMoney}>
          <Text style={s.small}>{t.yourMoney}</Text>
          <Text style={s.body}>{t.collateral.replace("{amount}", money(mine.collateral))}</Text>
          {mine.debt > 0n && <Text style={s.error}>{t.debt.replace("{amount}", money(mine.debt))}</Text>}
          {mine.claimable > 0n && <Text style={s.ok}>{t.claimable.replace("{amount}", money(mine.claimable))}</Text>}
        </Card>
      )}

      {history.length > 0 && (
        <Card label={t.pastRounds}>
          <Text style={s.small}>{t.pastRounds}</Text>
          <Text style={s.muted}>{t.pastRoundsCount.replace("{count}", String(history.length))}</Text>
          <Button
            label={showPast ? t.hidePastRounds : t.showPastRounds}
            variant="outline"
            onPress={() => setPastOpen(!showPast)}
          />
          {showPast &&
            history.map((item) => (
              <View key={item.round} style={{ marginTop: space.md }}>
                <Text style={[s.body, { fontWeight: "600" }]}>
                  {item.recipient === me
                    ? t.pastRoundRecipientYou.replace("{round}", String(item.round))
                    : t.pastRoundRecipient.replace("{round}", String(item.round)).replace("{who}", label(item.recipient))}
                </Text>
                {item.outcomes.map(({ member, outcome }) => (
                  <Text key={member} style={s.small}>
                    {label(member)} · <Text style={outcomeStyle(outcome)}>{t.status[outcome]}</Text>
                  </Text>
                ))}
              </View>
            ))}
        </Card>
      )}

      <Card label={t.rules}>
        <Text style={s.small}>{t.rules}</Text>
        <Text style={s.body}>
          {t.rulesBody
            .replace("{amount}", money(circle.contribution))
            .replace("{rounds}", String(circle.members.length))
            .replace("{round}", span(circle.roundSecs))
            .replace("{grace}", span(circle.graceSecs))}
        </Text>
        <Text style={[s.small, { marginTop: space.sm }]}>
          {t.organizer}: {label(circle.organizer)}
        </Text>
        {circle.members.map((member, index) => (
          <Text key={member} style={s.small}>
            {String(index + 1)}. {label(member)} · {circle.joined.has(member) ? t.joined : t.notJoined}
          </Text>
        ))}
      </Card>

      <Card label={t.share}>
        <Text style={s.small}>{t.share}</Text>
        <Text selectable style={[s.body, { fontFamily: MONO }]}>
          {shareLink(address, webUrl())}
        </Text>
        <Text style={[s.small, { marginTop: space.sm }]}>{t.shareHint}</Text>
      </Card>

      <View>
        <Field label={t.rename} value={shownName} onChangeText={setName} maxLength={40} />
        <Button label={t.save} variant="outline" onPress={() => void rememberCircle(address, shownName)} disabled={!shownName.trim()} />
        <Button
          label={t.forget}
          variant="danger"
          onPress={() => {
            void forget(address);
            back();
          }}
        />
      </View>
    </Screen>
  );
}
