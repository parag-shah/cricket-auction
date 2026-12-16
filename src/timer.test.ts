import { describe, expect, it } from 'vitest';
import { initialTimer, remaining, timerReducer } from './timer';
import type { TimerEvent, TimerState } from './timer';

const FULL = 30000;
const play = (state: TimerState, ...events: TimerEvent[]) => events.reduce(timerReducer, state);

describe('bid timer', () => {
  it('counts down from the deadline, even if ticks are missed', () => {
    let s = play(initialTimer(FULL), { type: 'newLot', now: 1000, fullMs: FULL, tag: 'a' });
    s = play(s, { type: 'tick', now: 1000 + 12345 });
    expect(s.remainingMs).toBe(FULL - 12345);
    s = play(s, { type: 'tick', now: 1000 + 99999 });
    expect(s.remainingMs).toBe(0);
  });

  it('pause freezes the time and resume continues from it', () => {
    let s = play(initialTimer(FULL), { type: 'newLot', now: 0, fullMs: FULL, tag: 'a' }, { type: 'pause', now: 4000 });
    expect(s).toMatchObject({ status: 'paused', remainingMs: 26000 });
    s = play(s, { type: 'tick', now: 60000 });
    expect(s.remainingMs).toBe(26000);
    s = play(s, { type: 'resume', now: 60000 }, { type: 'tick', now: 61000 });
    expect(s).toMatchObject({ status: 'running', remainingMs: 25000 });
  });

  it('a bid restarts the time but keeps a pause or stop', () => {
    const running = play(initialTimer(FULL), { type: 'newLot', now: 0, fullMs: FULL, tag: 'a' }, { type: 'tick', now: 9000 });
    expect(remaining(play(running, { type: 'restart', now: 9000, fullMs: FULL, tag: 'a' }), 9000)).toBe(FULL);

    const paused = play(running, { type: 'pause', now: 9000 }, { type: 'restart', now: 9500, fullMs: FULL, tag: 'a' });
    expect(paused).toMatchObject({ status: 'paused', remainingMs: FULL });

    const stopped = play(running, { type: 'stop', fullMs: FULL }, { type: 'restart', now: 9500, fullMs: FULL, tag: 'a' });
    expect(stopped.status).toBe('stopped');
    expect(play(stopped, { type: 'tick', now: 999999 }).remainingMs).toBe(FULL);
  });

  it('stop lasts only for the current player', () => {
    const s = play(
      initialTimer(FULL),
      { type: 'newLot', now: 0, fullMs: FULL, tag: 'a' },
      { type: 'stop', fullMs: FULL },
      { type: 'newLot', now: 5000, fullMs: FULL, tag: 'a' },
    );
    expect(s).toMatchObject({ status: 'running', endsAt: 5000 + FULL });
  });

  it('comes back paused after a page reload', () => {
    const s = play(initialTimer(FULL, true), { type: 'newLot', now: 0, fullMs: FULL, tag: 'a', paused: true });
    expect(s.status).toBe('paused');
    expect(play(s, { type: 'tick', now: 100000 }).remainingMs).toBe(FULL);
  });
});
