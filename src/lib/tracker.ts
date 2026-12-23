/** Tracker.gg link helpers. Only HTTPS tracker.gg links are allowed. */

export function normalizeTrackerUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (host !== 'tracker.gg' && !host.endsWith('.tracker.gg')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isValidTrackerUrl(raw: string | null | undefined): boolean {
  return normalizeTrackerUrl(raw) !== null;
}

/** True when the admin typed something, but it is not a valid HTTPS tracker.gg link. */
export function isInvalidTrackerInput(raw: string | null | undefined): boolean {
  return Boolean(raw && raw.trim() && !normalizeTrackerUrl(raw));
}
