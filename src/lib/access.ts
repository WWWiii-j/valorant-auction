import type { Auction, Viewer } from '../types';

/**
 * Admins and active team leaders can always view the live auction, teams,
 * players, and results. Public spectators may view them when `auction.is_public`
 * is enabled.
 */
export function canViewPublicAuction(
  viewer: Viewer | null | undefined,
  auction: Pick<Auction, 'is_public'> | null | undefined,
): boolean {
  if (viewer?.role === 'admin') return true;
  if (viewer?.role === 'leader' && viewer.status === 'active') return true;
  return Boolean(auction?.is_public);
}
