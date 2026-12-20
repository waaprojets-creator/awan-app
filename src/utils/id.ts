import { randomUUID } from 'expo-crypto';

// Hermes (Android) n'expose pas l'objet global `crypto` : son appel randomUUID
// levait « Property 'crypto' doesn't exist » et faisait échouer tout calcul du
// Coach sur téléphone. expo-crypto fournit un UUID v4 natif (aléa sécurisé).
export const uuid = (): string => randomUUID();

/** Génère un id unique encodant la date : "{YYYY-MM-DD}.{ms}" */
export const dateId = (date: string): string => `${date}.${Date.now()}`;
