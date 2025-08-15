export interface VideoPlatformInfo {
  platform: "youtube" | "vimeo" | "unknown";
  videoId: string | null;
}

export function getVideoPlatformInfo(
  url: string | null | undefined,
): VideoPlatformInfo {
  if (!url) {
    return { platform: "unknown", videoId: null };
  }

  const youtubeRegex =
    /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const vimeoRegex = /(?:https?:\/\/)?(?:www\.)?vimeo\.com\/(?:video\/)?(\d+)/;

  const youtubeMatch = url.match(youtubeRegex);
  if (youtubeMatch && youtubeMatch[1]) {
    return { platform: "youtube", videoId: youtubeMatch[1] };
  }

  const vimeoMatch = url.match(vimeoRegex);
  if (vimeoMatch && vimeoMatch[1]) {
    return { platform: "vimeo", videoId: vimeoMatch[1] };
  }

  return { platform: "unknown", videoId: null };
}

// -----------------------------
// Normalization helpers
// -----------------------------

/** Synonyms for VW types mapped to canonical names as stored in the DB. */
export const VW_TYPE_SYNONYMS: Record<string, string> = {
  bug: "Beetle",
  "type 1": "Beetle",
  type1: "Beetle",
  t1: "Beetle",
  "type-1": "Beetle",

  bus: "Bus",
  "type 2": "Bus",
  type2: "Bus",
  t2: "Bus",
  "type-2": "Bus",

  "karmann ghia": "Ghia",
  ghia: "Ghia",

  thing: "Thing",

  "type 3": "Type 3",
  type3: "Type 3",
  t3: "Type 3",
  "type-3": "Type 3",
  squareback: "Type 3",
  fastback: "Type 3",
  notchback: "Type 3",
};

function normalizeForCompare(value: string): string {
  return (value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Maps proposed names to canonical allowed names using case-insensitive and
 * punctuation-insensitive comparison, with optional synonym expansion.
 */
export function normalizeToAllowed(
  proposed: string[] | undefined | null,
  allowedCanonicalNames: string[],
  synonyms: Record<string, string> = {},
): string[] {
  if (!Array.isArray(proposed) || proposed.length === 0) return [];

  const result: string[] = [];
  const seen = new Set<string>();

  // Build lookup maps for allowed names
  const allowedByLower = new Map<string, string>();
  const allowedByNormalized = new Map<string, string>();
  for (const name of allowedCanonicalNames) {
    const lower = name.toLowerCase();
    const norm = normalizeForCompare(name);
    if (!allowedByLower.has(lower)) allowedByLower.set(lower, name);
    if (!allowedByNormalized.has(norm)) allowedByNormalized.set(norm, name);
  }

  for (const raw of proposed) {
    const value = (raw || "").trim();
    if (!value) continue;
    const lower = value.toLowerCase();
    const synonym = synonyms[lower];
    const candidate = synonym ? synonym : value;

    // Try exact case-insensitive match first
    const exact = allowedByLower.get(candidate.toLowerCase());
    if (exact && !seen.has(exact)) {
      seen.add(exact);
      result.push(exact);
      continue;
    }

    // Try normalized match (remove spaces/punct)
    const normalized = normalizeForCompare(candidate);
    const normHit = allowedByNormalized.get(normalized);
    if (normHit && !seen.has(normHit)) {
      seen.add(normHit);
      result.push(normHit);
      continue;
    }
  }

  return result;
}
