// Automatic question selection (brief §9B). Pure: the caller passes the random source.

export interface SelectableQuestion {
  id: string;
  categoryId: string;
}

/** Small seeded PRNG so selections can be reproduced in tests. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Questions rotate through the chosen categories in the host's order: one from the 1st category,
 * one from the 2nd, one from the 3rd, then the 1st again, and so on (a category that runs out is
 * skipped). Inside each category the order is random, with questions this host has not played yet
 * first (`lastPlayed`, see freshFirst). No duplicates. Returns at most `count` ids.
 */
export function selectQuestions(
  pool: readonly SelectableQuestion[],
  categories: readonly string[],
  count: number,
  rng: () => number,
  lastPlayed: Readonly<Record<string, number>> = {},
): string[] {
  const wanted = new Set(categories);
  const byCategory = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const q of pool) {
    if (!wanted.has(q.categoryId) || seen.has(q.id)) continue;
    seen.add(q.id);
    const list = byCategory.get(q.categoryId) ?? [];
    list.push(q.id);
    byCategory.set(q.categoryId, list);
  }
  const order = [...new Set(categories)].filter((k) => byCategory.has(k));
  const lists = new Map(order.map((k) => [k, freshFirst(shuffle(byCategory.get(k)!, rng), lastPlayed)]));
  const out: string[] = [];
  while (out.length < count) {
    const open = order.filter((k) => lists.get(k)!.length > 0);
    if (!open.length) break;
    for (const k of open) {
      if (out.length >= count) break;
      out.push(lists.get(k)!.shift()!);
    }
  }
  return out;
}

/** How many ready questions the chosen categories offer (for the Create Game screen). */
export function countAvailable(pool: readonly SelectableQuestion[], categories: readonly string[]): number {
  const wanted = new Set(categories);
  return new Set(pool.filter((q) => wanted.has(q.categoryId)).map((q) => q.id)).size;
}

/**
 * Questions this host has not played come first (in the order given); questions already played
 * go to the back, the longest ago first. A game only reaches them when everything else is used.
 * `lastPlayed`: question id → when it was last played (any number that grows with time).
 */
export function freshFirst(ids: readonly string[], lastPlayed: Readonly<Record<string, number>>): string[] {
  const fresh = ids.filter((id) => lastPlayed[id] === undefined);
  const old = ids.filter((id) => lastPlayed[id] !== undefined).sort((a, b) => lastPlayed[a] - lastPlayed[b]);
  return [...fresh, ...old];
}
