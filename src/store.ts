import { useEffect, useMemo, useReducer } from 'react';
import { apply, defaultConfig, initialState, newId, replay, syncAssignmentOrder } from './engine';
import type { Action, AuctionState, Config, Player, Tournament } from './engine';

const STORAGE_KEY = 'cricketAuction.v2';
const FILE_VERSION = 2;

export interface TimerSettings {
  enabled: boolean;
  seconds: number;
}

export interface Notice {
  id: number;
  tone: 'error' | 'info';
  text: string;
}

export interface Data {
  config: Config;
  players: Player[];
  actions: Action[];
  timer: TimerSettings;
  /** Sound cues on the auction screen. */
  sound: boolean;
  notice: Notice | null;
}

type Saved = Omit<Data, 'notice'>;

export type Command =
  | { type: 'setConfig'; config: Config }
  | { type: 'setPlayers'; players: Player[] }
  | { type: 'setTimer'; timer: TimerSettings }
  | { type: 'setSound'; sound: boolean }
  | { type: 'act'; action: Action }
  | { type: 'undo' }
  | { type: 'discardAuction' }
  /** End of the event: wipe players and results, and the teams and rules too unless kept. */
  | { type: 'completeAuction'; keepSetup: boolean }
  | { type: 'load'; saved: Saved; message: string }
  | { type: 'notify'; tone: Notice['tone']; text: string }
  | { type: 'dismissNotice' };

const defaults = (): Saved => ({
  config: defaultConfig(),
  players: [],
  actions: [],
  timer: { enabled: false, seconds: 30 },
  sound: false,
});

let noticeId = 0;
const notice = (tone: Notice['tone'], text: string): Notice => ({ id: ++noticeId, tone, text });

const reducer = (data: Data, command: Command): Data => {
  const started = data.actions.length > 0;
  switch (command.type) {
    case 'setConfig':
      return started ? data : { ...data, config: syncAssignmentOrder(command.config) };
    case 'setPlayers':
      return started ? data : { ...data, players: command.players };
    case 'setTimer':
      return { ...data, timer: command.timer };
    case 'setSound':
      return { ...data, sound: command.sound };
    case 'act': {
      const t: Tournament = { config: data.config, players: data.players };
      const result = apply(t, replay(t, data.actions).state, command.action);
      if (result.ok) return { ...data, actions: [...data.actions, command.action], notice: null };
      // a stale action is a harmless duplicate (e.g. timer expiry after a manual sale)
      return result.stale ? data : { ...data, notice: notice('error', result.error) };
    }
    case 'undo':
      return started ? { ...data, actions: data.actions.slice(0, -1), notice: null } : data;
    case 'discardAuction':
      return { ...data, actions: [], notice: null };
    case 'completeAuction':
      return {
        config: command.keepSetup ? data.config : defaults().config,
        players: [],
        actions: [],
        timer: data.timer,
        sound: data.sound,
        notice: notice(
          'info',
          command.keepSetup
            ? 'Auction completed. Players and results were wiped; teams and rules are kept.'
            : 'Auction completed. Everything was wiped and setup is back to its defaults.',
        ),
      };
    case 'load':
      return { ...command.saved, notice: notice('info', command.message) };
    case 'notify':
      return { ...data, notice: notice(command.tone, command.text) };
    case 'dismissNotice':
      return { ...data, notice: null };
  }
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const cleanPlayers = (raw: unknown): Player[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Player[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.name !== 'string') continue;
    const parsed = parsePlayerLine(item.name);
    if (!parsed) continue;
    let id = item.id === undefined ? newId('p') : String(item.id);
    if (seen.has(id)) id = newId('p');
    seen.add(id);
    out.push({ id, name: parsed.name, isFemale: Boolean(item.isFemale) || parsed.isFemale });
  }
  return out;
};

/** Accept a saved state only as far as it is sound; drop actions that no longer replay. */
const normalise = (raw: unknown): Saved | null => {
  if (!isRecord(raw) || !isRecord(raw.config) || !Array.isArray(raw.players)) return null;
  const base = defaults();
  const config = syncAssignmentOrder({ ...base.config, ...(raw.config as Partial<Config>) });
  if (!Array.isArray(config.teams) || !Array.isArray(config.increments)) return null;
  const players = raw.players as Player[];
  const actions = Array.isArray(raw.actions) ? (raw.actions as Action[]) : [];
  const { applied } = replay({ config, players }, actions);
  const timer = isRecord(raw.timer)
    ? { enabled: Boolean(raw.timer.enabled), seconds: Number(raw.timer.seconds) || base.timer.seconds }
    : base.timer;
  return { config, players, actions: actions.slice(0, applied), timer, sound: Boolean(raw.sound) };
};

const loadSaved = (): Data => {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text) {
      const saved = normalise(JSON.parse(text));
      if (saved) return { ...saved, notice: null };
    }
  } catch {
    // fall through to a fresh setup
  }
  return { ...defaults(), notice: null };
};

export interface Store {
  data: Data;
  tournament: Tournament;
  state: AuctionState;
  send: (command: Command) => void;
}

export const useStore = (): Store => {
  const [data, send] = useReducer(reducer, undefined, loadSaved);

  // every change is saved, including setup, so a refresh never loses anything
  useEffect(() => {
    const { notice: _notice, ...saved } = data;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // storage unavailable: the app still works for this sitting
    }
  }, [data]);

  const tournament = useMemo(() => ({ config: data.config, players: data.players }), [data.config, data.players]);
  const state = useMemo(
    () => (data.actions.length === 0 ? initialState() : replay(tournament, data.actions).state),
    [tournament, data.actions],
  );

  return { data, tournament, state, send };
};

/** "Asha Rao (F)" or "3. Asha Rao 👩" -> a clean name plus the female flag. */
export const parsePlayerLine = (line: string): { name: string; isFemale: boolean } | null => {
  const isFemale = /\((f|female)\)|👩/i.test(line);
  const name = line
    .replace(/\((f|female|m|male)\)/gi, ' ')
    .replace(/👩/g, ' ')
    .replace(/^\s*\d+\s*[.)-]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name ? { name, isFemale } : null;
};

export const buildExport = (data: Data, tournament: Tournament, state: AuctionState) => {
  const name = (id: string) => tournament.players.find((p) => p.id === id)?.name ?? id;
  return {
    version: FILE_VERSION,
    exportedAt: new Date().toISOString(),
    config: data.config,
    players: data.players,
    actions: data.actions,
    timer: data.timer,
    sound: data.sound,
    // readable summary; ignored on import, which rebuilds everything from the actions
    results: {
      status: state.status,
      round: state.round,
      teams: tournament.config.teams.map((team) => ({
        captain: team.captain,
        spent: state.teams[team.id]?.spent ?? 0,
        remaining: tournament.config.budget - (state.teams[team.id]?.spent ?? 0),
        players: (state.teams[team.id]?.purchases ?? []).map((p) => ({
          name: name(p.playerId),
          price: p.price,
          round: p.round,
        })),
      })),
      unsold: state.unsold.map(name),
    },
  };
};

/** Names typed or pasted together: one per line, or separated by commas. */
export const parsePlayerList = (text: string) =>
  text
    .split(/[\n,;]+/)
    .map(parsePlayerLine)
    .filter((p) => p !== null);

/** Read a backup from this version, or pull the player list out of a file from the old app. */
export const parseImport = (text: string): { saved: Saved; message: string } | { error: string } => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: 'That file is not valid JSON.' };
  }
  if (!isRecord(raw)) return { error: 'That file is not an auction backup.' };

  if (raw.version === FILE_VERSION) {
    const saved = normalise(raw);
    if (!saved) return { error: 'That backup is incomplete and could not be loaded.' };
    const dropped = (Array.isArray(raw.actions) ? raw.actions.length : 0) - saved.actions.length;
    const { state } = replay({ config: saved.config, players: saved.players }, saved.actions);
    const sold = Object.values(state.teams).reduce((n, team) => n + team.purchases.length, 0);
    const where =
      state.status === 'setup'
        ? `${saved.players.length} players, auction not started`
        : state.status === 'complete'
          ? `auction complete, ${sold} players sold`
          : `round ${state.round}, ${sold} of ${saved.players.length} players sold`;
    return {
      saved,
      message:
        `Backup restored: ${where}.` +
        (dropped > 0 ? ` Its last ${dropped} action(s) did not fit and were left out.` : ''),
    };
  }

  // old app: a saved state has `players`; an export only has teams, sold and unsold lists
  let players = cleanPlayers(raw.players);
  if (players.length === 0) {
    const fromTeams = isRecord(raw.teams)
      ? Object.values(raw.teams).flatMap((team) => (isRecord(team) && Array.isArray(team.players) ? team.players : []))
      : [];
    players = cleanPlayers([...fromTeams, ...(Array.isArray(raw.unsoldPlayers) ? raw.unsoldPlayers : [])]);
  }
  if (players.length === 0) return { error: 'No players were found in that file.' };
  return {
    saved: { ...defaults(), players },
    message: `Loaded ${players.length} players from an older file. Its sales could not be carried over, so the auction starts fresh.`,
  };
};
