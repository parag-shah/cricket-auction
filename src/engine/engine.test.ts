import { describe, expect, it } from 'vitest';
import {
  apply,
  bidBlock,
  defaultConfig,
  initialState,
  maxBid,
  nextTeamColor,
  readableOn,
  nextBidAmount,
  replay,
  resolvedFemaleMin,
  teamColor,
  validateSetup,
} from './index';
import type { Action, AuctionState, Config, Player, Tournament } from './index';

const makePlayers = (count: number, females = 0): Player[] =>
  Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}`, isFemale: i < females }));

const makeTournament = (players: Player[], overrides: Partial<Config> = {}): Tournament => ({
  config: { ...defaultConfig(), ...overrides },
  players,
});

/** Run actions, failing the test if any is rejected. */
const run = (t: Tournament, state: AuctionState, ...actions: Action[]): AuctionState => {
  for (const action of actions) {
    const result = apply(t, state, action);
    if (!result.ok) throw new Error(`${action.type} rejected: ${result.error}`);
    state = result.state;
  }
  return state;
};

const start = (t: Tournament, order = t.players.map((p) => p.id)) =>
  run(t, initialState(), { type: 'START', order });

const bid = (s: AuctionState, teamId: string): Action => ({ type: 'BID', lot: s.lot!.seq, teamId });
const sell = (s: AuctionState): Action => ({ type: 'SELL', lot: s.lot!.seq });
const pass = (s: AuctionState): Action => ({ type: 'UNSOLD', lot: s.lot!.seq });

/** Alternate two teams until the lot's price reaches `target`. */
const bidUpTo = (t: Tournament, s: AuctionState, target: number, a = 't1', b = 't2') => {
  let turn = 0;
  while (s.lot!.bidderId === null || s.lot!.bid < target) {
    s = run(t, s, bid(s, turn++ % 2 === 0 ? a : b));
  }
  return s;
};

describe('bidding', () => {
  it('opens at the base price and follows the increment tiers', () => {
    const t = makeTournament(makePlayers(8));
    let s = start(t);
    expect(s.lot).toMatchObject({ playerId: 'p1', bid: 5000, bidderId: null });

    s = run(t, s, bid(s, 't1'));
    expect(s.lot).toMatchObject({ bid: 5000, bidderId: 't1' });
    s = run(t, s, bid(s, 't2'));
    expect(s.lot!.bid).toBe(6000);

    s = bidUpTo(t, s, 20000);
    expect(nextBidAmount(t, s.lot!)).toBe(22000);
  });

  it('stops the leading captain from raising their own bid', () => {
    const t = makeTournament(makePlayers(8));
    const s = run(t, start(t), { type: 'BID', lot: 1, teamId: 't1' });
    expect(bidBlock(t, s, 't1')).toBe('Leading');
    expect(apply(t, s, bid(s, 't1')).ok).toBe(false);
  });

  it('allows a bid of exactly the cap and voids the lot on the next raise', () => {
    const t = makeTournament(makePlayers(8));
    let s = bidUpTo(t, start(t), 30000);
    expect(s.lot!.bid).toBe(30000);
    const leader = s.lot!.bidderId;
    const other = leader === 't1' ? 't2' : 't1';

    s = run(t, s, bid(s, other));
    expect(s.unsold).toEqual(['p1']);
    expect(s.lot!.playerId).toBe('p2');
    expect(Object.values(s.teams).every((team) => team.purchases.length === 0 && team.spent === 0)).toBe(true);
    expect(s.log.some((e) => e.kind === 'void')).toBe(true);
  });

  it('keeps base price in reserve for every other open place', () => {
    const t = makeTournament(makePlayers(8), { squadSize: 3, budget: 20000 });
    const s = start(t);
    expect(maxBid(t, s, 't1')).toBe(10000);
    const high = bidUpTo(t, s, 10000);
    const loser = high.lot!.bidderId === 't1' ? 't2' : 't1';
    // 11,000 would leave less than 2 x 5,000
    expect(bidBlock(t, high, loser)).toMatch(/Max bid 10,000/);
    expect(apply(t, high, bid(high, loser)).ok).toBe(false);
  });
});

describe('closing a lot', () => {
  it('sells to the leading bidder and charges the team', () => {
    const t = makeTournament(makePlayers(8));
    let s = start(t);
    s = run(t, s, bid(s, 't1'), bid(s, 't2'));
    s = run(t, s, sell(s));
    expect(s.teams.t2).toEqual({ purchases: [{ playerId: 'p1', price: 6000, round: 1 }], spent: 6000 });
    expect(s.lot!.playerId).toBe('p2');
  });

  it('ignores a second close of the same lot (timer expiry racing the Sell button)', () => {
    const t = makeTournament(makePlayers(8));
    let s = start(t);
    s = run(t, s, bid(s, 't1'));
    const sellFirstLot = sell(s);
    s = run(t, s, sellFirstLot);

    const again = apply(t, s, sellFirstLot);
    expect(again).toMatchObject({ ok: false, stale: true });
    const passAgain = apply(t, s, { type: 'UNSOLD', lot: 1 });
    expect(passAgain).toMatchObject({ ok: false, stale: true });
    expect(s.teams.t1.purchases).toHaveLength(1);
  });

  it('cannot sell without a bid or pass a player who has one', () => {
    const t = makeTournament(makePlayers(8));
    let s = start(t);
    expect(apply(t, s, sell(s)).ok).toBe(false);
    s = run(t, s, bid(s, 't1'));
    expect(apply(t, s, pass(s)).ok).toBe(false);
  });

  it('refuses to start the next round while players are still in the pool', () => {
    const t = makeTournament(makePlayers(8));
    let s = start(t);
    s = run(t, s, pass(s));
    const early = apply(t, s, { type: 'NEXT_ROUND', order: s.unsold });
    expect(early.ok).toBe(false);
  });
});

describe('round 2 onward', () => {
  const order = ['t1', 't3', 't4', 't2'];

  const toRoundTwo = (t: Tournament) => {
    let s = start(t);
    while (s.status === 'bidding') s = run(t, s, pass(s));
    expect(s.status).toBe('roundEnd');
    return run(t, s, { type: 'NEXT_ROUND', order: s.unsold });
  };

  it('ties each player to a captain in the configured rotation', () => {
    const t = makeTournament(makePlayers(6), { assignmentOrder: order });
    let s = toRoundTwo(t);
    const assigned: string[] = [];
    while (s.status === 'bidding') {
      expect(s.lot).toMatchObject({ bid: 5000, bidderId: s.lot!.assignedTo });
      assigned.push(s.lot!.assignedTo!);
      s = run(t, s, sell(s));
    }
    expect(assigned).toEqual(['t1', 't3', 't4', 't2', 't1', 't3']);
    expect(s.status).toBe('complete');
    expect(s.teams.t1.purchases.map((p) => p.price)).toEqual([5000, 5000]);
  });

  it('lets another captain outbid the assigned one, and never lets the player go unsold', () => {
    const t = makeTournament(makePlayers(6), { assignmentOrder: order });
    let s = toRoundTwo(t);
    expect(apply(t, s, pass(s)).ok).toBe(false);
    s = run(t, s, bid(s, 't2'));
    expect(s.lot).toMatchObject({ bid: 6000, bidderId: 't2', assignedTo: 't1' });
    s = run(t, s, sell(s));
    expect(s.teams.t2.purchases).toHaveLength(1);
    // rotation moves on regardless of who won
    expect(s.lot!.assignedTo).toBe('t3');
  });

  it('skips a captain whose squad is full', () => {
    const t = makeTournament(makePlayers(5), { assignmentOrder: order, squadSize: 1 });
    let s = start(t);
    s = run(t, s, bid(s, 't1'));
    s = run(t, s, sell(s)); // t1 is now full
    while (s.status === 'bidding') s = run(t, s, pass(s));
    s = run(t, s, { type: 'NEXT_ROUND', order: s.unsold });
    expect(s.lot!.assignedTo).toBe('t3');
  });

  it('sends a player voided at the cap back with a fresh opening bid', () => {
    const t = makeTournament(makePlayers(1));
    let s = bidUpTo(t, start(t), 30000);
    s = run(t, s, bid(s, s.lot!.bidderId === 't1' ? 't2' : 't1'));
    expect(s.status).toBe('roundEnd');
    s = run(t, s, { type: 'NEXT_ROUND', order: s.unsold });
    expect(s.lot).toMatchObject({ playerId: 'p1', bid: 5000, bids: [{ teamId: 't1', amount: 5000 }] });
  });
});

describe('female player minimum', () => {
  it('is derived from the entries', () => {
    expect(resolvedFemaleMin(defaultConfig(), makePlayers(28, 4))).toBe(1);
    expect(resolvedFemaleMin(defaultConfig(), makePlayers(28, 3))).toBe(0);
    expect(resolvedFemaleMin(defaultConfig(), makePlayers(28, 9))).toBe(2);
    expect(resolvedFemaleMin({ ...defaultConfig(), femaleMinPerTeam: 1 }, makePlayers(28, 9))).toBe(1);
  });

  it('keeps the last place for a female player', () => {
    const players = makePlayers(8, 4); // p1-p4 female
    const t = makeTournament(players, { squadSize: 2 });
    let s = start(t, ['p5', 'p6', 'p1', 'p2', 'p3', 'p4', 'p7', 'p8']);
    s = run(t, s, bid(s, 't1'));
    s = run(t, s, sell(s)); // t1 has one male, one place left
    expect(s.lot!.playerId).toBe('p6');
    expect(bidBlock(t, s, 't1')).toMatch(/kept for a female player/);
    expect(bidBlock(t, s, 't2')).toBeNull();
  });

  it('stops a team taking a female player another team still needs', () => {
    const players = makePlayers(8, 4);
    const t = makeTournament(players, { squadSize: 2 });
    let s = start(t);
    s = run(t, s, bid(s, 't1'));
    s = run(t, s, sell(s)); // t1 has its female player
    expect(s.lot!.playerId).toBe('p2');
    expect(bidBlock(t, s, 't1')).toMatch(/needed by other teams/);
    expect(bidBlock(t, s, 't2')).toBeNull();
  });
});

describe('whole auctions', () => {
  // small deterministic generator so failures reproduce
  const rng = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('places every player with random bidding (seed %i)', (seed) => {
    const random = rng(seed);
    const players = makePlayers(28, 4);
    const t = makeTournament(players);
    const actions: Action[] = [{ type: 'START', order: players.map((p) => p.id).sort(() => random() - 0.5) }];
    let s = replay(t, actions).state;
    let guard = 0;

    while (s.status !== 'complete') {
      if (++guard > 20000) throw new Error('auction did not finish');
      let action: Action;
      if (s.status === 'roundEnd') {
        action = { type: 'NEXT_ROUND', order: [...s.unsold] };
      } else {
        const able = t.config.teams.filter((team) => bidBlock(t, s, team.id) === null);
        const roll = random();
        if (able.length > 0 && roll < 0.8) {
          action = bid(s, able[Math.floor(random() * able.length)].id);
        } else if (s.lot!.bidderId) {
          action = sell(s);
        } else {
          action = pass(s);
        }
      }
      const result = apply(t, s, action);
      if (!result.ok) throw new Error(`${action.type} rejected: ${result.error}`);
      actions.push(action);
      s = result.state;
    }

    const bought = Object.values(s.teams).flatMap((team) => team.purchases.map((p) => p.playerId));
    expect(new Set(bought).size).toBe(28);
    expect(s.unsold).toEqual([]);
    for (const team of t.config.teams) {
      const state = s.teams[team.id];
      expect(state.purchases).toHaveLength(7);
      expect(state.spent).toBeLessThanOrEqual(t.config.budget);
      expect(state.spent).toBe(state.purchases.reduce((sum, p) => sum + p.price, 0));
      expect(state.purchases.filter((p) => players.find((x) => x.id === p.playerId)!.isFemale)).toHaveLength(1);
      expect(state.purchases.every((p) => p.price <= t.config.bidCap)).toBe(true);
    }

    // a refresh rebuilds exactly the same auction, and undo is replay minus one
    expect(replay(t, actions).state).toEqual(s);
    expect(replay(t, actions.slice(0, -1)).applied).toBe(actions.length - 1);
  });

  it('finishes when squads are full even if players are left over', () => {
    const t = makeTournament(makePlayers(10), { squadSize: 2 });
    let s = start(t);
    while (s.status !== 'complete') {
      if (s.status === 'roundEnd') {
        s = run(t, s, { type: 'NEXT_ROUND', order: s.unsold });
      } else {
        const able = t.config.teams.find((team) => bidBlock(t, s, team.id) === null)!;
        if (!s.lot!.bidderId) s = run(t, s, bid(s, able.id));
        s = run(t, s, sell(s));
      }
    }
    expect(s.unsold).toHaveLength(2);
    expect(Object.values(s.teams).every((team) => team.purchases.length === 2)).toBe(true);
  });
});

describe('setup checks', () => {
  it('accepts the default tournament with 28 players and 4 female entries', () => {
    expect(validateSetup(defaultConfig(), makePlayers(28, 4))).toEqual({ errors: [], warnings: [] });
  });

  it('warns when players and squad places do not match', () => {
    expect(validateSetup(defaultConfig(), makePlayers(30, 4)).warnings[0]).toMatch(/2 will be left without a team/);
    expect(validateSetup(defaultConfig(), makePlayers(25, 4)).warnings[0]).toMatch(/3 short/);
  });

  it('rejects settings that cannot work', () => {
    const errors = (config: Partial<Config>, players = makePlayers(28, 4)) =>
      validateSetup({ ...defaultConfig(), ...config }, players).errors.join(' ');
    expect(errors({ budget: 30000 })).toMatch(/Budget must cover/);
    expect(errors({ bidCap: 4000 })).toMatch(/Bid cap/);
    expect(errors({ femaleMinPerTeam: 2 })).toMatch(/only allows 1/);
    expect(errors({}, [])).toMatch(/Add players/);
    expect(errors({}, [...makePlayers(2), { id: 'x', name: 'player 1', isFemale: false }])).toMatch(/Duplicate/);
  });
});

describe('team colours', () => {
  it('gives twelve teams twelve different colours, keeping any chosen in setup', () => {
    let config = { ...defaultConfig(), teams: [{ id: 'a', captain: 'A', color: '#123456' }] };
    for (let i = 0; i < 11; i++) {
      config = { ...config, teams: [...config.teams, { id: `n${i}`, captain: `N${i}`, color: nextTeamColor(config) }] };
    }
    const colors = config.teams.map((t) => teamColor(config, t.id));
    expect(colors[0]).toBe('#123456');
    expect(new Set(colors).size).toBe(12);
  });

  it('picks dark text for light team colours and white for dark ones', () => {
    expect(readableOn('#003C51')).toBe('#ffffff');
    expect(readableOn('#881E87')).toBe('#ffffff');
    expect(readableOn('#DBD3BD')).toBe('#231F20');
    expect(readableOn('#E3A008')).toBe('#231F20');
  });

  it('falls back to the palette for teams saved before colours existed', () => {
    const config = { ...defaultConfig(), teams: [{ id: 'a', captain: 'A' }, { id: 'b', captain: 'B' }] };
    expect(teamColor(config, 'a')).not.toBe(teamColor(config, 'b'));
  });
});

describe('correcting a sale', () => {
  const sold = () => {
    const t = makeTournament(makePlayers(8));
    let s = start(t);
    s = run(t, s, bid(s, 't1'), bid(s, 't2'));
    s = run(t, s, sell(s)); // p1 to t2 for 6,000
    s = run(t, s, bid(s, 't3'));
    s = run(t, s, sell(s)); // p2 to t3 for 5,000
    return { t, s };
  };
  const correct = (playerId: string, to: { teamId: string; price: number } | null): Action => ({ type: 'CORRECT', playerId, to });

  it('moves a sale to another team and refunds the first', () => {
    const { t, s } = sold();
    const after = run(t, s, correct('p1', { teamId: 't1', price: 6000 }));
    expect(after.teams.t2).toEqual({ purchases: [], spent: 0 });
    expect(after.teams.t1).toEqual({ purchases: [{ playerId: 'p1', price: 6000, round: 1 }], spent: 6000 });
    expect(after.lot).toEqual(s.lot); // bidding on the current player is untouched
    expect(after.log.at(-1)).toMatchObject({ kind: 'corrected' });
  });

  it('changes a price in place', () => {
    const { t, s } = sold();
    const after = run(t, s, correct('p1', { teamId: 't2', price: 9000 }));
    expect(after.teams.t2).toEqual({ purchases: [{ playerId: 'p1', price: 9000, round: 1 }], spent: 9000 });
  });

  it('takes a player back for the next round', () => {
    const { t, s } = sold();
    const after = run(t, s, correct('p2', null));
    expect(after.teams.t3).toEqual({ purchases: [], spent: 0 });
    expect(after.unsold).toEqual(['p2']);
  });

  it('refuses a correction the rules would not have allowed', () => {
    const { t, s } = sold();
    const rejected = (to: { teamId: string; price: number } | null, playerId = 'p1') => {
      const result = apply(t, s, correct(playerId, to));
      return result.ok ? null : result.error;
    };
    expect(rejected({ teamId: 't2', price: 6000 })).toMatch(/Nothing was changed/);
    expect(rejected({ teamId: 't1', price: 4000 })).toMatch(/between 5,000 and 30,000/);
    expect(rejected({ teamId: 't1', price: 31000 })).toMatch(/between 5,000 and 30,000/);
    expect(rejected({ teamId: 't1', price: 6000 }, 'p5')).toMatch(/has not been sold/);

    const tight = makeTournament(makePlayers(8), { squadSize: 3, budget: 20000 });
    let st = start(tight);
    st = run(tight, st, bid(st, 't1'));
    st = run(tight, st, sell(st));
    const tooDear = apply(tight, st, correct('p1', { teamId: 't2', price: 11000 }));
    expect(tooDear).toMatchObject({ ok: false });
    expect(!tooDear.ok && tooDear.error).toMatch(/Max bid 10,000/);
  });

  it('will not strand a bid that is standing', () => {
    const t = makeTournament(makePlayers(8), { squadSize: 1 });
    let s = start(t);
    s = run(t, s, bid(s, 't1'));
    s = run(t, s, sell(s)); // p1 to t1, squad full
    s = run(t, s, bid(s, 't2')); // t2 leads on p2
    const result = apply(t, s, correct('p1', { teamId: 't2', price: 5000 }));
    expect(!result.ok && result.error).toMatch(/bid standing/);
  });

  it('keeps the female minimum reachable', () => {
    const t = makeTournament(makePlayers(8, 4), { squadSize: 2 });
    let s = start(t);
    s = run(t, s, bid(s, 't1'));
    s = run(t, s, sell(s)); // female p1 to t1
    const result = apply(t, s, correct('p1', { teamId: 't2', price: 5000 }));
    expect(result.ok).toBe(true); // t1 simply needs one again
    s = run(t, s, bid(s, 't2'));
    s = run(t, s, sell(s)); // female p2 to t2
    const second = apply(t, s, correct('p2', { teamId: 't1', price: 5000 }));
    expect(!second.ok && second.error).toMatch(/needed by other teams/);
  });

  it('reopens a finished auction when a player is taken back, and is undone like any action', () => {
    const t = makeTournament(makePlayers(4), { squadSize: 1 });
    const actions: Action[] = [{ type: 'START', order: ['p1', 'p2', 'p3', 'p4'] }];
    let s = replay(t, actions).state;
    for (const teamId of ['t1', 't2', 't3', 't4']) {
      actions.push(bid(s, teamId));
      s = replay(t, actions).state;
      actions.push(sell(s));
      s = replay(t, actions).state;
    }
    expect(s.status).toBe('complete');

    const reopened = replay(t, [...actions, correct('p4', null)]).state;
    expect(reopened.status).toBe('roundEnd');
    expect(reopened.unsold).toEqual(['p4']);
    expect(replay(t, actions).state).toEqual(s);
  });
});
