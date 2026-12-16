import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronDown, Download, Upload, Plus, Trash2, RotateCw, RotateCcw, Pause, Play, Square } from 'lucide-react';
import './CricketAuction.css';

const CAPTAINS = [
  'Vijay Delvadiya',
  'Bhagirath Chavda',
  'Gaurav Patel',
  'Pratik Jain',
];

const INITIAL_BUDGET = 100000;
const BASE_PRICE = 5000;
const MAX_PRICE = 30000;
const TEAM_SIZE = 8;
const BID_TIMER_SECONDS = 30;

type View = 'setup' | 'auction' | 'results';
type TimerStatus = 'running' | 'paused' | 'stopped';

interface Player {
  id: number;
  name: string;
  isFemale: boolean;
}

interface TeamPlayer extends Player {
  soldPrice: number;
}

interface Team {
  players: TeamPlayer[];
  budget: number;
  hasFemaleMember: boolean;
}

type Teams = Record<string, Team>;

interface SoldPlayer {
  player: Player;
  captain: string;
  price: number;
}

interface BidHistoryEntry {
  bid: number;
  bidder: string;
}

const getBidIncrement = (currentBid: number): number => {
  if (currentBid >= 30000) return 3000;
  if (currentBid >= 20000) return 2000;
  return 1000;
};

const CricketAuction = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [playerInput, setPlayerInput] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [showBulkInput, setShowBulkInput] = useState(false);
  const [auctionPool, setAuctionPool] = useState<Player[]>([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState<number | null>(null);
  const [currentBid, setCurrentBid] = useState(BASE_PRICE);
  const [currentBidder, setCurrentBidder] = useState('');
  const [, setBids] = useState<Record<string, number>>({});
  const [teams, setTeams] = useState<Teams>({});
  const [unsoldPlayers, setUnsoldPlayers] = useState<Player[]>([]);
  const [soldPlayers, setSoldPlayers] = useState<SoldPlayer[]>([]);
  const [view, setView] = useState<View>('setup');
  const [showAuctionDetails, setShowAuctionDetails] = useState(true);
  const [round, setRound] = useState(1);
  const [captainOrder, setCaptainOrder] = useState([...CAPTAINS]);
  const [nextAutoBidCaptainIndex, setNextAutoBidCaptainIndex] = useState(0);
  const [showCaptainOrderSetup, setShowCaptainOrderSetup] = useState(true);
  const [bidHistory, setBidHistory] = useState<BidHistoryEntry[]>([]);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [auctionTimer, setAuctionTimer] = useState(BID_TIMER_SECONDS);
  const [timerStatus, setTimerStatus] = useState<TimerStatus>('running');
  const timerPlayerKeyRef = useRef<string | null>(null);

  // Initialize teams and budgets
  useEffect(() => {
    const initialTeams: Teams = {};
    CAPTAINS.forEach((captain) => {
      initialTeams[captain] = {
        players: [],
        budget: INITIAL_BUDGET,
        hasFemaleMember: false,
      };
    });
    setTeams(initialTeams);
  }, []);

  // Load data from localStorage (including active auction state)
  useEffect(() => {
    const saved = localStorage.getItem('cricketAuctionData');
    if (saved) {
      try {
        const data = JSON.parse(saved);
        setPlayers(data.players || []);

        // Filter out sold players from auction pool
        const soldPlayerIds = new Set((data.soldPlayers || []).map((sp: SoldPlayer) => sp.player.id));
        const filteredAuctionPool = (data.auctionPool || []).filter((p: Player) => !soldPlayerIds.has(p.id));
        setAuctionPool(filteredAuctionPool);

        setTeams(data.teams || {});
        setSoldPlayers(data.soldPlayers || []);
        setUnsoldPlayers(data.unsoldPlayers || []);
        setRound(data.round || 1);
        setView(data.view || 'setup');
        setCurrentPlayerIndex(data.currentPlayerIndex !== undefined ? data.currentPlayerIndex : null);
        setCurrentBid(data.currentBid !== undefined ? data.currentBid : BASE_PRICE);
        setCurrentBidder(data.currentBidder || '');
        setBidHistory(data.bidHistory || []);
        if (data.captainOrder && data.captainOrder.length === CAPTAINS.length) {
          setCaptainOrder(data.captainOrder);
        }
        if (data.nextAutoBidCaptainIndex !== undefined) {
          setNextAutoBidCaptainIndex(data.nextAutoBidCaptainIndex);
        }
        setTimerEnabled(Boolean(data.timerEnabled));
      } catch (e) {
        console.error('Failed to load data', e);
      }
    }
  }, []);

  // Save data to localStorage (including active auction state)
  const saveData = useCallback(() => {
    const dataToSave = {
      players,
      auctionPool,
      teams,
      soldPlayers,
      unsoldPlayers,
      round,
      view,
      currentPlayerIndex,
      currentBid,
      currentBidder,
      bidHistory,
      captainOrder,
      nextAutoBidCaptainIndex,
      timerEnabled,
    };
    localStorage.setItem('cricketAuctionData', JSON.stringify(dataToSave));
  }, [players, auctionPool, teams, soldPlayers, unsoldPlayers, round, view, currentPlayerIndex, currentBid, currentBidder, bidHistory, captainOrder, nextAutoBidCaptainIndex, timerEnabled]);

  useEffect(() => {
    if (view === 'auction' || view === 'results') {
      saveData();
    }
  }, [view, teams, soldPlayers, unsoldPlayers, auctionPool, round, currentBid, currentBidder, bidHistory, currentPlayerIndex, saveData]);

  // Optional bid timer. A new player restarts it; every bid (or undo) gives a
  // fresh 30 seconds. Pause is kept across bids, Stop lasts for the current player.
  const currentPlayer = currentPlayerIndex === null ? undefined : auctionPool[currentPlayerIndex];
  const currentPlayerId = currentPlayer?.id;
  const timerPlayerKey = `${round}:${currentPlayerId}`;

  useEffect(() => {
    setAuctionTimer(BID_TIMER_SECONDS);
    if (timerPlayerKeyRef.current !== timerPlayerKey) {
      timerPlayerKeyRef.current = timerPlayerKey;
      setTimerStatus('running');
    }
  }, [timerPlayerKey, currentBid, currentBidder]);

  const timerActive =
    timerEnabled && view === 'auction' && currentPlayerId !== undefined && timerStatus === 'running';

  useEffect(() => {
    if (!timerActive) return;
    const interval = setInterval(() => {
      setAuctionTimer((prev) => Math.max(prev - 1, 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [timerActive]);

  // Time's up: sell to the leading bidder, or mark unsold if nobody bid
  useEffect(() => {
    if (!timerActive || auctionTimer > 0) return;
    if (currentBidder) {
      sellPlayer();
    } else {
      declareUnsold();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerActive, auctionTimer]);

  const toggleTimerEnabled = () => {
    setAuctionTimer(BID_TIMER_SECONDS);
    setTimerStatus('running');
    setTimerEnabled(!timerEnabled);
  };

  const resetTimer = () => setAuctionTimer(BID_TIMER_SECONDS);

  const stopTimer = () => {
    setTimerStatus('stopped');
    setAuctionTimer(BID_TIMER_SECONDS);
  };

  const addPlayer = () => {
    if (!playerInput.trim()) return;
    const newPlayer: Player = {
      id: Date.now(),
      name: playerInput.trim(),
      isFemale: playerInput.includes('👩') || playerInput.includes('(F)'),
    };
    setPlayers([...players, newPlayer]);
    setPlayerInput('');
  };

  const addBulkPlayers = () => {
    if (!bulkInput.trim()) return;
    const lines = bulkInput.split('\n');
    const newPlayers: Player[] = [];

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (trimmed) {
        newPlayers.push({
          id: Date.now() + Math.random(),
          name: trimmed,
          isFemale: trimmed.includes('👩') || trimmed.includes('(F)'),
        });
      }
    });

    setPlayers([...players, ...newPlayers]);
    setBulkInput('');
    setShowBulkInput(false);
  };

  const removePlayer = (id: number) => {
    setPlayers(players.filter((p) => p.id !== id));
  };

  const startAuction = () => {
    setAuctionPool([...players].sort(() => Math.random() - 0.5));
    setCurrentPlayerIndex(0);
    setCurrentBid(BASE_PRICE);
    setCurrentBidder('');
    setBids({});
    setView('auction');
  };

  const pickRandomPlayer = () => {
    if (auctionPool.length === 0) {
      alert('No players available in auction pool');
      return;
    }
    const randomIndex = Math.floor(Math.random() * auctionPool.length);
    setCurrentPlayerIndex(randomIndex);
    setCurrentBid(BASE_PRICE);
    setCurrentBidder('');
  };

  const placeBid = (captain: string) => {
    const nextBid = currentBid + getBidIncrement(currentBid);
    const playersNeeded = TEAM_SIZE - 1 - teams[captain].players.length; // -1 for captain
    const minBudgetNeeded = Math.max(0, (playersNeeded - 1) * BASE_PRICE); // Allow 1 more player at base price
    const availableBudget = teams[captain].budget - minBudgetNeeded;

    if (availableBudget < nextBid) {
      alert(
        `${captain} cannot bid. Need to reserve ${minBudgetNeeded.toLocaleString()} points ` +
        `for remaining ${playersNeeded} players at minimum ${BASE_PRICE.toLocaleString()} each.`
      );
      return;
    }

    // Save current state to bid history before updating
    setBidHistory([...bidHistory, { bid: currentBid, bidder: currentBidder }]);

    setCurrentBidder(captain);
    if (nextBid > MAX_PRICE) {
      // Player unsold
      declareUnsold();
      return;
    }
    setCurrentBid(nextBid);
  };

  const unbid = () => {
    if (bidHistory.length === 0) {
      alert('No bids to undo');
      return;
    }
    const previousBidState = bidHistory[bidHistory.length - 1];
    setBidHistory(bidHistory.slice(0, -1));
    setCurrentBid(previousBidState.bid);
    setCurrentBidder(previousBidState.bidder);
  };

  const declareUnsold = () => {
    if (currentPlayerIndex === null || currentPlayerIndex === undefined) {
      alert('No player selected');
      return;
    }

    const player = auctionPool[currentPlayerIndex];
    if (!player) {
      alert('Player not found');
      return;
    }

    setUnsoldPlayers([...unsoldPlayers, player]);

    const newPool = auctionPool.filter((_, i) => i !== currentPlayerIndex);
    setAuctionPool(newPool);

    if (newPool.length > 0) {
      setCurrentPlayerIndex(0);
      setCurrentBid(BASE_PRICE);
      setCurrentBidder('');
      setBidHistory([]);
    } else {
      setView('results');
    }
  };

  const sellPlayer = () => {
    if (!currentBidder) {
      alert('No bidder selected');
      return;
    }

    if (currentPlayerIndex === null || currentPlayerIndex === undefined) {
      alert('No player selected');
      return;
    }

    const player = auctionPool[currentPlayerIndex];
    if (!player) {
      alert('Player not found in auction pool');
      return;
    }

    const newTeams = { ...teams };
    const finalBid = currentBid;

    newTeams[currentBidder].players.push({
      ...player,
      soldPrice: finalBid,
    });
    newTeams[currentBidder].budget -= finalBid;

    if (player.isFemale) {
      newTeams[currentBidder].hasFemaleMember = true;
    }

    setTeams(newTeams);
    setSoldPlayers([...soldPlayers, { player, captain: currentBidder, price: finalBid }]);

    // Check if team is complete
    if (newTeams[currentBidder].players.length >= 7) {
      alert(`${currentBidder}'s squad is complete!`);
    }

    const newPool = auctionPool.filter((_, i) => i !== currentPlayerIndex);
    setAuctionPool(newPool);

    if (newPool.length > 0) {
      setCurrentPlayerIndex(0);
      setCurrentBid(BASE_PRICE);
      setCurrentBidder('');
      setBidHistory([]);
    } else {
      setView('results');
    }
  };

  const randomizeCaptainOrder = () => {
    const shuffled = [...captainOrder].sort(() => Math.random() - 0.5);
    setCaptainOrder(shuffled);
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const autoAssignInitialBid = (poolLength: number) => {
    if (round <= 1 || poolLength === 0) return;

    const autoBidCaptain = captainOrder[nextAutoBidCaptainIndex % CAPTAINS.length];
    const nextIndex = (nextAutoBidCaptainIndex + 1) % CAPTAINS.length;

    setCurrentBidder(autoBidCaptain);
    setCurrentBid(BASE_PRICE);
    setNextAutoBidCaptainIndex(nextIndex);
  };

  const startNextRound = () => {
    if (unsoldPlayers.length === 0) {
      alert('No unsold players for next round');
      return;
    }
    const shuffledPlayers = unsoldPlayers.sort(() => Math.random() - 0.5);
    setAuctionPool(shuffledPlayers);
    setUnsoldPlayers([]);
    setCurrentPlayerIndex(0);
    setCurrentBid(BASE_PRICE);
    setCurrentBidder('');
    setBidHistory([]);
    setRound(round + 1);
    setView('auction');
  };

  const exportData = () => {
    const dataToExport = {
      round,
      teams,
      soldPlayers,
      unsoldPlayers,
      exportedAt: new Date().toISOString(),
    };
    const element = document.createElement('a');
    element.href = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(dataToExport, null, 2));
    element.download = `cricket-auction-${new Date().toISOString().slice(0, 10)}.json`;
    element.click();
  };

  const resetAuction = () => {
    if (window.confirm('Reset auction? This will clear all data.')) {
      setPlayers([]);
      setAuctionPool([]);
      setCurrentPlayerIndex(null);
      setCurrentBid(BASE_PRICE);
      setCurrentBidder('');
      setBids({});
      setSoldPlayers([]);
      setUnsoldPlayers([]);
      setRound(1);
      const initialTeams: Teams = {};
      CAPTAINS.forEach((captain) => {
        initialTeams[captain] = {
          players: [],
          budget: INITIAL_BUDGET,
          hasFemaleMember: false,
        };
      });
      setTeams(initialTeams);
      setView('setup');
      localStorage.removeItem('cricketAuctionData');
    }
  };

  const importData = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(String(e.target?.result));
        setTeams(data.teams || {});
        setSoldPlayers(data.soldPlayers || []);
        setUnsoldPlayers(data.unsoldPlayers || []);
        setRound(data.round || 1);
        alert('Data imported successfully');
      } catch (err) {
        alert('Failed to import data');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="auction-container">
      <header className="auction-header">
        <h1>🏏 UST Premier League</h1>
        <div className="header-actions">
          <button
            onClick={() => setView('setup')}
            className={`tab-btn ${view === 'setup' ? 'active' : ''}`}
            disabled={view === 'auction' && auctionPool.length > 0}
            title={view === 'auction' && auctionPool.length > 0 ? 'Finish auction first' : ''}
          >
            Setup
          </button>
          <button onClick={() => setView('auction')} className={`tab-btn ${view === 'auction' ? 'active' : ''}`} disabled={players.length < 28}>
            Auction
          </button>
          <button
            onClick={() => setView('results')}
            className={`tab-btn ${view === 'results' ? 'active' : ''}`}
            disabled={view === 'auction' && auctionPool.length > 0}
            title={view === 'auction' && auctionPool.length > 0 ? 'Finish auction first' : ''}
          >
            Results
          </button>
          <button onClick={exportData} className="icon-btn" title="Export Data">
            <Download size={18} />
          </button>
          <label className="icon-btn" title="Import Data">
            <Upload size={18} />
            <input type="file" accept=".json" onChange={importData} style={{ display: 'none' }} />
          </label>
          <button onClick={resetAuction} className="icon-btn danger" title="Reset">
            <RotateCw size={18} />
          </button>
        </div>
      </header>

      {view === 'setup' && (
        <section className="setup-section">
          {showCaptainOrderSetup && (
            <div className="setup-card">
              <h2>Captain Bidding Order (for Round 2+)</h2>
              <p className="setup-info">
                Set the order in which captains will get the initial bid on unsold players in subsequent rounds.
                Drag to reorder or adjust as needed.
              </p>
              <div className="captain-order-list">
                {captainOrder.map((captain, index) => (
                  <div key={captain} className="captain-order-item">
                    <span className="order-number">{index + 1}</span>
                    <span className="captain-name">{captain}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                <button
                  onClick={randomizeCaptainOrder}
                  className="btn btn-outline"
                >
                  🔀 Randomize Order
                </button>
                <button
                  onClick={() => setShowCaptainOrderSetup(false)}
                  className="btn btn-success"
                >
                  ✓ Confirm Order
                </button>
              </div>
            </div>
          )}

          <div className="setup-card">
            <h2>Players Setup</h2>

            {!showBulkInput ? (
              <div className="input-group">
                <input
                  type="text"
                  value={playerInput}
                  onChange={(e) => setPlayerInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && addPlayer()}
                  placeholder="Enter player name (add 👩 or (F) for female associates)"
                  className="player-input"
                />
                <button onClick={addPlayer} className="btn btn-primary">
                  <Plus size={18} /> Add
                </button>
                <button onClick={() => setShowBulkInput(true)} className="btn btn-outline">
                  Bulk Import
                </button>
              </div>
            ) : (
              <div className="bulk-input-group">
                <textarea
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  placeholder="Paste player list (one per line). Use 👩 or (F) to mark female associates&#10;Example:&#10;Virat Kohli&#10;Anushka Sharma 👩&#10;Rohit Sharma&#10;Priya Singh (F)"
                  className="bulk-input"
                  rows={10}
                />
                <div className="bulk-actions">
                  <button onClick={addBulkPlayers} className="btn btn-success">
                    <Plus size={18} /> Add {bulkInput.split('\n').filter(l => l.trim()).length} Players
                  </button>
                  <button onClick={() => setShowBulkInput(false)} className="btn btn-outline">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="players-list">
              {players.map((player) => (
                <div key={player.id} className={`player-tag ${player.isFemale ? 'female' : ''}`}>
                  <span>{player.name}</span>
                  <button onClick={() => removePlayer(player.id)} className="remove-btn">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <div className="stats-grid">
              <div className="stat">
                <div className="stat-value">{players.length}</div>
                <div className="stat-label">Total Players</div>
              </div>
              <div className="stat">
                <div className="stat-value">{players.filter((p) => p.isFemale).length}</div>
                <div className="stat-label">Female Associates</div>
              </div>
              <div className="stat">
                <div className="stat-value">{players.filter((p) => !p.isFemale).length}</div>
                <div className="stat-label">Male Players</div>
              </div>
              <div className="stat">
                <div className="stat-value">4</div>
                <div className="stat-label">Captains (Fixed)</div>
              </div>
            </div>

            <div className="auction-rules">
              <h3>Auction Format</h3>
              <ul>
                <li>✅ Base Price: 5,000 Points</li>
                <li>✅ Budget per Captain: 100,000 Points</li>
                <li>✅ Team Size: 8 Players (1 Captain + 7 Auctioned)</li>
                <li>✅ Max Bid Price: 50,000 Points</li>
                <li>✅ Female Associate Required: Yes (1 per team)</li>
                <li>📊 Bid Increments: 1,000 (≤20k) → 2,000 (≤30k) → 3,000 (&gt;30k)</li>
              </ul>
            </div>

            <label className="timer-option">
              <input type="checkbox" checked={timerEnabled} onChange={toggleTimerEnabled} />
              <span>
                <strong>Use {BID_TIMER_SECONDS}s bid timer</strong>
                <small>
                  Each bid restarts a {BID_TIMER_SECONDS}-second countdown. When it runs out the player is sold to
                  the leading bidder, or marked unsold if there are no bids. Leave off to close every player manually.
                </small>
              </span>
            </label>

            <button onClick={startAuction} className="btn btn-success btn-lg">
              Start Auction
            </button>
          </div>
        </section>
      )}

      {view === 'auction' && auctionPool.length > 0 && (
        <section className="auction-section">
          <div className="auction-content-3col">
            <div className="auction-left-panel">
              <div className="current-player-card">
                <div className="round-badge">Round {round}</div>
                <div className="pool-info">{auctionPool.length} players in pool</div>
                <div className="player-name">
                  {currentPlayer?.name}
                  {currentPlayer?.isFemale && <span className="female-badge">👩</span>}
                </div>
                <div className="current-bid-display">
                  <div className="bid-label">Current Bid</div>
                  <div className="bid-value">{currentBid.toLocaleString()} Points</div>
                  <div className="bid-label">
                    {currentBidder && <>by {currentBidder}</>}
                  </div>
                </div>

                {timerEnabled ? (
                  <div className={`auction-timer ${timerStatus}`}>
                    <div className="timer-display">
                      <span className="timer-label">
                        {timerStatus === 'running' && (currentBidder ? `Sells to ${currentBidder} in` : 'Unsold in')}
                        {timerStatus === 'paused' && 'Timer paused'}
                        {timerStatus === 'stopped' && 'Timer stopped for this player'}
                      </span>
                      {timerStatus !== 'stopped' && (
                        <span className={`timer-value ${timerStatus === 'running' && auctionTimer <= 10 ? 'warning' : ''}`}>
                          {auctionTimer}s
                        </span>
                      )}
                    </div>
                    {timerStatus !== 'stopped' && (
                      <div className="timer-bar">
                        <div className="timer-progress" style={{ width: `${(auctionTimer / BID_TIMER_SECONDS) * 100}%` }}></div>
                      </div>
                    )}
                    <div className="timer-controls">
                      {timerStatus === 'running' ? (
                        <button onClick={() => setTimerStatus('paused')} className="timer-btn" title="Pause the countdown">
                          <Pause size={14} /> Pause
                        </button>
                      ) : (
                        <button onClick={() => setTimerStatus('running')} className="timer-btn" title="Start the countdown">
                          <Play size={14} /> {timerStatus === 'paused' ? 'Resume' : 'Start'}
                        </button>
                      )}
                      <button
                        onClick={stopTimer}
                        className="timer-btn"
                        disabled={timerStatus === 'stopped'}
                        title="Turn the timer off for this player"
                      >
                        <Square size={14} /> Stop
                      </button>
                      <button
                        onClick={resetTimer}
                        className="timer-btn"
                        disabled={timerStatus === 'stopped'}
                        title={`Back to ${BID_TIMER_SECONDS} seconds`}
                      >
                        <RotateCcw size={14} /> Reset
                      </button>
                    </div>
                    <button onClick={toggleTimerEnabled} className="timer-link">
                      Turn timer off
                    </button>
                  </div>
                ) : (
                  <div className="auction-timer off">
                    <span className="timer-label">Timer off</span>
                    <button onClick={toggleTimerEnabled} className="timer-link">
                      Turn on {BID_TIMER_SECONDS}s timer
                    </button>
                  </div>
                )}

                <div className="action-buttons">
                  <button onClick={pickRandomPlayer} className="btn btn-outline">
                    Pick Random Player
                  </button>
                  <button
                    onClick={declareUnsold}
                    className="btn btn-warning"
                  >
                    Unsold
                  </button>
                  <button
                    onClick={sellPlayer}
                    className="btn btn-success"
                    disabled={!currentBidder}
                  >
                    Sell to {currentBidder}
                  </button>
                  <button
                    onClick={unbid}
                    className="btn btn-outline"
                    disabled={bidHistory.length === 0}
                    title={bidHistory.length === 0 ? 'No bids to undo' : 'Undo last bid'}
                  >
                    ↶ Undo
                  </button>
                </div>
              </div>

              {unsoldPlayers.length > 0 && (
                <div className="unsold-section">
                  <h3>Unsold Players ({unsoldPlayers.length})</h3>
                  <div className="unsold-list">
                    {unsoldPlayers.map((p) => (
                      <div key={p.id} className="unsold-player">
                        {p.name} {p.isFemale && '👩'}
                      </div>
                    ))}
                  </div>
                  <button onClick={startNextRound} className="btn btn-primary btn-block">
                    ▶ Start Next Round ({unsoldPlayers.length} players)
                  </button>
                </div>
              )}
            </div>

            {/* <div className="auction-middle-panel">
              {(() => {
                const unsoldIds = new Set(unsoldPlayers.map((p) => p.id));
                const pendingPlayers = auctionPool.filter((p) => !unsoldIds.has(p.id));
                const pendingCount = pendingPlayers.length;

                return (
                  <>
                    <h3>Pending Players ({pendingCount})</h3>
                    {pendingCount > 0 ? (
                      <div className="pending-players-grid">
                        {pendingPlayers.map((player, index) => {
                          const auctionPoolIndex = auctionPool.findIndex((p) => p.id === player.id);
                          return (
                            <div
                              key={player.id}
                              className={`pending-player ${auctionPoolIndex === currentPlayerIndex ? 'current' : ''}`}
                            >
                              <span className="badge">{auctionPoolIndex === currentPlayerIndex ? '🔴' : '⚪'}</span>
                              <span className="name">
                                {player.name}
                                {player.isFemale && <span className="female">👩</span>}
                              </span>
                              {auctionPoolIndex === currentPlayerIndex && <span className="now">Now</span>}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="no-pending">All players auctioned!</div>
                    )}
                  </>
                );
              })()}
            </div> */}

            <div className="auction-right-panel">
              <div className="captains-grid">
                {captainOrder.map((captain) => {
                  const playersNeeded = TEAM_SIZE - 1 - teams[captain].players.length;
                  const minBudgetNeeded = Math.max(0, (playersNeeded - 1) * BASE_PRICE);
                  const availableBudget = teams[captain].budget - minBudgetNeeded;
                  const canBid =
                    teams[captain].players.length < 7 &&
                    availableBudget >= currentBid + getBidIncrement(currentBid);

                  return (
                    <div key={captain} className="captain-card">
                      <h3>{captain}</h3>
                      <div className="budget-display">
                        <div className="budget-value">{teams[captain].budget.toLocaleString()}</div>
                        <div className="budget-label">Points Left</div>
                      </div>
                      <div className="squad-info">
                        <span>{teams[captain].players.length} / 7 Players</span>
                        {teams[captain].hasFemaleMember && <span className="female-check">✓ Female</span>}
                      </div>
                      {teams[captain].players.length < 7 && (
                        <div className="allowable-bid">
                          <div className="allowable-label">Max Bid</div>
                          <div className="allowable-value">{Math.max(0, availableBudget).toLocaleString()}</div>
                        </div>
                      )}
                      <button
                        onClick={() => placeBid(captain)}
                        className={`btn btn-bid ${currentBidder === captain ? 'active' : ''}`}
                        disabled={!canBid}
                      >
                        {currentBidder === captain ? '✓ Leading' : 'Bid'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="auction-squad-table">
            <button
              onClick={() => setShowAuctionDetails(!showAuctionDetails)}
              className="btn btn-outline"
              style={{ marginBottom: '15px' }}
            >
              <ChevronDown size={18} /> {showAuctionDetails ? 'Hide' : 'Show'} Squad Summary Table
            </button>

            {showAuctionDetails && (
              <div className="results-table-wrapper">
                <table className="results-table-simple">
                  <thead>
                    <tr>
                      <th>Sr. No</th>
                      {CAPTAINS.map((captain) => (
                        <th key={captain}>{captain}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.max(...CAPTAINS.map((c) => teams[c].players.length), 1) }).map((_, rowIndex) => (
                      <tr key={rowIndex}>
                        <td className="serial-number">{rowIndex + 1}</td>
                        {CAPTAINS.map((captain) => (
                          <td key={`${captain}-${rowIndex}`} className="player-cell">
                            {teams[captain].players[rowIndex]?.name || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {view === 'results' && (
        <section className="results-section">
          <h2>Auction Results - Round {round}</h2>

          <div className="results-grid">
            {CAPTAINS.map((captain) => (
              <div key={captain} className="result-card">
                <h3>{captain}</h3>
                <div className="result-stats">
                  <div className="result-stat">
                    <span className="label">Budget Used</span>
                    <span className="value">{(INITIAL_BUDGET - teams[captain].budget).toLocaleString()} / 100,000</span>
                  </div>
                  <div className="result-stat">
                    <span className="label">Remaining</span>
                    <span className="value">{teams[captain].budget.toLocaleString()}</span>
                  </div>
                  <div className="result-stat">
                    <span className="label">Squad</span>
                    <span className="value">{teams[captain].players.length} / 7 Players</span>
                  </div>
                  <div className={`result-stat ${teams[captain].hasFemaleMember ? 'success' : 'warning'}`}>
                    <span className="label">Female Associate</span>
                    <span className="value">{teams[captain].hasFemaleMember ? '✓ Yes' : '✗ No'}</span>
                  </div>
                </div>

                <div className="result-players">
                  {teams[captain].players.map((p) => (
                    <div key={p.id} className={`result-player ${p.isFemale ? 'female' : ''}`}>
                      <span>{p.name}</span>
                      <span className="price">{p.soldPrice?.toLocaleString()} pts</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="results-table-section">
            <h3>Squad Summary</h3>
            <div className="results-table-wrapper">
              <table className="results-table">
                <thead>
                  <tr>
                    <th>Captain</th>
                    <th>Players</th>
                    <th>Budget Used</th>
                    <th>Remaining</th>
                    <th>Female</th>
                  </tr>
                </thead>
                <tbody>
                  {CAPTAINS.map((captain) => (
                    <tr key={captain}>
                      <td className="captain-name">{captain}</td>
                      <td className="players-column">
                        {teams[captain].players.map((p) => (
                          <div key={p.id} className={`player-row ${p.isFemale ? 'female' : ''}`}>
                            <span>{p.name}</span>
                            <span className="player-price">{p.soldPrice?.toLocaleString()}</span>
                          </div>
                        ))}
                        {teams[captain].players.length === 0 && (
                          <div className="player-row empty">No players</div>
                        )}
                      </td>
                      <td className="budget-stat">
                        {(INITIAL_BUDGET - teams[captain].budget).toLocaleString()} / 100,000
                      </td>
                      <td className="budget-stat remaining">
                        {teams[captain].budget.toLocaleString()}
                      </td>
                      <td className="female-stat">
                        {teams[captain].hasFemaleMember ? '✓ Yes' : '✗ No'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="unsold-final">
            <h3>Unsold Players ({unsoldPlayers.length})</h3>
            <div className="unsold-grid">
              {unsoldPlayers.map((p) => (
                <span key={p.id} className={`unsold-tag ${p.isFemale ? 'female' : ''}`}>
                  {p.name}
                </span>
              ))}
            </div>
          </div>

          <div className="action-buttons-end">
            <button onClick={exportData} className="btn btn-primary">
              <Download size={18} /> Export Final Results
            </button>
            <button onClick={startNextRound} className="btn btn-outline" disabled={unsoldPlayers.length === 0}>
              Next Round
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

export default CricketAuction;
