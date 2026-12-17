# Cricket Auction

A single-operator player auction for a cricket tournament. Captains raise their paddles; the operator records
each bid on one screen. Everything runs in the browser, with no server.

## Run it

```bash
npm install
npm run dev
```

Other commands: `npm test` (rules and timer tests), `npm run build` (output in `dist/`, can be opened from any
static host), `npm run typecheck`.

## How an auction works

Everything below is set on the **Setup** screen, so a different number of teams, players or squad size next
year is a settings change, not a code change.

- **Teams and budget**: any number of captains, each with the same budget and the same number of players to buy.
- **Bidding**: opens at the base price and rises by the configured increments. The leading captain cannot raise
  their own bid, and a captain can never bid more than leaves base price for each remaining squad place.
- **Bid cap**: a bid of exactly the cap is valid. A raise beyond it voids the bidding and the player comes back
  in the next round with no bids.
- **Round 1** is open bidding. A player nobody bids on waits for the next round.
- **Round 2 onward**: every player joins a team. Each player coming up is tied to the next captain in the
  rotation set in Setup (skipping captains who cannot take the player) with an opening bid at base price. Other
  captains may raise; if nobody does, the player goes to the tied captain at base price.
- **Female players**: the minimum per team is worked out from the entries (female entries divided by teams,
  rounded down) or set lower by hand. Bids that would make that minimum unreachable for any team are blocked.
- **Bid timer** (optional): restarts on every bid. When it runs out the player is sold to the leading bidder, or
  passed to the next round if there are no bids. It can be paused, stopped for the current player, or reset, and
  it always comes back paused after a page reload or an undo.
- **Undo** takes back the last action of any kind: a bid, a sale, a pass or a round start.
- **Correct a sale**: click a player in a squad (or the pencil on the Results screen) to move the sale to
  another team, change its price, or take the player back for the next round. The same budget, squad and
  female-player rules apply, and a correction is undone like any other action.
- **Sound cues** (speaker icon in the header, off by default): a new player coming up, each bid, the last five
  seconds of the timer, sold and unsold.

## Auction screen

Built to be shared on a TV: the player and current bid are large, each team has one column with its money, Bid
button and squad, and everything fits on one screen for up to six teams. After a sale, pass or void the result
stays on screen until the operator moves to the next player.

Each team has its own colour, chosen in Setup. Up to six teams sit in one row; seven to twelve use two rows of
tighter columns, which may need scrolling on a small laptop.

Keyboard shortcuts: `1`-`9` and `0` bid for the first ten team columns, `Enter` sells to the leading bidder or moves to the next
player, `Space` pauses or resumes the timer, `U` undoes the last action, `H` opens the history.

For a rehearsal, "Load sample players" on the Players card fills every squad place with made-up names.

In Setup, several players can be added at once by separating names with commas or new lines; add `(F)` after a
name, or click a name in the list, to mark a female player.

## Data

The whole tournament is saved in the browser on every change, including during setup.

- **Backup file** (download icon in the header, or "Save backup file" on Results): a JSON file holding the
  settings, players and every action so far. **Import** restores the auction exactly as it was, mid-round
  included. For an auction that runs over more than one sitting, save a backup at the end of each sitting; it
  is the only copy if the browser data is cleared or a different computer is used.
- **Export to Excel** (Results screen): a workbook with a summary, all squads in one list, one sheet per team,
  players not placed, and the full history.
- Files from the first version of the app can be imported for their player list only.
- **Complete auction** (Results screen) closes the event: it states what is still open, saves a backup file,
  then wipes the players and results from the browser and returns to Setup. Teams and rules are wiped too
  unless "Keep teams and rules for next time" is ticked.

## Code layout

- `src/engine/` – the rules, with no screen code. The auction is a list of actions (`START`, `BID`, `SELL`,
  `UNSOLD`, `NEXT_ROUND`) and the state is always rebuilt by replaying them, so a player can only be in one place.
- `src/timer.ts` – the countdown as a small state machine.
- `src/store.ts` – saving, loading, backup import and export.
- `src/excel.ts` – the Excel workbook.
- `src/sound.ts` – sound cues, generated in the browser with no audio files.
- `src/components/` – Setup, Auction and Results screens.
- `samples/` – saved files from the first version, usable with Import.
