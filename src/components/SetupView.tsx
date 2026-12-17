import { useState } from 'react';
import { ArrowDown, ArrowUp, FlaskConical, Plus, Shuffle, Trash2 } from 'lucide-react';
import {
  autoFemaleMin,
  femaleCount,
  newId,
  nextTeamColor,
  resolvedFemaleMin,
  shuffle,
  sortedTiers,
  teamColor,
  validateSetup,
} from '../engine';
import type { Config, Player } from '../engine';
import { samplePlayers } from '../samplePlayers';
import { parsePlayerList } from '../store';
import type { Store } from '../store';
import { useConfirm } from './ConfirmDialog';
import NumberField from './NumberField';

interface Props {
  store: Store;
  locked: boolean;
  onStart: () => void;
}

const SetupView = ({ store, locked, onStart }: Props) => {
  const { data, send } = store;
  const confirm = useConfirm();
  const { config, players, timer } = data;
  const [name, setName] = useState('');
  const [female, setFemale] = useState(false);
  const [bulk, setBulk] = useState('');
  const [showBulk, setShowBulk] = useState(false);

  const setConfig = (patch: Partial<Config>) => send({ type: 'setConfig', config: { ...config, ...patch } });
  const setPlayers = (next: Player[]) => send({ type: 'setPlayers', players: next });

  const check = validateSetup(config, players);
  const females = femaleCount(players);
  const femaleMin = resolvedFemaleMin(config, players);
  const bulkParsed = parsePlayerList(bulk);

  const addPlayer = () => {
    const parsed = parsePlayerList(name);
    if (parsed.length === 0) return;
    setPlayers([...players, ...parsed.map((p) => ({ id: newId('p'), name: p.name, isFemale: female || p.isFemale }))]);
    setName('');
    setFemale(false);
  };

  const addBulk = () => {
    setPlayers([...players, ...bulkParsed.map((p) => ({ id: newId('p'), ...p }))]);
    setBulk('');
    setShowBulk(false);
  };

  const moveInOrder = (index: number, by: number) => {
    const order = [...config.assignmentOrder];
    [order[index], order[index + by]] = [order[index + by], order[index]];
    setConfig({ assignmentOrder: order });
  };

  const captain = (teamId: string) => config.teams.find((t) => t.id === teamId)?.captain || 'Unnamed team';
  const tiers = sortedTiers(config);

  return (
    <section className="setup-section">
      {locked && (
        <div className="setup-info">
          The auction has started, so teams, players and rules are locked. The bid timer can still be changed. To
          edit the rest, discard the auction with the reset button in the header.
        </div>
      )}

      <div className="setup-card">
        <h2>Tournament rules</h2>
        <fieldset disabled={locked} className="plain-fieldset">
          <div className="field-grid">
            <label className="field field-wide">
              <span>Tournament name</span>
              <input
                type="text"
                className="field-input"
                value={config.title}
                onChange={(e) => setConfig({ title: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Budget per captain</span>
              <NumberField value={config.budget} step={1000} onChange={(budget) => setConfig({ budget })} />
            </label>
            <label className="field">
              <span>Players each captain buys</span>
              <NumberField value={config.squadSize} min={1} onChange={(squadSize) => setConfig({ squadSize })} />
            </label>
            <label className="field">
              <span>Base price</span>
              <NumberField value={config.basePrice} step={500} onChange={(basePrice) => setConfig({ basePrice })} />
            </label>
            <label className="field">
              <span>Bid cap</span>
              <NumberField value={config.bidCap} step={1000} onChange={(bidCap) => setConfig({ bidCap })} />
              <small>A raise beyond this voids the bidding; the player returns next round.</small>
            </label>
          </div>

          <h3 className="sub-heading">Bid increments</h3>
          <div className="tier-list">
            {tiers.map((tier, index) => (
              <div key={index} className="tier-row">
                <span>From</span>
                <NumberField
                  value={tier.from}
                  step={1000}
                  ariaLabel={`Increment ${index + 1} starts at`}
                  onChange={(from) =>
                    setConfig({ increments: tiers.map((t, i) => (i === index ? { ...t, from } : t)) })
                  }
                />
                <span>points, raise by</span>
                <NumberField
                  value={tier.step}
                  step={500}
                  min={1}
                  ariaLabel={`Increment ${index + 1} step`}
                  onChange={(step) =>
                    setConfig({ increments: tiers.map((t, i) => (i === index ? { ...t, step } : t)) })
                  }
                />
                <button
                  type="button"
                  className="remove-btn"
                  disabled={tiers.length <= 1}
                  onClick={() => setConfig({ increments: tiers.filter((_, i) => i !== index) })}
                  aria-label={`Remove increment ${index + 1}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                const last = tiers[tiers.length - 1];
                setConfig({
                  increments: [...tiers, { from: (last?.from ?? 0) + 10000, step: last?.step ?? 1000 }],
                });
              }}
            >
              <Plus size={14} /> Add increment
            </button>
          </div>

          <h3 className="sub-heading">Female players per team</h3>
          <label className="check-row">
            <input
              type="checkbox"
              checked={config.femaleMinPerTeam === null}
              onChange={(e) => setConfig({ femaleMinPerTeam: e.target.checked ? null : femaleMin })}
            />
            <span>
              Work it out from the entries: {females} female {females === 1 ? 'entry' : 'entries'} across{' '}
              {config.teams.length} teams means each team must have at least{' '}
              <strong>{autoFemaleMin(config, players)}</strong>
            </span>
          </label>
          {config.femaleMinPerTeam !== null && (
            <label className="field field-inline">
              <span>Minimum per team</span>
              <NumberField
                value={config.femaleMinPerTeam}
                onChange={(femaleMinPerTeam) => setConfig({ femaleMinPerTeam })}
              />
            </label>
          )}
        </fieldset>

        <h3 className="sub-heading">Bid timer</h3>
        <label className="check-row">
          <input
            type="checkbox"
            checked={timer.enabled}
            onChange={(e) => send({ type: 'setTimer', timer: { ...timer, enabled: e.target.checked } })}
          />
          <span>
            Use a bid timer. Each bid restarts the countdown; when it runs out the player is sold to the leading
            bidder, or passed to the next round if there are no bids. It can be paused, stopped or reset during
            bidding.
          </span>
        </label>
        {timer.enabled && (
          <label className="field field-inline">
            <span>Seconds per bid</span>
            <NumberField
              value={timer.seconds}
              min={5}
              step={5}
              onChange={(seconds) => send({ type: 'setTimer', timer: { ...timer, seconds: Math.max(5, seconds) } })}
            />
          </label>
        )}
      </div>

      <div className="setup-card">
        <h2>Teams</h2>
        <fieldset disabled={locked} className="plain-fieldset">
          <div className="team-columns">
            <div>
              <h3 className="sub-heading">Captains</h3>
              <div className="captain-order-list">
                {config.teams.map((team, index) => (
                  <div key={team.id} className="captain-order-item">
                    <input
                      type="color"
                      className="color-input"
                      value={teamColor(config, team.id)}
                      aria-label={`Colour for ${team.captain || `captain ${index + 1}`}`}
                      title="Team colour"
                      onChange={(e) =>
                        setConfig({
                          teams: config.teams.map((t) => (t.id === team.id ? { ...t, color: e.target.value } : t)),
                        })
                      }
                    />
                    <input
                      type="text"
                      className="field-input"
                      value={team.captain}
                      placeholder={`Captain ${index + 1}`}
                      aria-label={`Captain ${index + 1}`}
                      onChange={(e) =>
                        setConfig({
                          teams: config.teams.map((t) => (t.id === team.id ? { ...t, captain: e.target.value } : t)),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="remove-btn"
                      disabled={config.teams.length <= 2}
                      onClick={() => setConfig({ teams: config.teams.filter((t) => t.id !== team.id) })}
                      aria-label={`Remove ${team.captain || 'team'}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setConfig({ teams: [...config.teams, { id: newId('t'), captain: '', color: nextTeamColor(config) }] })}
              >
                <Plus size={14} /> Add team
              </button>
            </div>

            <div>
              <h3 className="sub-heading">Round 2 onward: captain rotation</h3>
              <p className="hint">
                From round 2 each player coming up is tied to the next captain in this order, going round in a
                circle. If nobody else bids, the player joins that captain at base price.
              </p>
              <div className="captain-order-list">
                {config.assignmentOrder.map((teamId, index) => (
                  <div key={teamId} className="captain-order-item">
                    <span className="order-number">{index + 1}</span>
                    <span className="captain-name">
                      <span className="team-dot" style={{ '--team': teamColor(config, teamId) } as React.CSSProperties} />
                      {captain(teamId)}
                    </span>
                    <button
                      type="button"
                      className="remove-btn"
                      disabled={index === 0}
                      onClick={() => moveInOrder(index, -1)}
                      aria-label={`Move ${captain(teamId)} up`}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="remove-btn"
                      disabled={index === config.assignmentOrder.length - 1}
                      onClick={() => moveInOrder(index, 1)}
                      aria-label={`Move ${captain(teamId)} down`}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setConfig({ assignmentOrder: shuffle(config.assignmentOrder) })}
              >
                <Shuffle size={14} /> Randomize order
              </button>
            </div>
          </div>
        </fieldset>
      </div>

      <div className="setup-card">
        <div className="card-heading">
          <h2>Players</h2>
          {players.length === 0 && !locked && (
            <button
              type="button"
              className="text-btn"
              onClick={() => setPlayers(samplePlayers(config))}
              title="Made-up names for a rehearsal, one per squad place"
            >
              <FlaskConical size={14} /> Load sample players
            </button>
          )}
          {players.length > 0 && !locked && (
            <button
              type="button"
              className="text-btn danger"
              onClick={async () => {
                const yes = await confirm({
                  title: 'Clear the player list?',
                  message: `All ${players.length} players are removed. Teams and rules are kept.`,
                  confirmLabel: 'Clear list',
                  danger: true,
                });
                if (yes) setPlayers([]);
              }}
            >
              <Trash2 size={14} /> Clear list
            </button>
          )}
        </div>
        <fieldset disabled={locked} className="plain-fieldset">
          {!showBulk ? (
            <div className="input-group">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
                placeholder="Player name, or several separated by commas"
                aria-label="Player name"
                className="player-input"
              />
              <label className="check-row compact">
                <input type="checkbox" checked={female} onChange={(e) => setFemale(e.target.checked)} />
                <span>Female</span>
              </label>
              <button type="button" onClick={addPlayer} className="btn btn-primary">
                <Plus size={18} /> Add
              </button>
              <button type="button" onClick={() => setShowBulk(true)} className="btn btn-outline">
                Bulk import
              </button>
            </div>
          ) : (
            <div className="bulk-input-group">
              <textarea
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
                placeholder={'One player per line, or separated by commas. Add (F) after a name for female players.\nExample:\nRohit Sharma\nPriya Singh (F)'}
                aria-label="Player list"
                className="bulk-input"
                rows={10}
              />
              <div className="bulk-actions">
                <button type="button" onClick={addBulk} className="btn btn-success" disabled={bulkParsed.length === 0}>
                  <Plus size={18} /> Add {bulkParsed.length} players
                </button>
                <button type="button" onClick={() => setShowBulk(false)} className="btn btn-outline">
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="players-list">
            {players.map((player) => (
              <div key={player.id} className={`player-tag ${player.isFemale ? 'female' : ''}`}>
                <button
                  type="button"
                  className="tag-name"
                  onClick={() =>
                    setPlayers(players.map((p) => (p.id === player.id ? { ...p, isFemale: !p.isFemale } : p)))
                  }
                  title={player.isFemale ? 'Click to unmark as female' : 'Click to mark as female'}
                >
                  {player.name} {player.isFemale && '👩'}
                </button>
                <button
                  type="button"
                  onClick={() => setPlayers(players.filter((p) => p.id !== player.id))}
                  className="remove-btn"
                  aria-label={`Remove ${player.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          {players.length > 0 && !locked && (
            <p className="hint">Click a name to mark or unmark a female player.</p>
          )}
        </fieldset>

        <div className="stats-grid">
          <div className="stat">
            <div className="stat-value">{players.length}</div>
            <div className="stat-label">Players</div>
          </div>
          <div className="stat">
            <div className="stat-value">{config.teams.length * config.squadSize}</div>
            <div className="stat-label">Squad places</div>
          </div>
          <div className="stat">
            <div className="stat-value">{females}</div>
            <div className="stat-label">Female entries</div>
          </div>
          <div className="stat">
            <div className="stat-value">{config.teams.length}</div>
            <div className="stat-label">Teams</div>
          </div>
        </div>

        <div className="auction-rules">
          <h3>Auction format</h3>
          <ul>
            <li>
              {config.teams.length} captains with {config.budget.toLocaleString()} points each, buying{' '}
              {config.squadSize} players
            </li>
            <li>
              Bidding opens at {config.basePrice.toLocaleString()} and can go up to {config.bidCap.toLocaleString()};
              a raise beyond that sends the player to the next round
            </li>
            <li>
              Raises:{' '}
              {tiers.map((t) => `+${t.step.toLocaleString()} from ${t.from.toLocaleString()}`).join(', ')}
            </li>
            <li>
              {femaleMin > 0
                ? `Every team must have at least ${femaleMin} female player${femaleMin === 1 ? '' : 's'}`
                : 'No minimum number of female players per team'}
            </li>
            <li>Round 1 is open bidding; from round 2 every player is tied to a captain and joins a team</li>
            <li>{timer.enabled ? `${timer.seconds}s timer after each bid` : 'No bid timer'}</li>
          </ul>
        </div>

        {!locked && (
          <>
            {check.errors.length > 0 && (
              <ul className="check-list check-errors">
                {check.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            {check.warnings.length > 0 && (
              <ul className="check-list check-warnings">
                {check.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            <button onClick={onStart} className="btn btn-success btn-lg" disabled={check.errors.length > 0}>
              Start auction
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default SetupView;
