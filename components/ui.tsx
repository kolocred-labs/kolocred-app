/**
 * The few building blocks every screen uses, styled only from lib/theme.ts
 * (docs/DESIGN.md): the screen frame with the testnet banner, text styles,
 * cards, buttons, a labelled text field and the transaction status line.
 */
import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { TxState } from "@/lib/stellar";
import { fontSize, minTouch, paletteFor, radius, space, type Palette } from "@/lib/theme";
import messages from "@/messages/en.json";

/** IBM Plex Mono, bundled and loaded in App.tsx before the first screen. */
export const MONO = "IBMPlexMono_400Regular";
/** The semibold cut, for figures: a custom family needs its own face per weight. */
export const MONO_SEMIBOLD = "IBMPlexMono_600SemiBold";

function makeStyles(p: Palette, gutter: number) {
  return StyleSheet.create({
    screen: { backgroundColor: p.paper, flex: 1 },
    banner: {
      backgroundColor: p.card,
      borderBottomColor: p.line,
      borderBottomWidth: 1,
      color: p.ochre,
      fontSize: fontSize.small,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      textAlign: "center",
    },
    content: { alignSelf: "center", maxWidth: 640, paddingHorizontal: gutter, paddingVertical: space.xl, width: "100%" },
    back: { alignSelf: "flex-start", justifyContent: "center", marginBottom: space.sm, minHeight: minTouch, minWidth: minTouch, paddingRight: space.sm },
    backText: { color: p.indigo, fontSize: fontSize.body, fontWeight: "600" },
    h1: { color: p.ink, fontSize: fontSize.h1, fontWeight: "600", lineHeight: fontSize.h1 * 1.2 },
    h2: { color: p.ink, fontSize: fontSize.h2, fontWeight: "600", marginBottom: space.md, marginTop: space.xxl },
    lead: { color: p.muted, fontSize: fontSize.lead, lineHeight: fontSize.lead * 1.5, marginTop: space.md },
    body: { color: p.ink, fontSize: fontSize.body, lineHeight: fontSize.body * 1.5 },
    muted: { color: p.muted, fontSize: fontSize.body, lineHeight: fontSize.body * 1.5 },
    small: { color: p.muted, fontSize: fontSize.small, lineHeight: fontSize.small * 1.5 },
    mono: { color: p.ink, fontFamily: MONO },
    card: { backgroundColor: p.card, borderColor: p.line, borderRadius: radius.card, borderWidth: 1, marginTop: space.xl, padding: space.lg },
    button: { alignItems: "center", borderRadius: radius.card, justifyContent: "center", marginTop: space.md, minHeight: minTouch, paddingHorizontal: space.lg, paddingVertical: space.sm },
    primary: { backgroundColor: p.button },
    primaryText: { color: p.onButton, flexShrink: 1, fontSize: fontSize.body, fontWeight: "600", textAlign: "center" },
    outline: { borderColor: p.line, borderWidth: 1 },
    outlineText: { color: p.ink, flexShrink: 1, fontSize: fontSize.body, fontWeight: "600", textAlign: "center" },
    danger: { borderColor: p.red, borderWidth: 1 },
    dangerText: { color: p.red, flexShrink: 1, fontSize: fontSize.body, fontWeight: "600", textAlign: "center" },
    disabled: { opacity: 0.5 },
    label: { color: p.ink, fontSize: fontSize.body, fontWeight: "600", marginTop: space.lg },
    input: {
      backgroundColor: p.card,
      borderColor: p.line,
      borderRadius: radius.control,
      borderWidth: 1,
      color: p.ink,
      fontFamily: MONO,
      fontSize: fontSize.body,
      marginTop: space.sm,
      minHeight: minTouch,
      paddingHorizontal: space.md,
    },
    waiting: { color: p.ochre, fontSize: fontSize.body, marginTop: space.md },
    error: { color: p.red, fontSize: fontSize.body, marginTop: space.md },
    ok: { color: p.indigo, fontSize: fontSize.body, fontWeight: "600", marginTop: space.md },
  });
}

export type Styles = ReturnType<typeof makeStyles>;

/** The styles for the phone's colour scheme and width. */
export function useStyles(): { s: Styles; p: Palette } {
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  return useMemo(() => {
    const p = paletteFor(scheme);
    return { s: makeStyles(p, width >= 600 ? space.xl : space.lg), p };
  }, [scheme, width]);
}

/** A screen: safe area, testnet banner, scrolling content and an optional back link. */
export function Screen({ children, onBack }: { children: React.ReactNode; onBack?: () => void }) {
  const { s } = useStyles();
  return (
    <SafeAreaView style={s.screen} edges={["top", "left", "right"]}>
      <Text accessibilityRole="alert" style={s.banner}>
        {messages.site.testnetBanner}
      </Text>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {onBack && (
          <Pressable accessibilityRole="button" accessibilityLabel={messages.nav.back} onPress={onBack} style={s.back}>
            <Text style={s.backText}>{messages.nav.back}</Text>
          </Pressable>
        )}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  const { s } = useStyles();
  return (
    <Text accessibilityRole="header" style={s.h1}>
      {children}
    </Text>
  );
}

export function Card({ children, label }: { children: React.ReactNode; label?: string }) {
  const { s } = useStyles();
  return (
    <View style={s.card} accessibilityLabel={label}>
      {children}
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger";
  disabled?: boolean;
  busy?: boolean;
}

/** A full-width button at least 48 dp tall; `busy` shows a spinner and blocks presses. */
export function Button({ label, onPress, variant = "primary", disabled = false, busy = false }: ButtonProps) {
  const { s, p } = useStyles();
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[s.button, s[variant], off && s.disabled]}
    >
      {busy ? <ActivityIndicator color={variant === "primary" ? p.onButton : p.ink} /> : <Text style={s[`${variant}Text`]}>{label}</Text>}
    </Pressable>
  );
}

/** A labelled text field; the label is also its accessibility label. */
export function Field({ label, hint, ...input }: { label: string; hint?: string } & TextInputProps) {
  const { s, p } = useStyles();
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      {hint && <Text style={s.small}>{hint}</Text>}
      <TextInput accessibilityLabel={label} accessibilityHint={hint} placeholderTextColor={p.muted} style={s.input} autoCorrect={false} {...input} />
    </View>
  );
}

/** One line for a transaction in progress, done, or failed. */
export function TxLine({ state, error, done }: { state: TxState | null; error: string | null; done?: string }) {
  const { s } = useStyles();
  if (error) {
    return (
      <Text accessibilityRole="alert" style={s.error}>
        {error}
      </Text>
    );
  }
  if (!state) return null;
  if (state === "confirmed") {
    return (
      <Text accessibilityLiveRegion="polite" style={s.ok}>
        {done ?? messages.tx.confirmed}
      </Text>
    );
  }
  return (
    <Text accessibilityLiveRegion="polite" style={s.waiting}>
      {messages.tx[state]}
    </Text>
  );
}
