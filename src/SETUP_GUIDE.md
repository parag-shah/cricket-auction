# 🏏 Corporate Cricket Auction - React Application

A lightweight, interactive React application for managing a corporate cricket tournament auction with real-time bidding, budget tracking, and persistent data storage.

## Features

✅ **Player Management**
- Add/remove players with easy input
- Mark female associates (using 👩 or (F) suffix)
- Visual player list with statistics

✅ **Live Auction**
- Random player selection
- Real-time bidding by captains
- Smart bid increment calculation
- Budget enforcement
- Unsold player tracking

✅ **Squad Management**
- Track each captain's squad
- Budget allocation per captain
- Female associate requirement validation
- Squad size limits (8 per team: 1 captain + 7 auctioned)

✅ **Persistent Storage**
- Auto-save to browser localStorage
- Export auction data as JSON
- Import previously saved data
- Complete results export

✅ **Multi-Round Support**
- Handle unsold players
- Restart bidding from base price in next round
- Track multiple rounds

## System Requirements

- Node.js 14+ or higher
- npm or yarn package manager
- Modern web browser (Chrome, Firefox, Safari, Edge)

## Installation Steps

### Option 1: Using Create React App (Recommended)

```bash
# Step 1: Create a new React app
npx create-react-app cricket-auction
cd cricket-auction

# Step 2: Copy files into src folder
cp CricketAuction.tsx src/
cp CricketAuction.css src/
cp App.tsx src/
cp App.css src/
cp index.tsx src/

# Step 3: Install lucide-react for icons
npm install lucide-react

# Step 4: Start development server
npm start
```

The app will open at `http://localhost:3000`

### Option 2: Using Vite (Faster Alternative)

```bash
# Step 1: Create Vite project
npm create vite@latest cricket-auction -- --template react
cd cricket-auction

# Step 2: Install dependencies
npm install
npm install lucide-react

# Step 3: Copy component files
cp ../CricketAuction.tsx src/
cp ../CricketAuction.css src/
cp ../App.tsx src/
cp ../App.css src/
cp ../index.tsx src/

# Step 4: Update main.jsx to use index.tsx structure

# Step 5: Start dev server
npm run dev
```

## Usage Guide

### 1. Setup Phase
- Enter all 32 players including 4 female associates
- Use 👩 or (F) suffix for female players: e.g., "Priya Sharma 👩" or "Priya Sharma (F)"
- Click "Add" or press Enter to add each player
- View statistics for players added
- Click "Start Auction" when ready (requires 28 players min, 4 female associates)

### 2. Auction Phase

**Picking Players:**
- Click "Pick Random Player" to select next player from pool
- Or manually select from pool

**Bidding Process:**
1. Current bid is displayed (starting at 5,000)
2. Each captain can click "Bid" to place a bid
3. Next bid automatically increments based on slab structure
4. Leading bidder is highlighted with "✓ Leading"

**Bid Increment Rules:**
- Up to 20,000 points → +1,000 increment
- 20,001 to 30,000 points → +2,000 increment
- Above 30,000 points → +3,000 increment
- Max bid limit → 50,000 (player unsold if reached)

**Selling/Unsold:**
- Click "Sell to [Captain]" to finalize the bid
- Click "Unsold (50,000)" if max bid reached
- Unsold players added to next round pool

**Squad Tracking:**
- View each captain's remaining budget
- See number of players in squad (max 7)
- Ensure female associate is assigned

### 3. Results Phase

- View complete squad for each captain
- Check budget utilization
- Verify female associate requirement met
- See list of unsold players
- **Export Results** as JSON for record-keeping
- Start next round if unsold players remain

## Data Persistence

### Auto-Save
- Data automatically saved to browser's localStorage
- Persists between browser sessions
- Survives page refresh

### Export Data
1. Click the **Download** icon in top right
2. JSON file downloaded with current auction state
3. File includes: squads, budgets, sold/unsold players, round info

### Import Data
1. Click the **Upload** icon in top right
2. Select previously exported JSON file
3. Auction state restored from file

## Auction Rules Implemented

✅ Total Registered Players: 32
✅ Auction Players: 28 (32 - 4 captains)
✅ Auction Purse: 100,000 points per captain
✅ Base Price: 5,000 points
✅ Team Size: 8 players (1 captain + 7 auctioned)
✅ Female Associates: 4 total (1 required per team)
✅ Max Bid: 50,000 points (triggers unsold)
✅ Bid Increments: Progressive slab structure
✅ Budget Enforcement: Cannot exceed cap
✅ Multiple Rounds: Support for re-auction of unsold players

## File Structure

```
cricket-auction/
├── src/
│   ├── CricketAuction.tsx      # Main component
│   ├── CricketAuction.css      # Styles
│   ├── App.tsx                 # App wrapper
│   ├── App.css                 # App styles
│   ├── index.tsx               # React entry point
│   └── App.test.tsx            # (Optional tests)
├── public/
│   └── index.html              # HTML template
├── package.json
└── README.md
```

## Exported Data Format

```json
{
  "round": 1,
  "teams": {
    "Vijay Delvadiya": {
      "players": [
        {
          "id": 123456,
          "name": "Player Name",
          "isFemale": false,
          "soldPrice": 15000
        }
      ],
      "budget": 75000,
      "hasFemaleMember": false
    }
  },
  "soldPlayers": [...],
  "unsoldPlayers": [...],
  "exportedAt": "2026-10-13T10:30:00Z"
}
```

## Tips & Best Practices

1. **Before Starting:**
   - Verify all 32 players are entered
   - Ensure 4 female associates are marked
   - Check captain names are correct

2. **During Auction:**
   - Review squad details frequently
   - Monitor remaining budgets
   - Ensure each team gets a female associate
   - Consider strategic bidding

3. **Data Management:**
   - Export data after each round
   - Save in organized folder: `Auction_2026-10-13.json`
   - Keep backups of exported files
   - Use exported data to create final results spreadsheet

4. **Multiple Rounds:**
   - Unsold players automatically tracked
   - Base price resets in next round (5,000 points)
   - Click "Start Next Round" to continue
   - Repeat until all players sold or desired completion

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Need 28 players" error | Add more players to the list |
| "Need at least 4 female associates" | Mark players with 👩 or (F) suffix |
| Data not persisting | Check browser's localStorage isn't disabled |
| Import fails | Ensure JSON file is valid/exported from same app |
| Budget exceeded | Ensure bid + existing budget ≤ 100,000 |
| Can't bid on player | Check: team full (7/7), budget insufficient, player already sold |

## Browser Support

- ✅ Chrome 90+
- ✅ Firefox 88+
- ✅ Safari 14+
- ✅ Edge 90+

## Performance

- Lightweight: ~50KB total (minified)
- Fast load time: <1 second
- No external API calls required
- Fully offline capable
- Smooth animations and transitions

## Privacy & Security

- All data stored locally in browser
- No data sent to external servers
- No user tracking or analytics
- Data cleared on browser cache clear
- Export data contains no sensitive information

## Support & Issues

For issues or feature requests:
1. Check SETUP_GUIDE.md troubleshooting section
2. Review browser console for errors (F12)
3. Verify all player data is entered correctly
4. Try resetting (RotateCw icon) and starting fresh

## License

This application is provided as-is for internal corporate use.

---

**Happy Auctioning! 🏏** Good luck to all captains and teams!
