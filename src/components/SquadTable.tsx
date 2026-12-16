import { teamColor } from '../engine';
import type { AuctionState, Tournament } from '../engine';

interface Props {
  tournament: Tournament;
  state: AuctionState;
}

const SquadTable = ({ tournament, state }: Props) => {
  const { teams, squadSize } = tournament.config;
  const player = (id: string) => tournament.players.find((p) => p.id === id);

  return (
    <div className="results-table-wrapper">
      <table className="results-table-simple">
        <thead>
          <tr>
            <th>Sr. No</th>
            {teams.map((team) => (
              <th
                key={team.id}
                className="team-col"
                style={{ '--team': teamColor(tournament.config, team.id) } as React.CSSProperties}
              >
                {team.captain}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: squadSize }).map((_, row) => (
            <tr key={row}>
              <td className="serial-number">{row + 1}</td>
              {teams.map((team) => {
                const purchase = state.teams[team.id]?.purchases[row];
                const p = purchase && player(purchase.playerId);
                return (
                  <td key={team.id} className="player-cell">
                    {p && (
                      <>
                        {p.name} {p.isFemale && '👩'}
                        <span className="cell-price">{purchase.price.toLocaleString()}</span>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default SquadTable;
