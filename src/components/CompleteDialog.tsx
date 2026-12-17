import { useEffect, useRef, useState } from 'react';
import { Check, Download, FileSpreadsheet } from 'lucide-react';
import type { AuctionState, Tournament } from '../engine';

interface Props {
  tournament: Tournament;
  state: AuctionState;
  /** Each returns once its download has been handed to the browser. */
  onExportExcel: () => Promise<boolean>;
  onSaveBackup: () => Promise<boolean>;
  onCancel: () => void;
  onComplete: (keepSetup: boolean) => void;
}

/** What is still open, so the operator knows what completing now would leave behind. */
export const pendingSummary = (tournament: Tournament, state: AuctionState) => {
  const total = tournament.players.length;
  const placed = Object.values(state.teams).reduce((n, team) => n + team.purchases.length, 0);
  const notYetUp = state.queue.length + (state.lot ? 1 : 0);
  const waiting = state.unsold.length;
  const finished = state.status === 'complete';
  return { total, placed, notYetUp, waiting, finished, withoutTeam: total - placed };
};

const CompleteDialog = ({ tournament, state, onExportExcel, onSaveBackup, onCancel, onComplete }: Props) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [excelDone, setExcelDone] = useState(false);
  const [backupDone, setBackupDone] = useState(false);
  const [keepSetup, setKeepSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const s = pendingSummary(tournament, state);
  const plural = (n: number) => `${n} player${n === 1 ? '' : 's'}`;

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
  }, []);

  const complete = async () => {
    setBusy(true);
    // the wipe cannot be undone, so a backup is always saved first
    const saved = backupDone || (await onSaveBackup());
    setBusy(false);
    if (saved) onComplete(keepSetup);
  };

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog wide"
      aria-labelledby="complete-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === dialog.current && onCancel()}
    >
      <div className="confirm-body">
        <h3 id="complete-title">Complete the auction?</h3>

        {s.finished && s.withoutTeam === 0 && (
          <p className="complete-status ok">
            All {plural(s.total)} have a team across {tournament.config.teams.length} teams.
          </p>
        )}
        {s.finished && s.withoutTeam > 0 && (
          <p className="complete-status warn">
            {s.placed} of {plural(s.total)} have a team. {plural(s.withoutTeam)} could not be placed because no team
            has a place and budget left.
          </p>
        )}
        {!s.finished && (
          <div className="complete-status danger">
            <strong>The auction is not finished.</strong> {plural(s.withoutTeam)} of {s.total} still{' '}
            {s.withoutTeam === 1 ? 'has' : 'have'} no team:
            <ul>
              {s.notYetUp > 0 && (
                <li>
                  {plural(s.notYetUp)} still to come up in round {state.round}
                  {state.lot?.bidderId ? ', including one with a bid standing' : ''}
                </li>
              )}
              {s.waiting > 0 && <li>{plural(s.waiting)} waiting for the next round</li>}
            </ul>
            Completing now leaves them without a team.
          </div>
        )}

        <p>
          Completing wipes the players, squads and results from this browser and returns to Setup. This cannot be
          undone, so a backup file is saved before anything is removed.
        </p>

        <div className="complete-downloads">
          <button
            type="button"
            className="btn btn-outline"
            onClick={async () => setExcelDone(await onExportExcel())}
          >
            {excelDone ? <Check size={16} /> : <FileSpreadsheet size={16} />}
            {excelDone ? 'Excel downloaded' : 'Download Excel results'}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={async () => setBackupDone(await onSaveBackup())}
          >
            {backupDone ? <Check size={16} /> : <Download size={16} />}
            {backupDone ? 'Backup saved' : 'Save backup file now'}
          </button>
        </div>

        <label className="check-row">
          <input type="checkbox" checked={keepSetup} onChange={(e) => setKeepSetup(e.target.checked)} />
          <span>Keep teams and rules for next time (only players and results are wiped)</span>
        </label>

        <div className="confirm-actions">
          <button type="button" className="btn btn-outline" onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={complete} disabled={busy}>
            {backupDone ? 'Complete and wipe' : 'Save backup, complete and wipe'}
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default CompleteDialog;
