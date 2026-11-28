import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Characters per piece for setLarge (Arabic text can take 3 bytes a character, so well under 2 KB).
const CHUNK = 600;

/** Small key/value store: SecureStore on phones, localStorage on the web. */
export const storage = {
  async get(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === 'web') globalThis.localStorage?.setItem(key, value);
      else await SecureStore.setItemAsync(key, value);
    } catch {
      // storage unavailable (private mode): the app still works for this session
    }
  },
  /**
   * Values that can be bigger than the phone's secure store likes (about 2 KB per entry, e.g. a
   * saved game): kept in numbered pieces. On the web it is one localStorage entry.
   */
  async setLarge(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') return storage.set(key, value);
    const parts = Math.max(1, Math.ceil(value.length / CHUNK));
    const old = Number((await storage.get(`${key}.n`)) ?? 0);
    for (let i = 0; i < parts; i++) await storage.set(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    for (let i = parts; i < old; i++) await storage.remove(`${key}.${i}`);
    await storage.set(`${key}.n`, String(parts));
  },
  async getLarge(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return storage.get(key);
    const n = Number((await storage.get(`${key}.n`)) ?? 0);
    if (!n) return null;
    const parts: string[] = [];
    for (let i = 0; i < n; i++) {
      const p = await storage.get(`${key}.${i}`);
      if (p === null) return null;
      parts.push(p);
    }
    return parts.join('');
  },
  async removeLarge(key: string): Promise<void> {
    if (Platform.OS === 'web') return storage.remove(key);
    const n = Number((await storage.get(`${key}.n`)) ?? 0);
    for (let i = 0; i < n; i++) await storage.remove(`${key}.${i}`);
    await storage.remove(`${key}.n`);
  },
  async remove(key: string): Promise<void> {
    try {
      if (Platform.OS === 'web') globalThis.localStorage?.removeItem(key);
      else await SecureStore.deleteItemAsync(key);
    } catch {}
  },
};
