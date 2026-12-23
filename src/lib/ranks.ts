const RANK_TIERS = [
  { name: 'iron', slug: 'iron', order: 10 },
  { name: 'bronze', slug: 'bronze', order: 20 },
  { name: 'silver', slug: 'silver', order: 30 },
  { name: 'gold', slug: 'gold', order: 40 },
  { name: 'platinum', slug: 'platinum', order: 50 },
  { name: 'diamond', slug: 'diamond', order: 60 },
  { name: 'ascendant', slug: 'ascendant', order: 70 },
  { name: 'immortal', slug: 'immortal', order: 80 },
  { name: 'radiant', slug: 'radiant', order: 90 },
] as const;

export interface RankMeta {
  label: string;
  score: number;
  iconPath: string | null;
}

export function parseRank(rank: string | null | undefined): RankMeta {
  const label = (rank || '').trim();
  const normalized = label.toLowerCase();

  if (!normalized || normalized.startsWith('unranked')) {
    return { label: label || 'Unranked', score: 0, iconPath: '/ranks/unranked.png' };
  }

  const tier = RANK_TIERS.find((entry) => normalized.startsWith(entry.name));
  if (!tier) {
    return { label, score: -1, iconPath: null };
  }

  if (tier.slug === 'radiant') {
    return { label, score: tier.order * 10, iconPath: '/ranks/radiant.png' };
  }

  const tierMatch = normalized.match(/(?:^|\s)([1-3])(?:\s|$)/) ?? normalized.match(/([1-3])$/);
  const division = tierMatch ? Number(tierMatch[1]) : 1;
  return {
    label,
    score: tier.order * 10 + division,
    iconPath: `/ranks/${tier.slug}-${division}.png`,
  };
}

export function rankSortScore(rank: string | null | undefined): number {
  return parseRank(rank).score;
}

export function rankIconPath(rank: string | null | undefined): string | null {
  return parseRank(rank).iconPath;
}
