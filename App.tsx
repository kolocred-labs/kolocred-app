import { IBMPlexMono_400Regular, IBMPlexMono_600SemiBold, useFonts } from "@expo-google-fonts/ibm-plex-mono";
import { StatusBar } from "expo-status-bar";
import { Platform, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { LanguageProvider, useLanguage } from "@/components/Language";
import { MemberSessionProvider, useMember } from "@/components/MemberSession";
import { NavigationProvider, useNavigation, type Route } from "@/components/Navigation";
import { Screen } from "@/components/ui";
import { circleFromLink } from "@/lib/saved-circles";
import { AccessLog } from "@/screens/AccessLog";
import { CircleDetail } from "@/screens/CircleDetail";
import { Consents } from "@/screens/Consents";
import { Contribute } from "@/screens/Contribute";
import { Create } from "@/screens/Create";
import { Home } from "@/screens/Home";
import { Join } from "@/screens/Join";
import { Record } from "@/screens/Record";
import { Setup } from "@/screens/Setup";
import { Welcome } from "@/screens/Welcome";

/** A circle in the web preview's address (`?circle=C…`), opened after set-up. */
function linkedCircle(): string | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  return circleFromLink(window.location.search);
}

function Screens() {
  // Draws the open screen again when the member changes the language.
  useLanguage();
  const { session } = useMember();
  const { route, reset } = useNavigation();
  const linked = linkedCircle();
  const afterSetup = () => reset(...([{ name: "home" }, ...(linked ? [{ name: "circle", address: linked }] : [])] as Route[]));

  // Screens past Set up need a member; anything else falls back to Welcome.
  const ready = session.status === "ready";
  switch (route.name) {
    case "setup":
      return <Setup next={afterSetup} />;
    case "home":
      return ready ? <Home /> : <Welcome />;
    case "create":
      return ready ? <Create /> : <Welcome />;
    case "circle":
      return ready ? <CircleDetail key={route.address} address={route.address} /> : <Welcome />;
    case "join":
      return ready ? <Join address={route.address} /> : <Welcome />;
    case "contribute":
      return ready ? <Contribute address={route.address} /> : <Welcome />;
    case "record":
      return ready ? <Record /> : <Welcome />;
    case "consents":
      return ready ? <Consents /> : <Welcome />;
    case "log":
      return ready ? <AccessLog /> : <Welcome />;
    default:
      return <Welcome />;
  }
}

/** Waits for the key check, then opens My circles (and a linked circle) for a set-up phone. */
function Start() {
  const { session } = useMember();
  if (session.status === "loading") return <Screen>{null}</Screen>;
  const linked = linkedCircle();
  const initial: Route[] =
    session.status === "ready" ? [{ name: "home" }, ...(linked ? [{ name: "circle" as const, address: linked }] : [])] : [{ name: "welcome" }];
  return (
    <NavigationProvider initial={initial}>
      <Screens />
    </NavigationProvider>
  );
}

export default function App() {
  const scheme = useColorScheme();
  // Amounts and addresses are set in IBM Plex Mono (docs/DESIGN.md). If the
  // font cannot load, the app still opens with the platform font.
  const [fontsLoaded, fontError] = useFonts({ IBMPlexMono_400Regular, IBMPlexMono_600SemiBold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <LanguageProvider>
        <MemberSessionProvider>
          <Start />
        </MemberSessionProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
