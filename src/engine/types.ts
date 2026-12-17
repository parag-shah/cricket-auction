export interface Team {
  id: string;
  captain: string;
  /** Identity colour shown on the team's column and results; a default is used when missing. */
  color?: string;
}

/** From `from` points upward, each raise adds `step`. */
export interface IncrementTier {
  from: number;
  step: number;
}

export interface Config {
  title: string;
  teams: Team[];
  /** Team ids: the rotation used to tie players to a captain from round 2 onward. */
  assignmentOrder: string[];
  /** Players each captain buys (the captain is not counted). */
  squadSize: number;
  budget: number;
  basePrice: number;
  /** Highest valid bid. A raise beyond it voids the lot and the player returns next round. */
  bidCap: number;
  increments: IncrementTier[];
  /** Minimum female players per team; null derives it from the entries. */
  femaleMinPerTeam: number | null;
}

export interface Player {
  id: string;
  name: string;
  isFemale: boolean;
}

export interface Tournament {
  config: Config;
  players: Player[];
}

/**
 * Everything that happens in an auction is one of these. The auction state is
 * always rebuilt by replaying the list, so a player can only ever be in one place.
 * `lot` pins an action to the lot it was meant for: a late timer expiry or a
 * double click on an already closed lot is rejected.
 */
export type Action =
  | { type: 'START'; order: string[] }
  | { type: 'BID'; lot: number; teamId: string }
  | { type: 'SELL'; lot: number }
  | { type: 'UNSOLD'; lot: number }
  | { type: 'NEXT_ROUND'; order: string[] }
  /** Fix an earlier sale: move it to a team at a price, or (to: null) take the player back for the next round. */
  | { type: 'CORRECT'; playerId: string; to: { teamId: string; price: number } | null };

export interface Lot {
  seq: number;
  playerId: string;
  /** Current price. Before the first bid this is the base price with no bidder. */
  bid: number;
  bidderId: string | null;
  /** Round 2+: the captain who takes the player at base price if nobody raises. */
  assignedTo: string | null;
  bids: { teamId: string; amount: number }[];
}

export interface Purchase {
  playerId: string;
  price: number;
  round: number;
}

export interface TeamState {
  purchases: Purchase[];
  spent: number;
}

export type LogKind =
  | 'round'
  | 'assigned'
  | 'bid'
  | 'sold'
  | 'unsold'
  | 'void'
  | 'skipped'
  | 'corrected'
  | 'complete';

export interface LogEntry {
  kind: LogKind;
  round: number;
  text: string;
  /** Set on entries that close a lot, so the screen can announce the outcome. */
  playerId?: string;
  teamId?: string;
  amount?: number;
}

export type AuctionStatus = 'setup' | 'bidding' | 'roundEnd' | 'complete';

export interface AuctionState {
  status: AuctionStatus;
  round: number;
  /** Players still to come up in this round, in order. */
  queue: string[];
  lot: Lot | null;
  lotSeq: number;
  /** Players waiting for the next round. */
  unsold: string[];
  teams: Record<string, TeamState>;
  assignCursor: number;
  log: LogEntry[];
}

export type ApplyResult = { ok: true; state: AuctionState } | { ok: false; error: string; stale?: boolean };
