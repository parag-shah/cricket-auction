import { useEffect, useRef, useState } from 'react';
import { Download, RotateCw, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { shuffle } from './engine';
import { downloadExcel } from './excel';
import { playCue } from './sound';
import { buildExport, parseImport, useStore } from './store';
import CompleteDialog from './components/CompleteDialog';
import CorrectSaleDialog from './components/CorrectSaleDialog';
import { useConfirm } from './components/ConfirmDialog';
import SetupView from './components/SetupView';
import AuctionView from './components/AuctionView';
import ResultsView from './components/ResultsView';

type View = 'setup' | 'auction' | 'results';

const App = () => {
  const store = useStore();
  const confirm = useConfirm();
  const [completing, setCompleting] = useState(false);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const { data, tournament, state, send } = store;
  const started = state.status !== 'setup';

  const [view, setView] = useState<View>(() =>
    state.status === 'setup' ? 'setup' : state.status === 'complete' ? 'results' : 'auction',
  );
  // an auction restored from storage must not have its timer start on its own
  const restoredInProgress = useRef(started).current;

  useEffect(() => {
    document.title = data.config.title || 'Cricket Auction';
  }, [data.config.title]);

  const previousStatus = useRef(state.status);
  useEffect(() => {
    if (previousStatus.current !== state.status) {
      if (state.status === 'complete') setView('results');
      if (state.status === 'setup') setView('setup');
      if (previousStatus.current === 'setup') setView('auction');
      previousStatus.current = state.status;
    }
  }, [state.status]);

  const startAuction = () => send({ type: 'act', action: { type: 'START', order: shuffle(data.players.map((p) => p.id)) } });
  const startNextRound = () => {
    send({ type: 'act', action: { type: 'NEXT_ROUND', order: shuffle(state.unsold) } });
    setView('auction');
  };

  // both report whether the download was handed to the browser
  const exportData = async (): Promise<boolean> => {
    try {
      const blob = new Blob([JSON.stringify(buildExport(data, tournament, state), null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `cricket-auction-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      return true;
    } catch {
      send({ type: 'notify', tone: 'error', text: 'The backup file could not be created.' });
      return false;
    }
  };

  const exportExcel = (): Promise<boolean> =>
    downloadExcel(tournament, state, `cricket-auction-${new Date().toISOString().slice(0, 10)}.xlsx`).then(
      () => true,
      () => {
        send({ type: 'notify', tone: 'error', text: 'The Excel file could not be created.' });
        return false;
      },
    );

  const importData = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    if (
      started &&
      !(await confirm({
        title: 'Replace the auction in progress?',
        message: `Importing "${file.name}" replaces everything on screen, including all bids and sales so far.`,
        confirmLabel: 'Import and replace',
        danger: true,
      }))
    ) {
      return;
    }
    const result = parseImport(await file.text());
    if ('error' in result) {
      send({ type: 'notify', tone: 'error', text: result.error });
    } else {
      send({ type: 'load', saved: result.saved, message: result.message });
    }
  };

  const discardAuction = async () => {
    const yes = await confirm({
      title: 'Discard the auction?',
      message: 'All bids and sales are removed and you go back to setup. Players and settings are kept.',
      confirmLabel: 'Discard auction',
      danger: true,
    });
    if (yes) send({ type: 'discardAuction' });
  };

  return (
    <div className="auction-container">
      <header className="auction-header">
        <h1>🏏 {data.config.title || 'Cricket Auction'}</h1>
        <div className="header-actions">
          <button onClick={() => setView('setup')} className={`tab-btn ${view === 'setup' ? 'active' : ''}`}>
            Setup
          </button>
          <button
            onClick={() => setView('auction')}
            className={`tab-btn ${view === 'auction' ? 'active' : ''}`}
            disabled={!started}
            title={started ? '' : 'Start the auction from Setup'}
          >
            Auction
          </button>
          <button
            onClick={() => setView('results')}
            className={`tab-btn ${view === 'results' ? 'active' : ''}`}
            disabled={!started}
            title={started ? '' : 'Start the auction from Setup'}
          >
            Results
          </button>
          <button
            onClick={() => {
              if (!data.sound) playCue('next'); // a sample, and it wakes the browser's audio
              send({ type: 'setSound', sound: !data.sound });
            }}
            className="icon-btn"
            title={data.sound ? 'Sound cues are on' : 'Sound cues are off'}
            aria-label={data.sound ? 'Turn sound cues off' : 'Turn sound cues on'}
            aria-pressed={data.sound}
          >
            {data.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button onClick={exportData} className="icon-btn" title="Save backup file (restores the whole auction with Import)" aria-label="Export backup">
            <Download size={18} />
          </button>
          <label className="icon-btn" title="Restore from a backup file">
            <Upload size={18} />
            <input type="file" accept=".json,application/json" onChange={importData} hidden aria-label="Import backup" />
          </label>
          <button
            onClick={discardAuction}
            className="icon-btn danger"
            disabled={!started}
            title="Discard auction and return to setup"
            aria-label="Discard auction"
          >
            <RotateCw size={18} />
          </button>
        </div>
      </header>

      {data.notice && (
        <div className={`notice notice-${data.notice.tone}`} role="status">
          <span>{data.notice.text}</span>
          <button onClick={() => send({ type: 'dismissNotice' })} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {view === 'setup' && <SetupView store={store} locked={started} onStart={startAuction} />}
      {view === 'auction' && started && (
        <AuctionView
          store={store}
          startTimerPaused={restoredInProgress}
          onNextRound={startNextRound}
          onShowResults={() => setView('results')}
          onCorrect={setCorrecting}
        />
      )}
      {view === 'results' && started && (
        <ResultsView
          store={store}
          onExport={exportData}
          onExportExcel={exportExcel}
          onNextRound={startNextRound}
          onComplete={() => setCompleting(true)}
          onCorrect={setCorrecting}
        />
      )}
      {correcting && (
        <CorrectSaleDialog
          tournament={tournament}
          state={state}
          playerId={correcting}
          onCancel={() => setCorrecting(null)}
          onApply={(action) => {
            setCorrecting(null);
            send({ type: 'act', action });
          }}
        />
      )}
      {completing && (
        <CompleteDialog
          tournament={tournament}
          state={state}
          onExportExcel={exportExcel}
          onSaveBackup={exportData}
          onCancel={() => setCompleting(false)}
          onComplete={(keepSetup) => {
            setCompleting(false);
            send({ type: 'completeAuction', keepSetup });
          }}
        />
      )}
    </div>
  );
};

export default App;
