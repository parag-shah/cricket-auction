import { CircleCheck, Download, FileSpreadsheet, Pencil } from 'lucide-react';
import { femaleCount, femalesOwned, teamColor } from '../engine';
import type { Store } from '../store';
import SquadTable from './SquadTable';

interface Props {
  store: Store;
  onExport: () => void;
  onExportExcel: () => void;
  onNextRound: () => void;
  onComplete: () => void;
  onCorrect: (playerId: string) => void;
}

const ResultsView = ({ store, onExport, onExportExcel, onNextRound, onComplete, onCorrect }: Props) => {
  const { tournament, state } = store;
  const { config, players } = tournament;
  const player = (id: string) => players.find((p) => p.id === id);
  const hasFemaleEntries = femaleCount(players) > 0;

  return (
    <section className="results-section">
      <h2>
        {state.status === 'complete' ? 'Final results' : `Results so far (round ${state.round})`}
      </h2>

      <div className="results-grid">
        {config.teams.map((team) => {
          const teamState = state.teams[team.id] ?? { purchases: [], spent: 0 };
          const females = femalesOwned(tournament, state, team.id);
          return (
            <div
              key={team.id}
              className="result-card"
              style={{ '--team': teamColor(config, team.id) } as React.CSSProperties}
            >
              <h3>{team.captain}</h3>
              <div className="result-stats">
                <div className="result-stat">
                  <span className="label">Budget used</span>
                  <span className="value">
                    {teamState.spent.toLocaleString()} / {config.budget.toLocaleString()}
                  </span>
                </div>
                <div className="result-stat">
                  <span className="label">Remaining</span>
                  <span className="value">{(config.budget - teamState.spent).toLocaleString()}</span>
                </div>
                <div className="result-stat">
                  <span className="label">Squad</span>
                  <span className="value">
                    {teamState.purchases.length} / {config.squadSize} players
                  </span>
                </div>
                {hasFemaleEntries && (
                  <div className="result-stat">
                    <span className="label">Female players</span>
                    <span className="value">
                      {females}
                    </span>
                  </div>
                )}
              </div>

              <div className="result-players">
                {teamState.purchases.map((purchase) => {
                  const p = player(purchase.playerId);
                  return (
                    <div key={purchase.playerId} className={`result-player ${p?.isFemale ? 'female' : ''}`}>
                      <span>
                        {p?.name} {p?.isFemale && '👩'}
                      </span>
                      <span className="price">
                        {purchase.price.toLocaleString()} pts · R{purchase.round}
                        <button
                          type="button"
                          className="row-edit"
                          onClick={() => onCorrect(purchase.playerId)}
                          aria-label={`Correct the sale of ${p?.name}`}
                          title="Correct this sale"
                        >
                          <Pencil size={13} />
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="results-table-section">
        <h3>Squad summary</h3>
        <SquadTable tournament={tournament} state={state} />
      </div>

      {state.unsold.length > 0 && (
        <div className="unsold-final">
          <h3>
            {state.status === 'complete' ? 'Without a team' : 'Waiting for next round'} ({state.unsold.length})
          </h3>
          <div className="unsold-grid">
            {state.unsold.map((id) => {
              const p = player(id);
              return (
                <span key={id} className={`unsold-tag ${p?.isFemale ? 'female' : ''}`}>
                  {p?.name}
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="action-buttons-end">
        <button onClick={onExportExcel} className="btn btn-primary">
          <FileSpreadsheet size={18} /> Export to Excel
        </button>
        <button onClick={onExport} className="btn btn-outline">
          <Download size={18} /> Save backup file
        </button>
        {state.status === 'roundEnd' && (
          <button onClick={onNextRound} className="btn btn-outline">
            Start round {state.round + 1}
          </button>
        )}
        <button onClick={onComplete} className="btn btn-success complete-btn">
          <CircleCheck size={18} /> Complete auction
        </button>
      </div>
    </section>
  );
};

export default ResultsView;
