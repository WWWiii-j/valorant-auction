import type { Auction, Viewer } from '../types';

/**
 * Spectators may view the live auction, teams, players, and results when the
 * admin has enabled public spectator access (`auction.is_public`).
 * Admins and active leaders always have access.
 */
export function canViewPublicAuction(
  viewer: Viewer | null | undefined,
  auction: Pick<Auction, 'is_public'> | null | undefined,
): boolean {
  const isPrivileged = Boolean(
    viewer && (viewer.role === 'admin' || (viewer.role === 'leader' && viewer.status === 'active')),
  );
  return isPrivileged || Boolean(auction?.is_public);
}
