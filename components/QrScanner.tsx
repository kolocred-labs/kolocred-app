/**
 * Scans a KoloCred circle QR code via the device camera when available, with a
 * clear permission-refused message and a paste fallback on web or devices
 * without camera scanning support.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Button, Card, Field, useStyles } from "@/components/ui";
import { parseScannedCircle } from "@/lib/qr";
import { space } from "@/lib/theme";
import messages from "@/messages/en.json";

const t = messages.qr;

interface BarcodeDetectorLike {
  detect(source: unknown): Promise<{ rawValue?: string }[]>;
}

interface BarcodeDetectorCtor {
  new (options: { formats: string[] }): BarcodeDetectorLike;
}

type CameraStatus = "idle" | "requesting" | "scanning" | "denied" | "unavailable";

export function QrScanner({ onScanned, onCancel }: { onScanned: (address: string) => void; onCancel: () => void }) {
  const { s } = useStyles();
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [paste, setPaste] = useState("");
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<{ getTracks: () => { stop: () => void }[] } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopCamera = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handlePayload = useCallback(
    (raw: string) => {
      const parsed = parseScannedCircle(raw);
      if (!parsed.ok) {
        setError(t.notACircle);
        return;
      }
      setError(null);
      stopCamera();
      onScanned(parsed.address);
    },
    [onScanned, stopCamera],
  );

  const startCamera = useCallback(async () => {
    setError(null);
    if (Platform.OS !== "web" || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("unavailable");
      return;
    }
    const Detector = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Detector) {
      setStatus("unavailable");
      return;
    }
    setStatus("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      const detector = new Detector({ formats: ["qr_code"] });
      const video = document.createElement("video");
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      await video.play();
      setStatus("scanning");
      timerRef.current = setInterval(() => {
        detector
          .detect(video)
          .then((codes) => {
            const raw = codes[0]?.rawValue;
            if (raw) handlePayload(raw);
          })
          .catch(() => undefined);
      }, 400);
    } catch (failure) {
      stopCamera();
      const name = failure instanceof Error ? failure.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setStatus("denied");
      } else {
        setStatus("unavailable");
      }
    }
  }, [handlePayload, stopCamera]);

  return (
    <Card label={t.scanTitle}>
      <Text style={s.h2}>{t.scanTitle}</Text>
      <Text style={s.small}>{t.scanHint}</Text>

      {status === "idle" && <Button label={t.allowCamera} onPress={() => void startCamera()} />}
      {status === "requesting" && <Text style={s.waiting}>{t.requestingCamera}</Text>}
      {status === "scanning" && <Text style={s.ok}>{t.scanning}</Text>}
      {status === "denied" && (
        <Text accessibilityRole="alert" style={s.error}>
          {t.cameraDenied}
        </Text>
      )}
      {status === "unavailable" && <Text style={[s.muted, { marginTop: space.sm }]}>{t.cameraUnavailable}</Text>}

      <View style={{ marginTop: space.md }}>
        <Field
          label={t.pasteLabel}
          hint={t.pasteHint}
          value={paste}
          onChangeText={setPaste}
          autoCapitalize="none"
          onSubmitEditing={() => handlePayload(paste)}
        />
        <Button label={t.useLink} variant="outline" onPress={() => handlePayload(paste)} disabled={!paste.trim()} />
      </View>

      {error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}

      <Button
        label={t.closeScanner}
        variant="outline"
        onPress={() => {
          stopCamera();
          onCancel();
        }}
      />
    </Card>
  );
}
