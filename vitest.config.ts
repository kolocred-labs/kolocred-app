import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Unit tests cover lib/ and screen component tests cover the money screens
// (Join, Contribute, CircleDetail) with React Native primitives stubbed to
// lightweight host elements and Stellar calls mocked at lib/stellar.ts.
export default defineConfig({
  resolve: {
    alias: {
      "@": root("."),
      "react-native": root("./test/screens/rn-stubs.tsx"),
      "react-native-safe-area-context": root("./test/screens/rn-stubs.tsx"),
      "react-native-svg": root("./test/screens/svg-stub.tsx"),
      "@react-native-async-storage/async-storage": root("./test/screens/rn-stubs.tsx"),
      "expo-secure-store": root("./test/screens/rn-stubs.tsx"),
    },
  },
  test: {
    include: ["test/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
