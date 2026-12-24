import type { Auction, Viewer } from '../types';

/**
 * Everyone (including leaders and spectators) may view the live auction, teams,
 * players, and results only when `auction.is_public` is enabled.
 * Admins always retain access.
 */
export function canViewPublicAuction(
  viewer: Viewer | null | undefined,
  auction: Pick<Auction, 'is_public'> | null | undefined,
): boolean {
  return viewer?.role === 'admin' || Boolean(auction?.is_public);
}
