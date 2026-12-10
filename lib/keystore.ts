/**
 * Where the member's key is kept on each platform.
 *
 * - Phones: expo-secure-store (Android Keystore, iOS Keychain). The secret
 *   and recovery phrase can only be read after the phone's fingerprint, face or PIN check.
 * - Web: the browser's localStorage. The web build is a testnet preview for
 *   development only (docs/SCREENS.md) and must never hold real money.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { KeyStore } from "@/lib/keys";
import messages from "@/messages/en.json";

const ADDRESS_KEY = "kolocred.member.address";
const SECRET_KEY = "kolocred.member.secret";
const PHRASE_KEY = "kolocred.member.phrase";
const BACKED_UP_KEY = "kolocred.member.backed_up";

function phoneKeyStore(): KeyStore {
  const locked: SecureStore.SecureStoreOptions = {
    requireAuthentication: true,
    authenticationPrompt: messages.keys.unlockPrompt,
    keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  };
  return {
    readAddress: () => SecureStore.getItemAsync(ADDRESS_KEY),
    readSecret: () => SecureStore.getItemAsync(SECRET_KEY, locked),
    readPhrase: () => SecureStore.getItemAsync(PHRASE_KEY, locked),
    async save(address, secret) {
      // The secret first: an address without its key would be a broken account.
      await SecureStore.setItemAsync(SECRET_KEY, secret, locked);
      await SecureStore.setItemAsync(ADDRESS_KEY, address);
    },
    async savePhrase(phrase) {
      await SecureStore.setItemAsync(PHRASE_KEY, phrase, locked);
    },
    async readBackedUp() {
      return (await SecureStore.getItemAsync(BACKED_UP_KEY)) === "1";
    },
    async markBackedUp() {
      await SecureStore.setItemAsync(BACKED_UP_KEY, "1");
    },
    async clear() {
      await SecureStore.deleteItemAsync(ADDRESS_KEY);
      await SecureStore.deleteItemAsync(SECRET_KEY, locked);
      await SecureStore.deleteItemAsync(PHRASE_KEY, locked);
      await SecureStore.deleteItemAsync(BACKED_UP_KEY);
    },
  };
}

function browserKeyStore(): KeyStore {
  return {
    readAddress: async () => localStorage.getItem(ADDRESS_KEY),
    readSecret: async () => localStorage.getItem(SECRET_KEY),
    readPhrase: async () => localStorage.getItem(PHRASE_KEY),
    async save(address, secret) {
      localStorage.setItem(SECRET_KEY, secret);
      localStorage.setItem(ADDRESS_KEY, address);
    },
    async savePhrase(phrase) {
      localStorage.setItem(PHRASE_KEY, phrase);
    },
    async readBackedUp() {
      return localStorage.getItem(BACKED_UP_KEY) === "1";
    },
    async markBackedUp() {
      localStorage.setItem(BACKED_UP_KEY, "1");
    },
    async clear() {
      localStorage.removeItem(ADDRESS_KEY);
      localStorage.removeItem(SECRET_KEY);
      localStorage.removeItem(PHRASE_KEY);
      localStorage.removeItem(BACKED_UP_KEY);
    },
  };
}

export function platformKeyStore(): KeyStore {
  return Platform.OS === "web" ? browserKeyStore() : phoneKeyStore();
}
