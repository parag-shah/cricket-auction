import { describe, expect, it } from 'vitest';
import { defaultConfig, replay, validateSetup } from './engine';
import type { Action, Player } from './engine';
import { buildSheets } from './excel';
import { samplePlayers } from './samplePlayers';
import { buildExport, parseImport, parsePlayerLine } from './store';
import type { Data } from './store';

const players: Player[] = Array.from({ length: 28 }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}`, isFemale: i < 4 }));

/** Day 1 of a two-day auction: two sales, one pass, and a bid standing on the fourth player. */
const dayOne = (): Data => {
  const actions: Action[] = [
    { type: 'START', order: players.map((p) => p.id) },
    { type: 'BID', lot: 1, teamId: 't1' },
    { type: 'BID', lot: 1, teamId: 't2' },
    { type: 'SELL', lot: 1 },
    { type: 'BID', lot: 2, teamId: 't3' },
    { type: 'SELL', lot: 2 },
    { type: 'UNSOLD', lot: 3 },
    { type: 'BID', lot: 4, teamId: 't4' },
  ];
  return { config: defaultConfig(), players, actions, timer: { enabled: true, seconds: 45 }, sound: true, notice: null };
};

describe('backup', () => {
  it('restores an auction in progress exactly, sales and standing bid included', () => {
    const data = dayOne();
    const t = { config: data.config, players: data.players };
    const before = replay(t, data.actions).state;

    const file = JSON.stringify(buildExport(data, t, before));
    const result = parseImport(file);
    if ('error' in result) throw new Error(result.error);

    const after = replay({ config: result.saved.config, players: result.saved.players }, result.saved.actions).state;
    expect(after).toEqual(before);
    expect(after.teams.t2.purchases).toEqual([{ playerId: 'p1', price: 6000, round: 1 }]);
    expect(after.teams.t3.spent).toBe(5000);
    expect(after.unsold).toEqual(['p3']);
    expect(after.lot).toMatchObject({ playerId: 'p4', bidderId: 't4' });
    expect(result.saved.timer).toEqual({ enabled: true, seconds: 45 });
    expect(result.message).toBe('Backup restored: round 1, 2 of 28 players sold.');
  });

  it('reads the player list from a first-version file', () => {
    const old = { players: [{ id: 1, name: 'Asha Rao (F)', isFemale: true }, { id: 2, name: 'Ravi Shah (M)', isFemale: false }], teams: {} };
    const result = parseImport(JSON.stringify(old));
    if ('error' in result) throw new Error(result.error);
    expect(result.saved.players.map((p) => [p.name, p.isFemale])).toEqual([['Asha Rao', true], ['Ravi Shah', false]]);
    expect(result.saved.actions).toEqual([]);
  });

  it('rejects files that are not backups', () => {
    expect(parseImport('not json')).toHaveProperty('error');
    expect(parseImport('{"hello":1}')).toHaveProperty('error');
  });
});

describe('completing the auction', () => {
  it('counts what is still open', async () => {
    const { pendingSummary } = await import('./components/CompleteDialog');
    const data = dayOne();
    const t = { config: data.config, players: data.players };
    expect(pendingSummary(t, replay(t, data.actions).state)).toEqual({
      total: 28,
      placed: 2,
      notYetUp: 25, // the player being bid on plus 24 behind
      waiting: 1,
      finished: false,
      withoutTeam: 26,
    });
  });
});

describe('player entry', () => {
  it('cleans names and detects the female marker', () => {
    expect(parsePlayerLine('3. Priya Singh (f)')).toEqual({ name: 'Priya Singh', isFemale: true });
    expect(parsePlayerLine('Rohit Sharma (M)')).toEqual({ name: 'Rohit Sharma', isFemale: false });
    expect(parsePlayerLine('   ')).toBeNull();
  });
});

describe('excel export', () => {
  it('has a summary, every squad, one sheet per team, leftovers and history', () => {
    const data = dayOne();
    const t = { config: data.config, players: data.players };
    const sheets = buildSheets(t, replay(t, data.actions).state, new Date(0));

    expect(sheets.map((s) => s.sheet)).toEqual([
      'Summary', 'All squads', 'Captain 1', 'Captain 2', 'Captain 3', 'Captain 4', 'Not placed', 'History',
    ]);
    const value = (cell: unknown) => (cell && typeof cell === 'object' ? (cell as { value: unknown }).value : cell);

    const squads = sheets[1].data.slice(1).map((row) => row.map(value));
    expect(squads).toEqual([
      ['Captain 2', 1, 'Player 1', 'Yes', 6000, 1],
      ['Captain 3', 1, 'Player 2', 'Yes', 5000, 1],
    ]);
    const captain2 = sheets[3].data.map((row) => row.map(value));
    expect(captain2).toContainEqual([1, 'Player 1', 'Yes', 6000, 1]);
    expect(captain2).toContainEqual([null, 'Points left', null, 94000]);
    expect(sheets[0].data.at(-1)!.map(value)).toEqual(['Total', 2, 28, 2, 11000, 389000]);
    expect(sheets[6].data.slice(1).map((row) => row.map(value))).toEqual([['Player 3', 'Yes']]);
  });

  it('keeps sheet names valid and unique', () => {
    const config = { ...defaultConfig(), teams: [
      { id: 't1', captain: 'A/B: very long captain name that goes past the limit' },
      { id: 't2', captain: 'Summary' },
      { id: 't3', captain: 'summary' },
      { id: 't4', captain: '' },
    ] };
    const t = { config, players };
    const names = buildSheets(t, replay(t, [{ type: 'START', order: players.map((p) => p.id) }]).state).map((s) => s.sheet);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
    expect(names.every((n) => n.length > 0 && n.length <= 31 && !/[[\]:*?/\\]/.test(n))).toBe(true);
  });
});

describe('sample players', () => {
  it.each([4, 6, 12])('fills every squad place for %i teams with no setup problems', (teams) => {
    const base = defaultConfig();
    const config = {
      ...base,
      teams: Array.from({ length: teams }, (_, i) => ({ id: `t${i}`, captain: `Captain ${i + 1}` })),
      assignmentOrder: Array.from({ length: teams }, (_, i) => `t${i}`),
    };
    const sample = samplePlayers(config);
    expect(sample).toHaveLength(teams * 7);
    expect(sample.filter((p) => p.isFemale)).toHaveLength(teams);
    expect(validateSetup(config, sample)).toEqual({ errors: [], warnings: [] });
  });
});
