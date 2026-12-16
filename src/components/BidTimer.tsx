import { useEffect, useReducer, useRef } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import type { Lot } from '../engine';
import type { TimerSettings } from '../store';
import { initialTimer, timerReducer } from '../timer';

interface Props {
  settings: TimerSettings;
  lot: Lot;
  /** Name of the captain the player goes to when time runs out, if any. */
  leader: string | null;
  /** Start paused: the page was reloaded while an auction was in progress. */
  startPaused: boolean;
  /** Changes whenever the operator undoes something; the countdown then waits for them. */
  pauseToken: number;
  onExpire: (lotSeq: number) => void;
  onToggle: (enabled: boolean) => void;
}

const BidTimer = ({ settings, lot, leader, startPaused, pauseToken, onExpire, onToggle }: Props) => {
  const fullMs = settings.seconds * 1000;
  const [timer, send] = useReducer(timerReducer, initialTimer(fullMs, startPaused));
  const { enabled } = settings;
  const lotSeq = lot.seq;
  const tag = `${lot.seq}:${lot.bids.length}`;

  const firstLot = useRef(true);
  useEffect(() => {
    const paused = firstLot.current && startPaused;
    firstLot.current = false;
    if (enabled) send({ type: 'newLot', now: Date.now(), fullMs, tag: `${lotSeq}:0`, paused });
  }, [enabled, lotSeq, fullMs, startPaused]);

  useEffect(() => {
    send({ type: 'restart', now: Date.now(), fullMs, tag });
  }, [tag, fullMs]);

  const firstToken = useRef(pauseToken);
  useEffect(() => {
    if (pauseToken !== firstToken.current) send({ type: 'pause', now: Date.now() });
  }, [pauseToken]);

  const running = enabled && timer.status === 'running';
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => send({ type: 'tick', now: Date.now() }), 200);
    return () => clearInterval(interval);
  }, [running]);

  // fire once per countdown, and only for the lot and bid that countdown was started for
  const fired = useRef('');
  useEffect(() => {
    if (running && timer.endsAt !== null && timer.remainingMs <= 0 && timer.tag === tag && fired.current !== tag) {
      fired.current = tag;
      onExpire(lotSeq);
    }
  }, [running, timer, tag, lotSeq, onExpire]);

  if (!enabled) {
    return (
      <div className="auction-timer off">
        <span className="timer-label">Timer off</span>
        <button onClick={() => onToggle(true)} className="timer-link">
          Turn on {settings.seconds}s timer
        </button>
      </div>
    );
  }

  const seconds = Math.ceil(timer.remainingMs / 1000);
  const { status } = timer;

  return (
    <div className={`auction-timer ${status}`}>
      <div className="timer-display">
        <span className="timer-label">
          {status === 'running' && (leader ? `Sells to ${leader} in` : 'Passed to next round in')}
          {status === 'paused' && 'Timer paused'}
          {status === 'stopped' && 'Timer stopped for this player'}
        </span>
        {status !== 'stopped' && (
          <span className={`timer-value ${status === 'running' && seconds <= 10 ? 'warning' : ''}`}>{seconds}s</span>
        )}
      </div>
      {status !== 'stopped' && (
        <div className="timer-bar">
          <div className="timer-progress" style={{ width: `${(timer.remainingMs / fullMs) * 100}%` }} />
        </div>
      )}
      <div className="timer-controls">
        {status === 'running' ? (
          <button onClick={() => send({ type: 'pause', now: Date.now() })} className="timer-btn">
            <Pause size={14} /> Pause
          </button>
        ) : (
          <button onClick={() => send({ type: 'resume', now: Date.now() })} className="timer-btn">
            <Play size={14} /> {status === 'paused' ? 'Resume' : 'Start'}
          </button>
        )}
        <button
          onClick={() => send({ type: 'stop', fullMs })}
          className="timer-btn"
          disabled={status === 'stopped'}
          title="Turn the timer off for this player"
        >
          <Square size={14} /> Stop
        </button>
        <button
          onClick={() => send({ type: 'restart', now: Date.now(), fullMs, tag })}
          className="timer-btn"
          disabled={status === 'stopped'}
          title={`Back to ${settings.seconds} seconds`}
        >
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      <button onClick={() => onToggle(false)} className="timer-link">
        Turn timer off
      </button>
    </div>
  );
};

export default BidTimer;
