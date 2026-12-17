import { useEffect, useReducer, useRef } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import type { Lot } from '../engine';
import type { TimerSettings } from '../store';
import { playCue } from '../sound';
import { initialTimer, timerReducer } from '../timer';

interface Props {
  settings: TimerSettings;
  /** Tick through the last five seconds. */
  sound: boolean;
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

const isTyping = (target: EventTarget | null) =>
  (target instanceof HTMLElement && target.closest('input, textarea, select, dialog') !== null) ||
  document.querySelector('dialog[open]') !== null;

const BidTimer = ({ settings, sound, lot, leader, startPaused, pauseToken, onExpire, onToggle }: Props) => {
  const fullMs = settings.seconds * 1000;
  const pausedAtMount = useRef(startPaused).current;
  const [timer, send] = useReducer(timerReducer, initialTimer(fullMs, pausedAtMount));
  const { enabled } = settings;
  const lotSeq = lot.seq;
  const tag = `${lot.seq}:${lot.bids.length}`;

  const firstLot = useRef(true);
  useEffect(() => {
    const paused = firstLot.current && pausedAtMount;
    firstLot.current = false;
    if (enabled) send({ type: 'newLot', now: Date.now(), fullMs, tag: `${lotSeq}:0`, paused });
  }, [enabled, lotSeq, fullMs, pausedAtMount]);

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

  // Space pauses and resumes
  const status = timer.status;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      if (e.target instanceof HTMLElement) e.target.blur();
      send({ type: status === 'running' ? 'pause' : 'resume', now: Date.now() });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, status]);

  const seconds = Math.ceil(timer.remainingMs / 1000);
  useEffect(() => {
    if (sound && running && seconds >= 1 && seconds <= 5) playCue(seconds === 1 ? 'lastTick' : 'tick');
  }, [sound, running, seconds]);

  if (!enabled) {
    return (
      <div className="st-timer off">
        <span className="st-timer-label">Timer off</span>
        <button onClick={() => onToggle(true)} className="st-link">
          Turn on {settings.seconds}s timer
        </button>
      </div>
    );
  }

  const urgency = status !== 'running' ? '' : seconds <= 5 ? 'danger' : seconds <= 10 ? 'warning' : '';

  return (
    <div className={`st-timer ${status} ${urgency}`}>
      <div className="st-timer-readout">
        <span className="st-timer-label">
          {status === 'running' && (leader ? `Sells to ${leader} in` : 'Passed to next round in')}
          {status === 'paused' && 'Timer paused'}
          {status === 'stopped' && 'Timer stopped for this player'}
        </span>
        {status !== 'stopped' && <span className="st-timer-value">{seconds}s</span>}
      </div>
      <div className="st-timer-bar">
        {status !== 'stopped' && (
          <div className="st-timer-progress" style={{ width: `${(timer.remainingMs / fullMs) * 100}%` }} />
        )}
      </div>
      <div className="st-timer-controls">
        {status === 'running' ? (
          <button onClick={() => send({ type: 'pause', now: Date.now() })} className="st-btn small" title="Space">
            <Pause size={14} /> Pause
          </button>
        ) : (
          <button onClick={() => send({ type: 'resume', now: Date.now() })} className="st-btn small" title="Space">
            <Play size={14} /> {status === 'paused' ? 'Resume' : 'Start'}
          </button>
        )}
        <button
          onClick={() => send({ type: 'stop', fullMs })}
          className="st-btn small"
          disabled={status === 'stopped'}
          title="Turn the timer off for this player"
        >
          <Square size={14} /> Stop
        </button>
        <button
          onClick={() => send({ type: 'restart', now: Date.now(), fullMs, tag })}
          className="st-btn small"
          disabled={status === 'stopped'}
          title={`Back to ${settings.seconds} seconds`}
        >
          <RotateCcw size={14} /> Reset
        </button>
        <button onClick={() => onToggle(false)} className="st-link">
          Turn off
        </button>
      </div>
    </div>
  );
};

export default BidTimer;
