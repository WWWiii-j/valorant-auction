/**
 * Shared clock offset so every countdown uses server time, even when a device clock is wrong.
 * AuctionContext calls setServerNow() on every state refresh with state.server_now.
 */
let offsetMs = 0;

export function setServerNow(iso: string | null | undefined): void {
  if (!iso) return;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return;
  offsetMs = ms - Date.now();
}

export function serverNow(): number {
  return Date.now() + offsetMs;
}

export function resetServerNow(): void {
  offsetMs = 0;
}
