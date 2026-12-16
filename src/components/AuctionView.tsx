import { useCallback, useState } from 'react';
import { ChevronDown, Undo2 } from 'lucide-react';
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
} from '../engine';
import type { Store } from '../store';
import BidTimer from './BidTimer';
import SquadTable from './SquadTable';

interface Props {
  store: Store;
  startTimerPaused: boolean;
  onNextRound: () => void;
  onShowResults: () => void;
}

const AuctionView = ({ store, startTimerPaused, onNextRound, onShowResults }: Props) => {
  const { data, tournament, state, send } = store;
  const { config, players } = tournament;
  const { lot } = state;
  const [showSquads, setShowSquads] = useState(true);
  const [showHistory, setShowHistory] = useState(true);
  const [undoCount, setUndoCount] = useState(0);

  const player = (id: string) => players.find((p) => p.id === id);
  const femaleMin = resolvedFemaleMin(config, players);
  const current = lot ? player(lot.playerId) : undefined;
  const leader = lot?.bidderId ? captainName(tournament, lot.bidderId) : null;

  const undo = () => {
    send({ type: 'undo' });
    setUndoCount((n) => n + 1);
  };

  // same actions as the buttons; the engine drops it if that lot was already closed
  const lotHasBidder = Boolean(lot?.bidderId);
  const onExpire = useCallback(
    (lotSeq: number) => send({ type: 'act', action: { type: lotHasBidder ? 'SELL' : 'UNSOLD', lot: lotSeq } }),
    [send, lotHasBidder],
  );

  const lastEvent = state.log[state.log.length - 1];
  const history = [...state.log].reverse().slice(0, 60);

  return (
    <section className="auction-section">
      <div className="auction-content-3col">
        <div className="auction-left-panel">
          <div className="current-player-card">
            <div className="round-badge">Round {state.round}</div>

            {lot && current ? (
              <>
                <div className="pool-info">
                  {state.queue.length} more in this round
                  {state.unsold.length > 0 && ` · ${state.unsold.length} waiting for next round`}
                </div>
                <div className="player-name">
                  {current.name}
                  {current.isFemale && <span className="female-badge">👩</span>}
                </div>
                <div className="current-bid-display">
                  <div className="bid-label">{leader ? 'Current bid' : 'Opening bid'}</div>
                  <div className="bid-value">{lot.bid.toLocaleString()} Points</div>
                  <div className="bid-label">{leader ? `by ${leader}` : 'No bids yet'}</div>
                </div>

                {lot.assignedTo && (
                  <div className="lot-note">
                    Tied to <strong>{captainName(tournament, lot.assignedTo)}</strong>, who takes the player at{' '}
                    {config.basePrice.toLocaleString()} if nobody raises.
                  </div>
                )}
                {nextBidVoids(tournament, lot) && (
                  <div className="lot-note warn">
                    At the {config.bidCap.toLocaleString()} cap. One more raise voids the bidding and the player
                    returns next round.
                  </div>
                )}

                <BidTimer
                  settings={data.timer}
                  lot={lot}
                  leader={leader}
                  startPaused={startTimerPaused}
                  pauseToken={undoCount}
                  onExpire={onExpire}
                  onToggle={(enabled) => send({ type: 'setTimer', timer: { ...data.timer, enabled } })}
                />

                <div className="action-buttons">
                  <button
                    onClick={() => send({ type: 'act', action: { type: 'SELL', lot: lot.seq } })}
                    className="btn btn-success"
                    disabled={!leader}
                  >
                    {leader ? `Sell to ${leader} for ${lot.bid.toLocaleString()}` : 'Sell (no bids yet)'}
                  </button>
                  {!lot.assignedTo && (
                    <button
                      onClick={() => send({ type: 'act', action: { type: 'UNSOLD', lot: lot.seq } })}
                      className="btn btn-warning"
                      disabled={Boolean(leader)}
                      title={leader ? 'Undo the bids first to pass this player' : 'Send to the next round'}
                    >
                      Unsold (to next round)
                    </button>
                  )}
                </div>
              </>
            ) : state.status === 'roundEnd' ? (
              <>
                <div className="player-name">Round {state.round} finished</div>
                <div className="lot-note">
                  {state.unsold.length} player{state.unsold.length === 1 ? '' : 's'} without a team.{' '}
                  In round {state.round + 1} each one is tied to a captain in rotation and joins that team at{' '}
                  {config.basePrice.toLocaleString()} unless another captain raises.
                </div>
                <div className="action-buttons">
                  <button onClick={onNextRound} className="btn btn-success">
                    ▶ Start round {state.round + 1} ({state.unsold.length} players)
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="player-name">Auction complete</div>
                {state.unsold.length > 0 && (
                  <div className="lot-note warn">
                    {state.unsold.length} player{state.unsold.length === 1 ? '' : 's'} could not be placed: no team
                    has a place and budget left.
                  </div>
                )}
                <div className="action-buttons">
                  <button onClick={onShowResults} className="btn btn-success">
                    View results
                  </button>
                </div>
              </>
            )}

            <button
              onClick={undo}
              className="btn btn-on-card"
              disabled={data.actions.length <= 1}
              title="Take back the last bid, sale or pass"
            >
              <Undo2 size={16} /> Undo last action
            </button>
            {lastEvent && <div className="last-event">Last: {lastEvent.text}</div>}
          </div>

          {state.unsold.length > 0 && (
            <div className="unsold-section">
              <h3>Waiting for next round ({state.unsold.length})</h3>
              <div className="unsold-list">
                {state.unsold.map((id) => {
                  const p = player(id);
                  return (
                    <div key={id} className="unsold-player">
                      {p?.name} {p?.isFemale && '👩'}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="auction-right-panel">
          <div className="captains-grid">
            {config.teams.map((team) => {
              const slots = openSlots(tournament, state, team.id);
              const owned = config.squadSize - slots;
              const block = lot ? bidBlock(tournament, state, team.id) : 'No player up';
              const leading = lot?.bidderId === team.id;
              const need = femalesNeeded(tournament, state, team.id);

              return (
                <div key={team.id} className={`captain-card ${leading ? 'leading' : ''}`}>
                  <h3>{team.captain}</h3>
                  <div className="budget-display">
                    <div className="budget-value">{budgetLeft(tournament, state, team.id).toLocaleString()}</div>
                    <div className="budget-label">Points left</div>
                  </div>
                  <div className="squad-info">
                    <span>
                      {owned} / {config.squadSize} players
                    </span>
                    {femaleMin > 0 &&
                      (need === 0 ? (
                        <span className="female-check">✓ {femalesOwned(tournament, state, team.id)} female</span>
                      ) : (
                        <span className="female-need">Needs {need} female</span>
                      ))}
                  </div>
                  {slots > 0 && (
                    <div className="allowable-bid">
                      <div className="allowable-label">Max bid</div>
                      <div className="allowable-value">
                        {Math.max(0, maxBid(tournament, state, team.id)).toLocaleString()}
                      </div>
                    </div>
                  )}
                  <button
                    onClick={() => lot && send({ type: 'act', action: { type: 'BID', lot: lot.seq, teamId: team.id } })}
                    className={`btn btn-bid ${leading ? 'active' : ''}`}
                    disabled={block !== null}
                  >
                    {leading ? '✓ Leading' : lot ? `Bid ${nextBidAmount(tournament, lot).toLocaleString()}` : 'Bid'}
                  </button>
                  <div className="bid-block">{lot && !leading && block ? block : ' '}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="auction-squad-table">
        <button onClick={() => setShowSquads(!showSquads)} className="btn btn-outline toggle-btn">
          <ChevronDown size={18} /> {showSquads ? 'Hide' : 'Show'} squads
        </button>
        {showSquads && <SquadTable tournament={tournament} state={state} />}

        <button onClick={() => setShowHistory(!showHistory)} className="btn btn-outline toggle-btn">
          <ChevronDown size={18} /> {showHistory ? 'Hide' : 'Show'} history
        </button>
        {showHistory && (
          <ol className="history-list">
            {history.map((entry, index) => (
              <li key={state.log.length - index} className={`history-${entry.kind}`}>
                <span className="history-tag">R{entry.round}</span>
                {entry.text}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
};

export default AuctionView;
