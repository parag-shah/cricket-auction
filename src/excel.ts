import { femalesOwned, resolvedFemaleMin } from './engine';
import type { AuctionState, Tournament } from './engine';

export type Cell =
  | string
  | number
  | null
  | { value: string | number; fontWeight?: 'bold'; backgroundColor?: string; textColor?: string; format?: string; align?: 'left' | 'center' | 'right' };

export interface Sheet {
  sheet: string;
  data: Cell[][];
  columns: { width: number }[];
  stickyRowsCount?: number;
}

const POINTS = '#,##0';
const head = (value: string): Cell => ({ value, fontWeight: 'bold', backgroundColor: '#667eea', textColor: '#ffffff' });
const bold = (value: string | number): Cell =>
  typeof value === 'number' ? { value, fontWeight: 'bold', format: POINTS } : { value, fontWeight: 'bold' };
const points = (value: number): Cell => ({ value, format: POINTS });
const widths = (...w: number[]) => w.map((width) => ({ width }));

/** Excel sheet names: at most 31 characters, none of []:*?/\ and no repeats. */
const sheetNames = (names: string[], taken: string[]): string[] => {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  return names.map((raw, index) => {
    const base = raw.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Team ${index + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) {
      const suffix = ` (${n})`;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLowerCase());
    return name;
  });
};

/** The whole result as workbook sheets: summary, every squad together, one sheet per team, leftovers, history. */
export const buildSheets = (tournament: Tournament, state: AuctionState, exportedAt = new Date()): Sheet[] => {
  const { config, players } = tournament;
  const player = (id: string) => players.find((p) => p.id === id);
  const femaleMin = resolvedFemaleMin(config, players);
  const statusText =
    state.status === 'complete'
      ? 'Auction complete'
      : state.status === 'setup'
        ? 'Not started'
        : `In progress, round ${state.round}`;

  const teams = config.teams.map((team) => {
    const purchases = state.teams[team.id]?.purchases ?? [];
    const spent = state.teams[team.id]?.spent ?? 0;
    const rows = purchases.map((purchase, index) => {
      const p = player(purchase.playerId);
      return { no: index + 1, name: p?.name ?? 'Unknown', female: p?.isFemale ?? false, ...purchase };
    });
    const top = rows.reduce<(typeof rows)[number] | null>((best, r) => (!best || r.price > best.price ? r : best), null);
    return { captain: team.captain, rows, spent, left: config.budget - spent, females: femalesOwned(tournament, state, team.id), top };
  });

  const summary: Sheet = {
    sheet: 'Summary',
    columns: widths(26, 12, 12, 12, 14, 14, 14, 26, 14),
    data: [
      [bold(config.title || 'Cricket Auction')],
      [`${statusText}. Exported ${exportedAt.toLocaleString()}`],
      [
        `Budget ${config.budget.toLocaleString()}, base price ${config.basePrice.toLocaleString()}, ` +
          `bid cap ${config.bidCap.toLocaleString()}, ${config.squadSize} players per team` +
          (femaleMin > 0 ? `, at least ${femaleMin} female per team` : ''),
      ],
      [],
      ['Captain', 'Players', 'Places', 'Female', 'Points spent', 'Points left', 'Average price', 'Highest buy', 'Highest price'].map(head),
      ...teams.map((t): Cell[] => [
        t.captain,
        t.rows.length,
        config.squadSize,
        t.females,
        points(t.spent),
        points(t.left),
        t.rows.length ? points(Math.round(t.spent / t.rows.length)) : null,
        t.top?.name ?? null,
        t.top ? points(t.top.price) : null,
      ]),
      [
        bold('Total'),
        bold(teams.reduce((n, t) => n + t.rows.length, 0)),
        bold(config.squadSize * teams.length),
        bold(teams.reduce((n, t) => n + t.females, 0)),
        bold(teams.reduce((n, t) => n + t.spent, 0)),
        bold(teams.reduce((n, t) => n + t.left, 0)),
      ],
    ],
  };

  const allSquads: Sheet = {
    sheet: 'All squads',
    stickyRowsCount: 1,
    columns: widths(26, 6, 30, 10, 12, 10),
    data: [
      ['Captain', 'No.', 'Player', 'Female', 'Price', 'Round'].map(head),
      ...teams.flatMap((t) =>
        t.rows.map((r): Cell[] => [t.captain, r.no, r.name, r.female ? 'Yes' : '', points(r.price), r.round]),
      ),
    ],
  };

  const names = sheetNames(
    teams.map((t) => t.captain),
    ['Summary', 'All squads', 'Not placed', 'History'],
  );
  const teamSheets = teams.map(
    (t, index): Sheet => ({
      sheet: names[index],
      columns: widths(8, 30, 10, 12, 10),
      data: [
        [bold(t.captain)],
        [
          `${t.rows.length} of ${config.squadSize} players, ${t.females} female. ` +
            `Spent ${t.spent.toLocaleString()} of ${config.budget.toLocaleString()}, ${t.left.toLocaleString()} left.`,
        ],
        [],
        ['No.', 'Player', 'Female', 'Price', 'Round'].map(head),
        ...t.rows.map((r): Cell[] => [r.no, r.name, r.female ? 'Yes' : '', points(r.price), r.round]),
        [null, bold('Total spent'), null, bold(t.spent)],
        [null, bold('Points left'), null, bold(t.left)],
      ],
    }),
  );

  const sheets = [summary, allSquads, ...teamSheets];

  if (state.unsold.length > 0) {
    sheets.push({
      sheet: 'Not placed',
      columns: widths(30, 10),
      data: [
        [state.status === 'complete' ? 'Player without a team' : 'Player waiting for next round', 'Female'].map(head),
        ...state.unsold.map((id): Cell[] => [player(id)?.name ?? 'Unknown', player(id)?.isFemale ? 'Yes' : '']),
      ],
    });
  }

  sheets.push({
    sheet: 'History',
    stickyRowsCount: 1,
    columns: widths(6, 8, 90),
    data: [['No.', 'Round', 'Event'].map(head), ...state.log.map((e, index): Cell[] => [index + 1, e.round, e.text])],
  });

  return sheets;
};

/** Build the workbook and hand it to the browser as a download. The writer is loaded only when needed. */
export const downloadExcel = async (tournament: Tournament, state: AuctionState, fileName: string) => {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const blob = await writeExcelFile(buildSheets(tournament, state) as never).toBlob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
};
