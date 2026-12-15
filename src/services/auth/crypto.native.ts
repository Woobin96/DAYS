import "react-native-url-polyfill/auto";
import { getRandomValues, digest, CryptoDigestAlgorithm } from "expo-crypto";
// Supply the Web Crypto subset required by auth-js for S256 on Hermes.
if (!globalThis.crypto)
  Object.defineProperty(globalThis, "crypto", {
    value: {},
    configurable: true,
  });
if (!crypto.getRandomValues) Object.assign(crypto, { getRandomValues });
if (!crypto.subtle)
  Object.assign(crypto, {
    subtle: {
      digest(algorithm: string, data: BufferSource) {
        if (algorithm !== "SHA-256") throw Error("Unsupported digest");
        return digest(CryptoDigestAlgorithm.SHA256, data);
      },
    },
  });
