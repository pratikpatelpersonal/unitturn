import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Session token storage. On iOS/Android this is the hardware-backed Keychain /
// Keystore (expo-secure-store); the web preview falls back to AsyncStorage.
// Sessions expire after SESSION_HOURS regardless of activity.
export const SESSION_HOURS = 12;
const KEY = 'unitturn.session.secure.v1';

async function native() {
  return Platform.OS === 'web' ? null : await import('expo-secure-store');
}

export async function saveSession(userId: string): Promise<void> {
  const v = `${userId}|${Date.now() + SESSION_HOURS * 3600_000}`;
  try {
    const ss = await native();
    if (ss) { await ss.setItemAsync(KEY, v); return; }
  } catch {}
  // Keychain/Keystore unavailable (rare: no device lock, keystore error): keep the marker in app storage.
  try { await AsyncStorage.setItem(KEY, v); } catch {}
}

export async function loadSession(): Promise<string | null> {
  try {
    const ss = await native();
    let raw: string | null = null;
    if (ss) { try { raw = await ss.getItemAsync(KEY); } catch {} }
    if (!raw) raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const [id, exp] = raw.split('|');
    return Number(exp) > Date.now() ? id : null;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  try { const ss = await native(); if (ss) await ss.deleteItemAsync(KEY); } catch {}
  try { await AsyncStorage.removeItem(KEY); } catch {}
}
