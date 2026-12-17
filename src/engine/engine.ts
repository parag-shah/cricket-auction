import { resolvedFemaleMin, stepFor } from './config';
import type { Action, ApplyResult, AuctionState, LogKind, Lot, Player, Tournament } from './types';

const fmt = (n: number) => n.toLocaleString();

export const initialState = (): AuctionState => ({
  status: 'setup',
  round: 0,
  queue: [],
  lot: null,
  lotSeq: 0,
  unsold: [],
  teams: {},
  assignCursor: 0,
  log: [],
});

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const playerOf = (t: Tournament, id: string): Player => {
  const p = t.players.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown player ${id}`);
  return p;
};

export const captainName = (t: Tournament, teamId: string): string =>
  t.config.teams.find((x) => x.id === teamId)?.captain ?? 'Unknown team';

export const budgetLeft = (t: Tournament, s: AuctionState, teamId: string): number =>
  t.config.budget - (s.teams[teamId]?.spent ?? 0);

export const openSlots = (t: Tournament, s: AuctionState, teamId: string): number =>
  t.config.squadSize - (s.teams[teamId]?.purchases.length ?? 0);

export const femalesOwned = (t: Tournament, s: AuctionState, teamId: string): number =>
  (s.teams[teamId]?.purchases ?? []).filter((p) => playerOf(t, p.playerId).isFemale).length;

/** Female players this team must still buy to reach the minimum. */
export const femalesNeeded = (t: Tournament, s: AuctionState, teamId: string): number =>
  Math.max(0, resolvedFemaleMin(t.config, t.players) - femalesOwned(t, s, teamId));

const femalesAvailable = (t: Tournament, s: AuctionState): number => {
  const sold = new Set(Object.values(s.teams).flatMap((team) => team.purchases.map((p) => p.playerId)));
  return t.players.filter((p) => p.isFemale && !sold.has(p.id)).length;
};

/** Most this team can pay for one player while keeping base price for every other open place. */
export const maxBid = (t: Tournament, s: AuctionState, teamId: string): number => {
  const slots = openSlots(t, s, teamId);
  if (slots <= 0) return 0;
  return budgetLeft(t, s, teamId) - (slots - 1) * t.config.basePrice;
};

/** Why this team cannot buy this player at this price, or null if it can. */
export const purchaseBlock = (
  t: Tournament,
  s: AuctionState,
  teamId: string,
  playerId: string,
  amount: number,
): string | null => {
  const slots = openSlots(t, s, teamId);
  if (slots <= 0) return 'Squad full';

  const limit = maxBid(t, s, teamId);
  if (amount > limit) {
    return slots > 1
      ? `Max bid ${fmt(Math.max(0, limit))}: keeping ${fmt((slots - 1) * t.config.basePrice)} for ${slots - 1} more`
      : `Only ${fmt(Math.max(0, limit))} left`;
  }

  const needed = femalesNeeded(t, s, teamId);
  if (playerOf(t, playerId).isFemale) {
    if (needed === 0) {
      const othersNeed = t.config.teams
        .filter((x) => x.id !== teamId)
        .reduce((sum, x) => sum + femalesNeeded(t, s, x.id), 0);
      if (femalesAvailable(t, s) - 1 < othersNeed) return 'Remaining female players are needed by other teams';
    }
  } else if (slots - 1 < needed) {
    return needed === 1 ? 'Last place is kept for a female player' : `Last ${needed} places are kept for female players`;
  }
  return null;
};

/** The amount the next raise would be. The first bid on an open lot is the base price. */
export const nextBidAmount = (t: Tournament, lot: Lot): number =>
  lot.bidderId === null ? lot.bid : lot.bid + stepFor(t.config, lot.bid);

/** True when the next raise goes past the cap and so voids the lot. */
export const nextBidVoids = (t: Tournament, lot: Lot): boolean => nextBidAmount(t, lot) > t.config.bidCap;

/** Why this team cannot bid on the current lot, or null if it can. */
export const bidBlock = (t: Tournament, s: AuctionState, teamId: string): string | null => {
  if (!s.lot) return 'No player up for bidding';
  if (s.lot.bidderId === teamId) return 'Leading';
  return purchaseBlock(t, s, teamId, s.lot.playerId, nextBidAmount(t, s.lot));
};

const canTakeAtBase = (t: Tournament, s: AuctionState, teamId: string, playerId: string): boolean =>
  purchaseBlock(t, s, teamId, playerId, t.config.basePrice) === null;

const anyTeamCanTake = (t: Tournament, s: AuctionState, playerId: string): boolean =>
  t.config.teams.some((team) => canTakeAtBase(t, s, team.id, playerId));

const log = (
  s: AuctionState,
  kind: LogKind,
  text: string,
  detail: { playerId?: string; teamId?: string; amount?: number } = {},
) => {
  s.log.push({ kind, round: s.round, text, ...detail });
};

/** Bring up the next player of the round, or close the round when none can be bid on. */
const openNextLot = (t: Tournament, s: AuctionState) => {
  s.lot = null;
  const { basePrice, assignmentOrder } = t.config;

  while (s.queue.length > 0) {
    const playerId = s.queue.shift() as string;
    const player = playerOf(t, playerId);

    if (!anyTeamCanTake(t, s, playerId)) {
      s.unsold.push(playerId);
      log(s, 'skipped', `${player.name} skipped: no team can bid`);
      continue;
    }

    s.lotSeq += 1;
    const lot: Lot = { seq: s.lotSeq, playerId, bid: basePrice, bidderId: null, assignedTo: null, bids: [] };

    if (s.round >= 2) {
      for (let i = 0; i < assignmentOrder.length; i++) {
        const index = (s.assignCursor + i) % assignmentOrder.length;
        const teamId = assignmentOrder[index];
        if (canTakeAtBase(t, s, teamId, playerId)) {
          lot.assignedTo = teamId;
          lot.bidderId = teamId;
          lot.bids.push({ teamId, amount: basePrice });
          s.assignCursor = (index + 1) % assignmentOrder.length;
          log(s, 'assigned', `${player.name} tied to ${captainName(t, teamId)} at ${fmt(basePrice)}`);
          break;
        }
      }
    }

    s.lot = lot;
    s.status = 'bidding';
    return;
  }

  closeRound(t, s);
};

/** With nobody up for bidding: another round if any waiting player can still be placed, otherwise the end. */
const closeRound = (t: Tournament, s: AuctionState) => {
  const placeable = s.unsold.some((id) => anyTeamCanTake(t, s, id));
  if (placeable) {
    s.status = 'roundEnd';
  } else if (s.status !== 'complete') {
    s.status = 'complete';
    log(s, 'complete', s.unsold.length === 0 ? 'Auction complete' : `Auction complete, ${s.unsold.length} without a team`);
  }
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

const staleLot: ApplyResult = { ok: false, error: 'That player is no longer up for bidding.', stale: true };

/** Apply one action. Never changes the state passed in. */
export const apply = (t: Tournament, prev: AuctionState, action: Action): ApplyResult => {
  const s = clone(prev);

  switch (action.type) {
    case 'START': {
      if (s.status !== 'setup') return { ok: false, error: 'The auction has already started.' };
      if (!sameSet(action.order, t.players.map((p) => p.id))) {
        return { ok: false, error: 'The player order does not match the player list.' };
      }
      for (const team of t.config.teams) s.teams[team.id] = { purchases: [], spent: 0 };
      s.round = 1;
      s.queue = [...action.order];
      log(s, 'round', `Round 1 started with ${action.order.length} players`);
      openNextLot(t, s);
      return { ok: true, state: s };
    }

    case 'BID': {
      if (!s.lot || s.lot.seq !== action.lot) return staleLot;
      if (!t.config.teams.some((x) => x.id === action.teamId)) return { ok: false, error: 'Unknown team.' };
      const block = bidBlock(t, s, action.teamId);
      if (block) return { ok: false, error: `${captainName(t, action.teamId)} cannot bid: ${block}.` };

      const amount = nextBidAmount(t, s.lot);
      const player = playerOf(t, s.lot.playerId);
      if (amount > t.config.bidCap) {
        s.unsold.push(s.lot.playerId);
        log(
          s,
          'void',
          `${player.name} voided: ${captainName(t, action.teamId)}'s raise to ${fmt(amount)} is over the ` +
            `${fmt(t.config.bidCap)} cap. Returns next round with no bids`,
          { playerId: s.lot.playerId, teamId: action.teamId, amount },
        );
        openNextLot(t, s);
        return { ok: true, state: s };
      }
      s.lot.bid = amount;
      s.lot.bidderId = action.teamId;
      s.lot.bids.push({ teamId: action.teamId, amount });
      log(s, 'bid', `${captainName(t, action.teamId)} bid ${fmt(amount)} for ${player.name}`);
      return { ok: true, state: s };
    }

    case 'SELL': {
      if (!s.lot || s.lot.seq !== action.lot) return staleLot;
      const { bidderId, bid, playerId } = s.lot;
      if (!bidderId) return { ok: false, error: 'Nobody has bid on this player yet.' };
      const team = s.teams[bidderId];
      team.purchases.push({ playerId, price: bid, round: s.round });
      team.spent += bid;
      log(s, 'sold', `${playerOf(t, playerId).name} sold to ${captainName(t, bidderId)} for ${fmt(bid)}`, {
        playerId,
        teamId: bidderId,
        amount: bid,
      });
      openNextLot(t, s);
      return { ok: true, state: s };
    }

    case 'UNSOLD': {
      if (!s.lot || s.lot.seq !== action.lot) return staleLot;
      if (s.lot.bidderId) {
        return {
          ok: false,
          error: s.lot.assignedTo
            ? 'From round 2 every player goes to a team, so this player cannot be passed.'
            : 'This player has a bid. Undo the bid first to pass the player.',
        };
      }
      s.unsold.push(s.lot.playerId);
      log(s, 'unsold', `${playerOf(t, s.lot.playerId).name} unsold, returns next round`, { playerId: s.lot.playerId });
      openNextLot(t, s);
      return { ok: true, state: s };
    }

    case 'NEXT_ROUND': {
      if (s.status !== 'roundEnd') return { ok: false, error: 'Finish the current round first.' };
      if (!sameSet(action.order, s.unsold)) {
        return { ok: false, error: 'The player order does not match the unsold list.' };
      }
      s.round += 1;
      s.queue = [...action.order];
      s.unsold = [];
      log(s, 'round', `Round ${s.round} started with ${action.order.length} players`);
      openNextLot(t, s);
      return { ok: true, state: s };
    }

    case 'CORRECT': {
      if (s.status === 'setup') return { ok: false, error: 'The auction has not started.' };
      const ownerId = Object.keys(s.teams).find((id) => s.teams[id].purchases.some((p) => p.playerId === action.playerId));
      if (!ownerId) return { ok: false, error: 'That player has not been sold.' };
      const owner = s.teams[ownerId];
      const index = owner.purchases.findIndex((p) => p.playerId === action.playerId);
      const old = owner.purchases[index];
      const name = playerOf(t, action.playerId).name;

      // take the sale out first, then check the new one as if it were being made now
      owner.purchases.splice(index, 1);
      owner.spent -= old.price;

      if (action.to === null) {
        s.unsold.push(action.playerId);
        log(s, 'corrected', `Correction: ${name} taken back from ${captainName(t, ownerId)} (${fmt(old.price)} returned), goes to the next round`);
      } else {
        const { teamId, price } = action.to;
        if (!s.teams[teamId]) return { ok: false, error: 'Unknown team.' };
        if (teamId === ownerId && price === old.price) return { ok: false, error: 'Nothing was changed.' };
        if (!Number.isInteger(price) || price < t.config.basePrice || price > t.config.bidCap) {
          return {
            ok: false,
            error: `The price must be between ${fmt(t.config.basePrice)} and ${fmt(t.config.bidCap)}.`,
          };
        }
        const block = purchaseBlock(t, s, teamId, action.playerId, price);
        if (block) return { ok: false, error: `${captainName(t, teamId)} cannot take ${name} at ${fmt(price)}: ${block}.` };

        const purchase = { playerId: action.playerId, price, round: old.round };
        if (teamId === ownerId) owner.purchases.splice(index, 0, purchase);
        else s.teams[teamId].purchases.push(purchase);
        s.teams[teamId].spent += price;
        log(
          s,
          'corrected',
          teamId === ownerId
            ? `Correction: ${name}'s price with ${captainName(t, teamId)} changed from ${fmt(old.price)} to ${fmt(price)}`
            : `Correction: ${name} moved from ${captainName(t, ownerId)} (${fmt(old.price)}) to ${captainName(t, teamId)} for ${fmt(price)}`,
        );
      }

      // the change must leave every team able to reach the female minimum
      let needed = 0;
      for (const team of t.config.teams) {
        const need = femalesNeeded(t, s, team.id);
        needed += need;
        if (need > openSlots(t, s, team.id)) {
          return { ok: false, error: `${captainName(t, team.id)} could no longer reach the minimum of female players.` };
        }
      }
      if (needed > femalesAvailable(t, s)) {
        return { ok: false, error: 'Too few female players would be left for every team to reach the minimum.' };
      }

      // and must not pull the money or the place from under a bid that is standing
      if (s.lot?.bidderId && purchaseBlock(t, s, s.lot.bidderId, s.lot.playerId, s.lot.bid)) {
        return {
          ok: false,
          error: `${captainName(t, s.lot.bidderId)} has a bid standing that this change would make impossible. Undo that bid first.`,
        };
      }

      if (!s.lot) closeRound(t, s);
      return { ok: true, state: s };
    }
  }
};

/** Rebuild the auction from its action list. Stops at the first action that no longer applies. */
export const replay = (t: Tournament, actions: Action[]): { state: AuctionState; applied: number } => {
  let state = initialState();
  let applied = 0;
  for (const action of actions) {
    let result: ApplyResult;
    try {
      result = apply(t, state, action);
    } catch {
      break;
    }
    if (!result.ok) break;
    state = result.state;
    applied += 1;
  }
  return { state, applied };
};

export const shuffle = <T,>(items: T[], random: () => number = Math.random): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
