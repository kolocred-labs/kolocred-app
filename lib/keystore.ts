/**
 * Where the member's key is kept on each platform.
 *
 * - Phones: expo-secure-store (Android Keystore, iOS Keychain). The secret
 *   can only be read after the phone's fingerprint, face or PIN check.
 * - Web: the browser's localStorage. The web build is a testnet preview for
 *   development only (docs/SCREENS.md) and must never hold real money.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { KeyStore } from "@/lib/keys";
import messages from "@/messages/en.json";

const ADDRESS_KEY = "kolocred.member.address";
const SECRET_KEY = "kolocred.member.secret";

function phoneKeyStore(): KeyStore {
  const locked: SecureStore.SecureStoreOptions = {
    requireAuthentication: true,
    authenticationPrompt: messages.keys.unlockPrompt,
    keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  };
  return {
    readAddress: () => SecureStore.getItemAsync(ADDRESS_KEY),
    readSecret: () => SecureStore.getItemAsync(SECRET_KEY, locked),
    async save(address, secret) {
      // The secret first: an address without its key would be a broken account.
      await SecureStore.setItemAsync(SECRET_KEY, secret, locked);
      await SecureStore.setItemAsync(ADDRESS_KEY, address);
    },
    async clear() {
      await SecureStore.deleteItemAsync(ADDRESS_KEY);
      await SecureStore.deleteItemAsync(SECRET_KEY, locked);
    },
  };
}

function browserKeyStore(): KeyStore {
  return {
    readAddress: async () => localStorage.getItem(ADDRESS_KEY),
    readSecret: async () => localStorage.getItem(SECRET_KEY),
    async save(address, secret) {
      localStorage.setItem(SECRET_KEY, secret);
      localStorage.setItem(ADDRESS_KEY, address);
    },
    async clear() {
      localStorage.removeItem(ADDRESS_KEY);
      localStorage.removeItem(SECRET_KEY);
    },
  };
}

export function platformKeyStore(): KeyStore {
  return Platform.OS === "web" ? browserKeyStore() : phoneKeyStore();
}
