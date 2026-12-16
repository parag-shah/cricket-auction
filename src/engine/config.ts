import type { Config, Player } from './types';

const DEFAULT_TEAM_COUNT = 4;

/** Twelve clearly different team colours, starting from the UST palette. All read on white and on the dark stage. */
export const TEAM_COLORS = [
  '#0097AC', '#FC6A59', '#881E87', '#01B27C', '#E3A008', '#2F6FDE',
  '#D6336C', '#7A7480', '#9A5B2E', '#5B5BD6', '#7FAE12', '#C0392B',
];

export const teamColor = (config: Config, teamId: string): string => {
  const index = config.teams.findIndex((t) => t.id === teamId);
  return config.teams[index]?.color ?? TEAM_COLORS[Math.max(0, index) % TEAM_COLORS.length];
};

/** Black or white, whichever reads better on the given background colour. */
export const readableOn = (hex: string): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // contrast against white vs against the app's soft black
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.064 ? '#ffffff' : '#231F20';
};

/** First palette colour no team is using yet. */
export const nextTeamColor = (config: Config): string => {
  const used = new Set(config.teams.map((t) => teamColor(config, t.id).toLowerCase()));
  return TEAM_COLORS.find((c) => !used.has(c.toLowerCase())) ?? TEAM_COLORS[config.teams.length % TEAM_COLORS.length];
};

let idCounter = 0;
export const newId = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}_${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const defaultConfig = (): Config => {
  // placeholder names: captains change every year and are edited in Setup
  const teams = Array.from({ length: DEFAULT_TEAM_COUNT }, (_, i) => ({ id: `t${i + 1}`, captain: `Captain ${i + 1}`, color: TEAM_COLORS[i] }));
  return {
    title: 'Cricket Auction',
    teams,
    assignmentOrder: teams.map((t) => t.id),
    squadSize: 7,
    budget: 100000,
    basePrice: 5000,
    bidCap: 30000,
    increments: [
      { from: 0, step: 1000 },
      { from: 20000, step: 2000 },
      { from: 30000, step: 3000 },
    ],
    femaleMinPerTeam: null,
  };
};

export const femaleCount = (players: Player[]): number => players.filter((p) => p.isFemale).length;

/** Every team can be guaranteed this many female players from the entries. */
export const autoFemaleMin = (config: Config, players: Player[]): number =>
  config.teams.length === 0 ? 0 : Math.min(config.squadSize, Math.floor(femaleCount(players) / config.teams.length));

export const resolvedFemaleMin = (config: Config, players: Player[]): number =>
  config.femaleMinPerTeam === null
    ? autoFemaleMin(config, players)
    : Math.max(0, Math.min(config.femaleMinPerTeam, config.squadSize));

export const sortedTiers = (config: Config) => [...config.increments].sort((a, b) => a.from - b.from);

export const stepFor = (config: Config, bid: number): number => {
  let step = 0;
  for (const tier of sortedTiers(config)) {
    if (bid >= tier.from) step = tier.step;
  }
  return step;
};

/** Keep the round 2+ rotation in step with the team list. */
export const syncAssignmentOrder = (config: Config): Config => {
  const ids = config.teams.map((t) => t.id);
  const kept = config.assignmentOrder.filter((id) => ids.includes(id));
  const added = ids.filter((id) => !kept.includes(id));
  return { ...config, assignmentOrder: [...kept, ...added] };
};

export interface SetupCheck {
  errors: string[];
  warnings: string[];
}

const isWhole = (n: number) => Number.isFinite(n) && Number.isInteger(n);

export const validateSetup = (config: Config, players: Player[]): SetupCheck => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { teams, squadSize, budget, basePrice, bidCap } = config;

  if (teams.length < 2) errors.push('Add at least 2 teams.');
  const names = teams.map((t) => t.captain.trim().toLowerCase());
  if (names.some((n) => n === '')) errors.push('Every team needs a captain name.');
  if (new Set(names).size !== names.length) errors.push('Captain names must be different.');

  if (!isWhole(squadSize) || squadSize < 1) errors.push('Players per team must be 1 or more.');
  if (!isWhole(basePrice) || basePrice < 1) errors.push('Base price must be 1 or more.');
  if (!isWhole(bidCap) || bidCap < basePrice) errors.push('Bid cap cannot be lower than the base price.');
  if (!isWhole(budget) || budget < squadSize * basePrice) {
    errors.push(
      `Budget must cover a full squad at base price (${(squadSize * basePrice).toLocaleString()} points).`,
    );
  }

  const tiers = sortedTiers(config);
  if (tiers.length === 0 || tiers[0].from > basePrice) {
    errors.push('Bid increments must start at or below the base price.');
  }
  if (tiers.some((t) => !isWhole(t.step) || t.step < 1 || !isWhole(t.from) || t.from < 0)) {
    errors.push('Every bid increment must be 1 or more.');
  }
  if (new Set(tiers.map((t) => t.from)).size !== tiers.length) {
    errors.push('Two bid increments start at the same amount.');
  }

  if (players.length === 0) errors.push('Add players before starting.');
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const p of players) {
    const key = p.name.trim().toLowerCase();
    if (seen.has(key)) dupes.add(p.name.trim());
    seen.add(key);
  }
  if (dupes.size > 0) errors.push(`Duplicate player names: ${[...dupes].join(', ')}.`);

  const females = femaleCount(players);
  const auto = autoFemaleMin(config, players);
  if (config.femaleMinPerTeam !== null) {
    if (!isWhole(config.femaleMinPerTeam) || config.femaleMinPerTeam < 0) {
      errors.push('Minimum female players per team must be 0 or more.');
    } else if (config.femaleMinPerTeam > auto) {
      errors.push(
        `Minimum female players per team is ${config.femaleMinPerTeam}, but ${females} female ` +
          `entries across ${teams.length} teams only allows ${auto}.`,
      );
    }
  }

  const slots = teams.length * squadSize;
  if (players.length > 0 && isWhole(squadSize) && teams.length > 0) {
    if (players.length > slots) {
      warnings.push(
        `${players.length} players for ${slots} squad places: ${players.length - slots} will be left without a team.`,
      );
    } else if (players.length < slots) {
      warnings.push(
        `${players.length} players for ${slots} squad places: squads will be ${slots - players.length} short in total.`,
      );
    }
  }
  if (females > 0 && teams.length > 0 && females % teams.length !== 0) {
    warnings.push(
      `${females} female entries do not divide evenly across ${teams.length} teams; ` +
        `the extra ${females % teams.length} can go to any team.`,
    );
  }

  return { errors, warnings };
};
