import type {
  AdminState, Auction, Leader, LeaderInput, PlayerInput, PublicState, TeamInput, Transaction, Viewer,
  ImportLeaderRow, ImportPlayerRow, AuctionStatus, PoolStatus,
} from '../types';

export interface AppService {
  mode: 'local' | 'supabase';
  getPublicState(auctionId?: string): Promise<PublicState>;
  getAdminState(auctionId?: string): Promise<AdminState>;
  getViewer(): Promise<Viewer | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  changeAdminPassword(currentPassword: string, newPassword: string): Promise<void>;
  subscribe(listener: () => void): () => void;
  onAuthChange(listener: () => void): () => void;
  tick(): Promise<void>;

  placeBid(lotId: string, amount: number): Promise<void>;
  adminPlaceBid(lotId: string, teamId: string, amount: number, reason: string): Promise<void>;
  adminVoidBid(bidId: string, reason: string): Promise<void>;
  adminPauseLot(lotId: string, reason?: string): Promise<void>;
  adminSkipScouting(lotId: string): Promise<void>;
  adminResumeLot(lotId: string): Promise<void>;
  adminExtendLot(lotId: string, seconds: number): Promise<void>;
  adminGavel(lotId: string): Promise<void>;
  adminMarkUnsold(lotId: string): Promise<void>;
  adminAdvance(): Promise<void>;
  adminOpenPlayer(auctionPlayerId: string): Promise<void>;
  adminSetStatus(status: AuctionStatus): Promise<void>;
  adminEndAuction(): Promise<void>;
  adminResetAuction(): Promise<void>;
  startDemoAuction?(): Promise<void>;
  pauseDemoAuction?(): Promise<void>;
  resumeDemoAuction?(): Promise<void>;
  stopDemoAuction?(): Promise<void>;
  isDemoRunning?(): boolean;
  isDemoPaused?(): boolean;
  simulateDemoStep?(startIfNeeded?: boolean): Promise<boolean>;

  saveAuction(input: Auction): Promise<void>;
  saveTeam(input: TeamInput): Promise<void>;
  deleteTeam(teamId: string): Promise<void>;
  clearTeamSquad(teamId: string): Promise<void>;
  savePlayer(input: PlayerInput): Promise<void>;
  deletePlayer(playerId: string): Promise<void>;
  clearAllPlayers(): Promise<void>;
  addPlayerToAuction(playerId: string, basePrice?: number): Promise<void>;
  removePlayerFromAuction(auctionPlayerId: string): Promise<void>;
  updatePoolEntry(auctionPlayerId: string, patch: { base_price?: number; lot_order?: number; pool_status?: PoolStatus }): Promise<void>;
  randomizeQueue(): Promise<void>;
  importPlayers(rows: ImportPlayerRow[]): Promise<number>;
  applyRankBasePrices(): Promise<number>;
  saveLeader(input: LeaderInput): Promise<void>;
  importLeaders(
    rows: ImportLeaderRow[],
    onGeneratedPassword?: (entry: { email: string; display_name: string; password: string }) => void,
  ): Promise<number>;
  deleteLeader(leaderId: string): Promise<void>;
  clearAllLeaders(): Promise<void>;
  adminAdjustBudget(teamId: string, delta: number, reason: string): Promise<void>;
  adminReverseTransaction(transactionId: string, reason: string): Promise<void>;
  adminAssignPlayer(auctionPlayerId: string, teamId: string, price: number, reason: string): Promise<void>;
  adminReauctionUnsold(auctionPlayerId: string): Promise<void>;
}

export type { Leader, Transaction };
