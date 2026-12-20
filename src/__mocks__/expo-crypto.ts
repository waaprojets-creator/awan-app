// Mock vitest : expo-crypto est un module natif ; sous Node, l'API Web Crypto suffit.
export const randomUUID = (): string => globalThis.crypto.randomUUID();
