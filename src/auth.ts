import * as Crypto from 'expo-crypto';

// DEMO-GRADE AUTH: accounts live on the device, passwords are salted + hashed.
// For production, swap this module for a real backend (Supabase / Firebase /
// Auth0) so accounts, roles and uploaded proof are shared across devices.

function fallbackHash(input: string): string {
  // Only used if crypto.subtle is unavailable (e.g. plain-http web preview).
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 'fb' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  try {
    return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
  } catch {
    return fallbackHash(input);
  }
}

export function newSalt(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Include at least one letter and one number.';
  return null;
}

export function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export const DEMO_EMAIL = 'ariff.mclaren@unitturn.test';
export const DEMO_PASSWORD = 'UnitTurn2026!';
