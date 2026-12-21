import { getRandomBytes } from 'expo-crypto';

/**
 * Aléa cryptographique de la synchro : expo-crypto (natif sur téléphone,
 * API Web Crypto du navigateur sur PC). Hermes n’expose pas l’objet global de Web Crypto.
 */
export const randomBytes = (n: number): Uint8Array => getRandomBytes(n);
