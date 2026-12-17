import { useCallback, useEffect, useRef, useState } from 'react';
import { History, Undo2, X } from 'lucide-react';
import {
  bidBlock,
  budgetLeft,
  captainName,
  femalesNeeded,
  femalesOwned,
  maxBid,
  nextBidAmount,
  nextBidVoids,
  openSlots,
  resolvedFemaleMin,
  teamColor,
} from '../engine';
import type { LogEntry } from '../engine';
import { playCue } from '../sound';
import type { Store } from '../store';
import BidTimer from './BidTimer';
import FitName from './FitName';

interface Props {
  store: Store;
  startTimerPaused: boolean;
  onNextRound: () => void;
  onShowResults: () => void;
  onCorrect: (playerId: string) => void;
}

const OUTCOMES: LogEntry['kind'][] = ['sold', 'unsold', 'void'];

const AuctionView = ({ store, startTimerPaused, onNextRound, onShowResults, onCorrect }: Props) => {
  const { data, tournament, state, send } = store;
  const { config, players } = tournament;
  const { lot } = state;
  const [showHistory, setShowHistory] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  // the lot whose result is held on screen until the operator moves on
  const [closing, setClosing] = useState<number | null>(null);

  const player = (id: string | undefined) => players.find((p) => p.id === id);
  const femaleMin = resolvedFemaleMin(config, players);
  const current = lot ? player(lot.playerId) : undefined;
  const leader = lot?.bidderId ? captainName(tournament, lot.bidderId) : null;

  const outcome = [...state.log].reverse().find((e) => OUTCOMES.includes(e.kind));
  const announcing = closing !== null && lot?.seq !== closing && outcome !== undefined;
  const bidding = Boolean(lot && current) && !announcing;

  // only the first countdown after a page reload starts paused
  const timerShown = useRef(false);
  const pauseFirstTimer = startTimerPaused && !timerShown.current;
  useEffect(() => {
    if (bidding) timerShown.current = true;
  }, [bidding]);

  const bid = (teamId: string) => {
    if (!lot || announcing) return;
    if (nextBidVoids(tournament, lot) && bidBlock(tournament, state, teamId) === null) setClosing(lot.seq);
    send({ type: 'act', action: { type: 'BID', lot: lot.seq, teamId } });
  };
  const close = (type: 'SELL' | 'UNSOLD') => {
    if (!lot || announcing) return;
    setClosing(lot.seq);
    send({ type: 'act', action: { type, lot: lot.seq } });
  };
  // sound cues: what just happened, and a new player coming up
  const soundOn = data.sound;
  const heardLog = useRef(state.log.length);
  useEffect(() => {
    const fresh = state.log.slice(heardLog.current).map((e) => e.kind);
    heardLog.current = state.log.length;
    if (!soundOn || fresh.length === 0) return;
    if (fresh.includes('sold')) playCue('sold');
    else if (fresh.includes('unsold') || fresh.includes('void')) playCue('unsold');
    else if (fresh.includes('bid')) playCue('bid');
  }, [state.log, soundOn]);

  const shownLot = useRef<number | null>(null);
  const quietNext = useRef(true); // not on first display, nor after an undo
  const visibleLot = bidding && lot ? lot.seq : null;
  useEffect(() => {
    if (visibleLot === null || visibleLot === shownLot.current) return;
    shownLot.current = visibleLot;
    if (soundOn && !quietNext.current) playCue('next');
    quietNext.current = false;
  }, [visibleLot, soundOn]);

  const undo = () => {
    quietNext.current = true;
    setClosing(null);
    setUndoCount((n) => n + 1);
    send({ type: 'undo' });
  };
  const canUndo = data.actions.length > 1;

  // same actions as the buttons; the engine drops it if that lot was already closed
  const lotHasBidder = Boolean(lot?.bidderId);
  const onExpire = useCallback(
    (lotSeq: number) => {
      setClosing(lotSeq);
      send({ type: 'act', action: { type: lotHasBidder ? 'SELL' : 'UNSOLD', lot: lotSeq } });
    },
    [send, lotHasBidder],
  );

  // keyboard: 1-9 and 0 bid for the first ten teams, Enter sell / next player, U undo, H history (Space is the timer's)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return;
    if (document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    const handled = () => {
      e.preventDefault();
      if (e.target instanceof HTMLElement) e.target.blur();
    };
    if (key === 'escape' && showHistory) return handled(), setShowHistory(false);
    if (key === 'h') return handled(), setShowHistory((v) => !v);
    if (key === 'u' && canUndo) return handled(), undo();
    if (key === 'enter') {
      if (announcing) return handled(), setClosing(null);
      if (bidding && leader) return handled(), close('SELL');
      return;
    }
    if (/^[0-9]$/.test(key) && bidding) {
      const team = config.teams[key === '0' ? 9 : Number(key) - 1];
      if (team && bidBlock(tournament, state, team.id) === null) {
        handled();
        bid(team.id);
      }
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tint = (teamId: string | null | undefined) =>
    ({ '--team': teamId ? teamColor(config, teamId) : undefined }) as React.CSSProperties;
  const teamCount = config.teams.length;
  const perRow = teamCount <= 6 ? teamCount : Math.ceil(teamCount / 2);

  const placed = Object.values(state.teams).reduce((n, team) => n + team.purchases.length, 0);
  const history = [...state.log].reverse();
  const outcomePlayer = player(outcome?.playerId);

  return (
    <section className="st-view">
      <div className="st-stage">
        <div className="st-meta">
          <span className="st-round">Round {state.round}</span>
          <span>
            {placed} of {players.length} placed
          </span>
          {state.status === 'bidding' && (
            // while a result is on screen, the player waiting behind it still counts
            <span>{state.queue.length + (announcing ? 1 : 0)} more this round</span>
          )}
          {state.unsold.length > 0 && (
            <button className="st-link" onClick={() => setShowHistory(true)} title="Show who is waiting">
              {state.unsold.length} waiting for next round
            </button>
          )}
          <span className="st-meta-right">
            <button className="st-btn small" onClick={undo} disabled={!canUndo} title="Take back the last action (U)">
              <Undo2 size={14} /> Undo <kbd>U</kbd>
            </button>
            <button className="st-btn small" onClick={() => setShowHistory(true)} title="Show history (H)">
              <History size={14} /> History <kbd>H</kbd>
            </button>
          </span>
        </div>

        {announcing && outcome ? (
          <div className={`st-result st-result-${outcome.kind}`}>
            <div className="st-result-word">
              {outcome.kind === 'sold' ? 'Sold' : outcome.kind === 'void' ? 'Over the cap' : 'Unsold'}
            </div>
            <div className="st-player">
              {outcomePlayer?.name}
              {outcomePlayer?.isFemale && <span className="st-female">👩</span>}
            </div>
            {outcome.kind === 'sold' && (
              <div className="st-sale">
                to{' '}
                <strong className="st-sale-team">
                  <span className="team-dot" style={tint(outcome.teamId)} />
                  {captainName(tournament, outcome.teamId ?? '')}
                </strong>{' '}
                for <strong>{outcome.amount?.toLocaleString()}</strong> points
              </div>
            )}
            <div className="st-result-detail">
              {outcome.kind === 'void' && (
                <>
                  A raise to {outcome.amount?.toLocaleString()} is beyond the {config.bidCap.toLocaleString()} cap.
                  Returns next round with no bids.
                </>
              )}
              {outcome.kind === 'unsold' && 'No bids. Returns next round.'}
            </div>
            <button className="st-btn primary" onClick={() => setClosing(null)}>
              <span>{state.status === 'bidding' ? 'Next player' : 'Continue'}</span> <kbd>Enter</kbd>
            </button>
          </div>
        ) : lot && current ? (
          <>
            <div className="st-main">
              <div className="st-lot">
                <div className="st-label">Now bidding</div>
                <FitName name={current.name} female={current.isFemale} />
                {lot.assignedTo && (
                  <div className="st-note">
                    Tied to <strong>{captainName(tournament, lot.assignedTo)}</strong>, who takes the player at{' '}
                    {config.basePrice.toLocaleString()} if nobody raises.
                  </div>
                )}
                {nextBidVoids(tournament, lot) && (
                  <div className="st-note warn">
                    At the {config.bidCap.toLocaleString()} cap. One more raise voids the bidding and the player
                    returns next round.
                  </div>
                )}
              </div>

              <div className="st-bid">
                <div className="st-label">{leader ? 'Current bid' : 'Opening bid'}</div>
                <div className="st-amount">{lot.bid.toLocaleString()}</div>
                <div className={`st-leader ${leader ? '' : 'none'}`}>
                  {leader && <span className="team-dot" style={tint(lot.bidderId)} />}
                  {leader ?? 'No bids yet'}
                </div>
              </div>

              <div className="st-actions">
                <button className="st-btn sell" onClick={() => close('SELL')} disabled={!leader}>
                  {leader ? `Sell to ${leader}` : 'Sell (no bids yet)'} <kbd>Enter</kbd>
                </button>
                {!lot.assignedTo && (
                  <button
                    className="st-btn pass"
                    onClick={() => close('UNSOLD')}
                    disabled={Boolean(leader)}
                    title={leader ? 'Undo the bids first to pass this player' : 'Send to the next round'}
                  >
                    Unsold (to next round)
                  </button>
                )}
              </div>
            </div>

            <BidTimer
              settings={data.timer}
              sound={soundOn}
              lot={lot}
              leader={leader}
              startPaused={pauseFirstTimer}
              pauseToken={undoCount}
              onExpire={onExpire}
              onToggle={(enabled) => send({ type: 'setTimer', timer: { ...data.timer, enabled } })}
            />
          </>
        ) : state.status === 'roundEnd' ? (
          <div className="st-result">
            <div className="st-player">Round {state.round} finished</div>
            <div className="st-result-detail">
              {state.unsold.length} player{state.unsold.length === 1 ? '' : 's'} without a team. In round{' '}
              {state.round + 1} each one is tied to a captain in rotation and joins that team at{' '}
              {config.basePrice.toLocaleString()} unless another captain raises.
            </div>
            <button className="st-btn primary" onClick={onNextRound}>
              Start round {state.round + 1} ({state.unsold.length} players)
            </button>
          </div>
        ) : (
          <div className="st-result">
            <div className="st-player">Auction complete</div>
            <div className="st-result-detail">
              {state.unsold.length > 0
                ? `${state.unsold.length} player${state.unsold.length === 1 ? '' : 's'} could not be placed: no team has a place and budget left.`
                : 'Every player has a team.'}
            </div>
            <button className="st-btn primary" onClick={onShowResults}>
              View results
            </button>
          </div>
        )}
      </div>

      <div
        className={`st-teams ${teamCount > 6 ? 'compact' : ''}`}
        style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}
      >
        {config.teams.map((team, index) => {
          const purchases = state.teams[team.id]?.purchases ?? [];
          const slots = openSlots(tournament, state, team.id);
          const block = bidding ? bidBlock(tournament, state, team.id) : 'No player up';
          const leading = bidding && lot?.bidderId === team.id;
          const need = femalesNeeded(tournament, state, team.id);

          return (
            <div key={team.id} className={`st-team ${leading ? 'leading' : ''}`} style={tint(team.id)}>
              <div className="st-team-head">
                <span className="st-team-name" title={team.captain}>
                  <span className="team-dot" />
                  <span>{team.captain}</span>
                </span>
                {index < 10 && <kbd>{(index + 1) % 10}</kbd>}
              </div>
              <div className="st-team-points">{budgetLeft(tournament, state, team.id).toLocaleString()}</div>
              <div className="st-team-facts">
                <span>
                  {slots > 0 ? `Max bid ${Math.max(0, maxBid(tournament, state, team.id)).toLocaleString()}` : 'Squad full'}
                </span>
                <span>
                  {purchases.length}/{config.squadSize}
                </span>
                {femaleMin > 0 &&
                  (need === 0 ? (
                    <span className="ok">✓ {femalesOwned(tournament, state, team.id)} 👩</span>
                  ) : (
                    <span className="need">Needs {need} 👩</span>
                  ))}
              </div>
              <button
                className={`st-btn bid ${leading ? 'leading' : ''}`}
                onClick={() => bid(team.id)}
                disabled={block !== null}
              >
                {leading ? '✓ Leading' : bidding && lot ? `Bid ${nextBidAmount(tournament, lot).toLocaleString()}` : 'Bid'}
              </button>
              <div className="st-team-block">{bidding && !leading && block ? block : ' '}</div>
              <ol className="st-squad">
                {Array.from({ length: config.squadSize }).map((_, row) => {
                  const purchase = purchases[row];
                  const p = player(purchase?.playerId);
                  return (
                    <li key={row} className={purchase ? '' : 'empty'}>
                      {purchase && (
                        <>
                          <button
                            type="button"
                            className="st-squad-name"
                            title={`${p?.name}: click to correct this sale`}
                            onClick={() => onCorrect(purchase.playerId)}
                          >
                            {p?.name} {p?.isFemale && '👩'}
                          </button>
                          <span className="st-squad-price">{purchase.price.toLocaleString()}</span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>

      {showHistory && (
        <aside className="st-drawer" aria-label="History and waiting players">
          <div className="st-drawer-head">
            <h3>History</h3>
            <button onClick={() => setShowHistory(false)} aria-label="Close history">
              <X size={18} />
            </button>
          </div>
          {state.unsold.length > 0 && (
            <div className="st-waiting">
              <strong>Waiting for next round ({state.unsold.length})</strong>
              <div>{state.unsold.map((id) => `${player(id)?.name}${player(id)?.isFemale ? ' 👩' : ''}`).join(', ')}</div>
            </div>
          )}
          <ol className="history-list">
            {history.map((entry, index) => (
              <li key={state.log.length - index} className={`history-${entry.kind}`}>
                <span className="history-tag">R{entry.round}</span>
                {entry.text}
              </li>
            ))}
          </ol>
        </aside>
      )}
    </section>
  );
};

export default AuctionView;
