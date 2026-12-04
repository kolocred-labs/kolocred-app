/**
 * Globals the Stellar SDK expects and React Native lacks. Imported first in
 * index.ts, before anything that loads the SDK.
 *
 * - `crypto.getRandomValues`, for new keys and transaction nonces.
 * - `Buffer`, used by the SDK and the generated contract clients.
 */
import "react-native-get-random-values";
import { Buffer } from "buffer";

const scope = globalThis as typeof globalThis & { Buffer?: typeof Buffer };
scope.Buffer ??= Buffer;
