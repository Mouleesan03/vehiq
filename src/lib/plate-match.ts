// Matches noisy OCR text against the shop's saved number plates.
// Shared by client (scanner) and tests; no DOM or server imports.

export type PlateEntry = { n: string; d: string; c?: string };
export type PlateMatch = { entry: PlateEntry; dist: number };

/** Characters OCR mixes up on number plates. Swapping within a group is cheap. */
const GROUPS = ["0ODQU", "1ILTJ", "2Z", "5S", "6G", "8B3", "4A", "7T", "9G"];
const CHEAP = 0.35;

function subCost(a: string, b: string): number {
  if (a === b) return 0;
  for (const g of GROUPS) if (g.includes(a) && g.includes(b)) return CHEAP;
  return 1;
}

/** Sri Lankan province codes printed (often small) on plates; OCR frequently misses them. */
const PROVINCES = new Set(["WP", "CP", "SP", "NP", "EP", "NW", "NC", "UP", "SG"]);

/**
 * Cost of finding `target` somewhere inside `text` (junk before/after is free).
 * Weighted: confusable swaps cost 0.35, other edits 1.
 */
export function substringDistance(target: string, text: string): number {
  const m = target.length;
  const n = text.length;
  if (!m) return 0;
  if (!n) return m;
  let prev = new Array<number>(n + 1).fill(0); // free start anywhere in text
  let cur = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const t = target[i - 1];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j - 1] + subCost(t, text[j - 1]), // match / substitute
        prev[j] + 1, // OCR dropped a character
        cur[j - 1] + 1, // OCR added a character
      );
    }
    [prev, cur] = [cur, prev];
  }
  let best = Infinity;
  for (let j = 0; j <= n; j++) best = Math.min(best, prev[j]); // free end
  return best;
}

/** Uppercase letters/digits only, lines joined. */
export function compactOcr(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function plateDistance(plate: string, text: string): number {
  let d = substringDistance(plate, text);
  // Allow the small province code to be missing from the read.
  const head = plate.slice(0, 2);
  if (PROVINCES.has(head) && plate.length > 6) {
    d = Math.min(d, substringDistance(plate.slice(2), text) + 0.25);
  }
  return d;
}

/** Best matches, closest first. */
export function rankPlates(rawOcr: string, index: PlateEntry[], limit = 3): PlateMatch[] {
  const text = compactOcr(rawOcr);
  if (text.length < 3) return [];
  const scored: PlateMatch[] = [];
  for (const entry of index) {
    if (!/^[A-Z0-9]+$/.test(entry.n)) continue; // OCR can't read non-Latin plates
    scored.push({ entry, dist: plateDistance(entry.n, text) });
  }
  scored.sort((a, b) => a.dist - b.dist);
  return scored.slice(0, limit);
}

/**
 * A match good enough to open without asking:
 * only look-alike swaps (no real wrong character), and clearly better than the runner-up.
 */
export function confidentMatch(ranked: PlateMatch[]): PlateEntry | null {
  const [best, second] = ranked;
  if (!best) return null;
  const maxDist = best.entry.n.length >= 6 ? 0.75 : 0.4;
  if (best.dist > maxDist) return null;
  // The runner-up must be clearly worse (an exact read always beats a look-alike).
  if (second && second.dist - best.dist < 0.3) return null;
  return best.entry;
}

/** Close enough to offer as "Did you mean…?". */
export function suggestions(ranked: PlateMatch[]): PlateEntry[] {
  return ranked.filter((r) => r.dist <= 2.2).map((r) => r.entry);
}
