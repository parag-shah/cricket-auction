/**
 * Bid countdown as a small state machine. It works from a deadline, not from
 * counting ticks, so it stays correct when the browser tab is in the background.
 */
export type TimerStatus = 'running' | 'paused' | 'stopped';

export interface TimerState {
  status: TimerStatus;
  /** Time left when not running; while running the deadline is the truth. */
  remainingMs: number;
  endsAt: number | null;
  /** Which lot and bid this countdown belongs to, so an old countdown can never close a new lot. */
  tag: string;
}

export type TimerEvent =
  /** A new player is up: full time, running (or paused, e.g. after a page reload). */
  | { type: 'newLot'; now: number; fullMs: number; tag: string; paused?: boolean }
  /** A bid or undo: full time again, keeping pause/stop as the operator left it. */
  | { type: 'restart'; now: number; fullMs: number; tag: string }
  | { type: 'pause'; now: number }
  | { type: 'resume'; now: number }
  /** Off for the current player. */
  | { type: 'stop'; fullMs: number }
  | { type: 'tick'; now: number };

export const initialTimer = (fullMs: number, paused = false): TimerState => ({
  status: paused ? 'paused' : 'running',
  remainingMs: fullMs,
  endsAt: null,
  tag: '',
});

export const timerReducer = (state: TimerState, event: TimerEvent): TimerState => {
  switch (event.type) {
    case 'newLot':
      return event.paused
        ? { status: 'paused', remainingMs: event.fullMs, endsAt: null, tag: event.tag }
        : { status: 'running', remainingMs: event.fullMs, endsAt: event.now + event.fullMs, tag: event.tag };
    case 'restart':
      return state.status === 'running'
        ? { status: 'running', remainingMs: event.fullMs, endsAt: event.now + event.fullMs, tag: event.tag }
        : { ...state, remainingMs: event.fullMs, endsAt: null, tag: event.tag };
    case 'pause':
      if (state.status !== 'running') return state;
      return { ...state, status: 'paused', remainingMs: remaining(state, event.now), endsAt: null };
    case 'resume':
      if (state.status === 'running') return state;
      return { ...state, status: 'running', endsAt: event.now + state.remainingMs };
    case 'stop':
      return { ...state, status: 'stopped', remainingMs: event.fullMs, endsAt: null };
    case 'tick': {
      if (state.status !== 'running') return state;
      const left = remaining(state, event.now);
      return left === state.remainingMs ? state : { ...state, remainingMs: left };
    }
  }
};

export const remaining = (state: TimerState, now: number): number =>
  state.status === 'running' && state.endsAt !== null ? Math.max(0, state.endsAt - now) : state.remainingMs;
