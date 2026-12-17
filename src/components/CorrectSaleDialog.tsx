import { useEffect, useRef, useState } from 'react';
import { apply, captainName } from '../engine';
import type { Action, AuctionState, Tournament } from '../engine';
import NumberField from './NumberField';

interface Props {
  tournament: Tournament;
  state: AuctionState;
  playerId: string;
  onCancel: () => void;
  /** Called with a correction the rules have already accepted. */
  onApply: (action: Action) => void;
}

const CorrectSaleDialog = ({ tournament, state, playerId, onCancel, onApply }: Props) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const { config, players } = tournament;
  const ownerId = Object.keys(state.teams).find((id) => state.teams[id].purchases.some((p) => p.playerId === playerId));
  const purchase = ownerId ? state.teams[ownerId].purchases.find((p) => p.playerId === playerId) : undefined;
  const player = players.find((p) => p.id === playerId);

  const [teamId, setTeamId] = useState(ownerId ?? '');
  const [price, setPrice] = useState(purchase?.price ?? config.basePrice);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
  }, []);

  if (!ownerId || !purchase || !player) return null;

  // the engine decides; a refused correction shows its reason and changes nothing
  const submit = (to: { teamId: string; price: number } | null) => {
    const action: Action = { type: 'CORRECT', playerId, to };
    const result = apply(tournament, state, action);
    if (result.ok) onApply(action);
    else setError(result.error);
  };

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog wide"
      aria-labelledby="correct-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === dialog.current && onCancel()}
    >
      <form
        className="confirm-body"
        onSubmit={(e) => {
          e.preventDefault();
          submit({ teamId, price });
        }}
      >
        <h3 id="correct-title">
          Correct the sale of {player.name} {player.isFemale && '👩'}
        </h3>
        <p>
          Sold to <strong>{captainName(tournament, ownerId)}</strong> for{' '}
          <strong>{purchase.price.toLocaleString()}</strong> points in round {purchase.round}. Budgets are adjusted
          to match the correction, and it can be undone like any other action.
        </p>

        <div className="correct-fields">
          <label className="field">
            <span>Team</span>
            <select className="field-input" value={teamId} onChange={(e) => {
                setTeamId(e.target.value);
                setError(null);
              }}>
              {config.teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.captain}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Price</span>
            <NumberField
              value={price}
              step={1000}
              min={config.basePrice}
              onChange={(value) => {
                setPrice(value);
                setError(null);
              }}
            />
          </label>
        </div>

        {error && (
          <p className="complete-status danger" role="alert">
            {error}
          </p>
        )}

        <div className="confirm-actions">
          <button type="button" className="text-btn danger correct-release" onClick={() => submit(null)}>
            Take back for the next round
          </button>
          <button type="button" className="btn btn-outline" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save correction
          </button>
        </div>
      </form>
    </dialog>
  );
};

export default CorrectSaleDialog;
